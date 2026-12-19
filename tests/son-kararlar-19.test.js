// Son kullanıcı kararı, 19 Aralık 2026 (genel "kişi başı kilit" kararının Zimmet'e tam uygulanması, Kalkan #40'taki gibi):
//   SON-1 Kiosk ağ sınırı (dış IP başına 15 dakikada 300 yanlış PIN) dolunca DOĞRU PIN yine geçer. Yanlış PIN 429
//         (`ag_kilitli`) alır ve kişinin (sicilin) sayacına yazılır; 5. yanlışta sicil yine kilitlenir. Böylece ağ kilidi
//         altında "429 = yanlış, 200 = doğru" farkı sınırsız tahmine dönmez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const KIOSK = 'depokiosk2026qr';
const PIN = '482913', PAROLA = 'cok-gizli-parola-2';

async function kurum(t) {
  const saat = { an: Date.parse('2026-12-19T09:00:00+03:00') };
  const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-son19-')), APP_URL: 'http://127.0.0.1/', DEMO_MODE: 'false', KIOSK_KODU: KIOSK, DAKIKALIK_ISTEK: '5000' });
  assert.deepEqual(config.errors, []);
  const app = createApp({ config, simdi: () => saat.an });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const kok = `http://127.0.0.1:${srv.address().port}`;
  const db = app.kurumStore;
  /** Her tarayıcının kendi çerezi; hepsi aynı IP'den (kiosk tabletleri aynı NAT arkasında). */
  const tarayici = () => {
    let cerez = '';
    return async (yol, govde) => {
      const r = await fetch(kok + yol, { method: govde === undefined ? 'GET' : 'POST', headers: { ...(cerez ? { cookie: cerez } : {}), 'content-type': 'application/json' }, body: govde === undefined ? undefined : JSON.stringify(govde) });
      for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); cerez = [...cerez.split('; ').filter((x) => x && !x.startsWith(kv.split('=')[0] + '=')), kv].join('; '); }
      const metin = await r.text();
      let veri; try { veri = JSON.parse(metin); } catch { veri = metin; }
      return { durum: r.status, veri };
    };
  };
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20417', '20417', 'Ali Yılmaz', 'calisan', 1, ?)", app.parolaOzeti(PIN));
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20418', '20418', 'Veli Kaya', 'calisan', 1, ?)", app.parolaOzeti(PIN));
  db.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya, eposta, parola) VALUES (?, ?, ?, ?, ?, ?, ?)', 'K-Y10101', '10101', 'Ayşe Koç', 'amir', 1, 'ayse@firma.test', app.parolaOzeti(PAROLA));
  const kiosk = tarayici();
  /** Tek IP'den 300 yanlış PIN (her biri başka sicil): ağ sınırı dolar. Kiosk hız sınırı (dakikada 120) için saat ilerletilir. */
  const agiDoldur = async () => {
    for (let parti = 0; parti < 3; parti++) {
      if (parti) saat.an += 61_000;
      const r = await Promise.all(Array.from({ length: 100 }, (_, i) => kiosk('/api/benim', { k: KIOSK, sicil: String(40000 + parti * 100 + i), pin: '000000' })));
      assert.ok(r.every((x) => x.durum === 401), `${parti + 1}. parti: ${r.map((x) => x.durum)}`);
    }
    saat.an += 61_000;
    const r = await tarayici()('/api/benim', { k: KIOSK, sicil: '99999', pin: '000000' });
    assert.equal(r.durum, 429, 'ağ sınırı doldu');
  };
  return { app, db, saat, kiosk, tarayici, agiDoldur };
}

test('SON-1 ağ sınırı dolunca doğru PIN geçer; yanlış PIN 429 alır ve kişinin sayacına yazılır', async (t) => {
  const s = await kurum(t);
  await s.agiDoldur();
  // Eskiden: doğru PIN de 429 ("Bu cihazdan çok fazla yanlış PIN"); bütün kiosklar 15 dakika dururdu.
  const dogru = await s.tarayici()('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN });
  assert.equal(dogru.durum, 200, JSON.stringify(dogru.veri));
  const yanlis = await s.tarayici()('/api/benim', { k: KIOSK, sicil: '20418', pin: '111111' });
  assert.equal(yanlis.durum, 429);
  assert.equal(yanlis.veri.kod, 'ag_kilitli');
  assert.match(yanlis.veri.hata, /Doğru PIN/);
  assert.equal(s.db.get("SELECT sayi FROM pin_deneme WHERE sicil = '20418'").sayi, 1, 'ağ kilidindeki yanlış kişinin sayacına yazıldı');
  // 5. yanlışta sicil kilitlenir; doğru PIN de beklemek zorunda (kişi başı kilit sürer), denetime bir kez yazılır.
  for (let i = 2; i <= 5; i++) await s.tarayici()('/api/benim', { k: KIOSK, sicil: '20418', pin: `11111${i}` });
  const kilitli = await s.tarayici()('/api/benim', { k: KIOSK, sicil: '20418', pin: PIN });
  assert.equal(kilitli.durum, 429);
  assert.equal(kilitli.veri.kod, 'kilit');
  assert.equal(s.db.all("SELECT 1 FROM denetim WHERE eylem = 'pin_kilit' AND nesne IS NULL AND kim = 'K-20418'").length, 1);
  // Öteki çalışanlar etkilenmez.
  assert.equal((await s.tarayici()('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).durum, 200);
});

test('SON-1 ağ kilidinde aynı anda gönderilen 30 yanlış PIN: hiçbiri geçmez, sicil kilitlenir, sonra doğru PIN de girmez', async (t) => {
  const s = await kurum(t);
  await s.agiDoldur();
  const sonuc = await Promise.all(Array.from({ length: 30 }, (_, i) => s.tarayici()('/api/benim', { k: KIOSK, sicil: '20418', pin: String(200000 + i) })));
  // Hiçbiri geçmez; kilidi başlatan istek "Sicil 15 dakika kilitlendi" (401) der, ötekiler 429 (ağ ya da sicil kilidi).
  assert.ok(sonuc.every((x) => x.durum === 429 || (x.durum === 401 && /kilitlendi/.test(x.veri.hata))), JSON.stringify(sonuc.map((x) => x.durum)));
  assert.ok(sonuc.filter((x) => x.durum === 401).length <= 1);
  assert.equal((await s.tarayici()('/api/benim', { k: KIOSK, sicil: '20418', pin: PIN })).veri.kod, 'kilit');
});

test('SON-1 ağ kilidinde doğru PIN teslim de alır (yalnız /api/benim değil); kiosk kodu olmadan yine 403', async (t) => {
  const s = await kurum(t);
  s.db.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum) VALUES ('T-01', 'terminal', 'El terminali 1', 'Dolap', 'uygun')");
  await s.agiDoldur();
  const k = s.tarayici();
  const liste = (await k(`/api/ekipman/T-01?k=${KIOSK}`)).veri.liste;
  const r = await k('/api/teslim', { k: KIOSK, sicil: '20417', pin: PIN, ekipman: 'T-01', cevaplar: Object.fromEntries(liste.map((m) => [m, true])) });
  assert.equal(r.durum, 201, JSON.stringify(r.veri));
  assert.equal((await k('/api/benim', { sicil: '20417', pin: PIN })).durum, 403, 'kiosk kodu şartı ağ kilidinden önce gelir');
});
