// Ek kullanıcı kararı, 19 Aralık 2026 (uygulama sonrası):
//   EK-1 Amir bir kişinin PIN kilidini (Türkiye) gününde en çok 2 kez açar; üçüncüsünü depo yöneticisi açar. "Kilitle–aç"
//        döngüsüyle bir çalışanın PIN'ini tahmin etmek böylece sınırlanır; her açılış denetimde kalır.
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

async function kurum(t, saat) {
  const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-ek19-')), APP_URL: 'http://127.0.0.1/', DEMO_MODE: 'false', KIOSK_KODU: KIOSK, DAKIKALIK_ISTEK: '5000' });
  assert.deepEqual(config.errors, []);
  const app = createApp({ config, simdi: () => saat.an });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const kok = `http://127.0.0.1:${srv.address().port}`;
  const db = app.kurumStore;
  const tarayici = () => {
    let cerez = '';
    return async (yol, govde, ek = {}) => {
      const r = await fetch(kok + yol, { method: govde === undefined ? 'GET' : 'POST', headers: { ...(cerez ? { cookie: cerez } : {}), 'content-type': 'application/json', ...ek }, body: govde === undefined ? undefined : JSON.stringify(govde) });
      for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); cerez = [...cerez.split('; ').filter((x) => x && !x.startsWith(kv.split('=')[0] + '=')), kv].join('; '); }
      const metin = await r.text();
      let veri; try { veri = JSON.parse(metin); } catch { veri = metin; }
      return { durum: r.status, veri };
    };
  };
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20417', '20417', 'Ali Yılmaz', 'calisan', 1, ?)", app.parolaOzeti(PIN));
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20418', '20418', 'Veli Kaya', 'calisan', 1, ?)", app.parolaOzeti(PIN));
  for (const [kod, sicil, ad, rol, v, e] of [['K-Y10101', '10101', 'Ayşe Koç', 'amir', 1, 'ayse@firma.test'], ['K-Y10103', '10103', 'Can Er', 'amir', 1, 'can@firma.test'], ['K-Y10001', '10001', 'Nur Bozkurt', 'yonetici', null, 'nur@firma.test']]) {
    db.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya, eposta, parola) VALUES (?, ?, ?, ?, ?, ?, ?)', kod, sicil, ad, rol, v, e, app.parolaOzeti(PAROLA));
  }
  const giris = async (eposta) => { const b = tarayici(); assert.equal((await b('/api/giris', { eposta, parola: PAROLA })).durum, 200); return b; };
  const kiosk = tarayici();
  const kilitle = async (sicil = '20417') => {
    for (let i = 0; i < 5; i++) await kiosk('/api/benim', { k: KIOSK, sicil, pin: '111111' });
    assert.equal((await kiosk('/api/benim', { k: KIOSK, sicil, pin: PIN })).veri.kod, 'kilit');
  };
  return { app, db, giris, kiosk, kilitle };
}

test('EK-1 amir aynı kişinin kilidini günde 2 kez açar, üçüncüsü 403; yönetici açar; ertesi gün hak yenilenir', async (t) => {
  const saat = { an: Date.parse('2026-12-19T09:00:00+03:00') };
  const s = await kurum(t, saat);
  const ayse = await s.giris('ayse@firma.test'), can = await s.giris('can@firma.test'), nur = await s.giris('nur@firma.test');
  for (let i = 1; i <= 2; i++) {
    await s.kilitle();
    assert.equal((await ayse('/api/pin-kilidi/K-20417/ac', {})).durum, 200, `${i}. açılış`);
    saat.an += 20 * 60_000;
  }
  await s.kilitle();
  const v = (await ayse('/api/vardiya')).veri.pinKilitleri.find((k) => k.kisi === 'K-20417');
  assert.equal(v.bugunAcilan, 2);
  assert.equal(v.amirAcabilir, false, 'Vardiya ekranı amire "yönetici açar" der');
  const ucuncu = await ayse('/api/pin-kilidi/K-20417/ac', {});
  assert.equal(ucuncu.durum, 403, 'eskiden sınırsızdı');
  assert.equal(ucuncu.veri.kod, 'gunluk_sinir');
  assert.match(ucuncu.veri.hata, /depo yöneticisi açar/);
  // Aşma yolu: aynı vardiyanın öbür amiri de açamaz (sınır kişi başına, amir başına değil)
  assert.equal((await can('/api/pin-kilidi/K-20417/ac', {})).veri.kod, 'gunluk_sinir');
  assert.equal((await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).veri.kod, 'kilit', 'kilit duruyor');
  // Başka kişi etkilenmez
  await s.kilitle('20418');
  assert.equal((await ayse('/api/pin-kilidi/K-20418/ac', {})).durum, 200);
  // Yönetici üçüncüsünü açar; yöneticinin listesinde amirAcabilir alanı yok
  assert.equal((await nur('/api/vardiya')).veri.pinKilitleri.find((k) => k.kisi === 'K-20417').amirAcabilir, undefined);
  assert.equal((await nur('/api/pin-kilidi/K-20417/ac', {})).durum, 200);
  assert.equal((await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).durum, 200);
  // Yönetici açtıktan sonra amirin hakkı geri gelmez
  saat.an += 20 * 60_000;
  await s.kilitle();
  assert.equal((await ayse('/api/pin-kilidi/K-20417/ac', {})).veri.kod, 'gunluk_sinir');
  const d = s.db.all("SELECT kim, ayrinti FROM denetim WHERE eylem = 'pin_kilit_acildi' AND nesne = 'K-20417' ORDER BY id");
  assert.deepEqual(d.map((x) => [x.kim, JSON.parse(x.ayrinti).bugun]), [['K-Y10101', 1], ['K-Y10101', 2], ['K-Y10001', 3]]);
  // Ertesi gün (Türkiye gece yarısı) amir yeniden açar
  saat.an = Date.parse('2026-12-20T00:05:00+03:00');
  await s.kilitle();
  const yeniGun = await s.giris('ayse@firma.test');   // oturum vardiya boyunca geçerli: ertesi gün yeniden giriş
  assert.equal((await yeniGun('/api/pin-kilidi/K-20417/ac', {})).durum, 200, 'gün dönünce hak yenilenir');
});

test('EK-1 gün sınırı Türkiye saatine göre: 02:30 (UTC önceki gün 23:30) açılışı aynı güne sayılır', async (t) => {
  const saat = { an: Date.parse('2026-12-19T00:10:00+03:00') };
  const s = await kurum(t, saat);
  const ayse = await s.giris('ayse@firma.test');
  for (const sa of ['00:10', '00:40', '02:30']) {
    saat.an = Date.parse(`2026-12-19T${sa}:00+03:00`);
    await s.kilitle();
    const r = await ayse('/api/pin-kilidi/K-20417/ac', {});
    assert.equal(r.durum, sa === '02:30' ? 403 : 200, `${sa}: ${JSON.stringify(r.veri)}`);
  }
});

test('EK-1 aynı anda gönderilen 5 açma isteği: en çok biri açar, günlük sayım aşılmaz', async (t) => {
  const saat = { an: Date.parse('2026-12-19T09:00:00+03:00') };
  const s = await kurum(t, saat);
  const ayse = await s.giris('ayse@firma.test');
  await s.kilitle();
  assert.equal((await ayse('/api/pin-kilidi/K-20417/ac', {})).durum, 200);
  saat.an += 20 * 60_000;
  await s.kilitle();
  const sonuc = await Promise.all(Array.from({ length: 5 }, () => ayse('/api/pin-kilidi/K-20417/ac', {})));
  assert.equal(sonuc.filter((r) => r.durum === 200).length, 1, JSON.stringify(sonuc.map((r) => r.durum)));
  assert.equal(s.db.get("SELECT count(*) n FROM denetim WHERE eylem = 'pin_kilit_acildi'").n, 2);
});
