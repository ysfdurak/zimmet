// Portföy denetimi E paketi (24 Aralık 2026): ZIM-02 belge iptali ve son kayıt kuralı, ZIM-05 giriş kilidi hesap başına.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';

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
  return { app, db, giris, kiosk, kilitle, tarayici };
}


const YON = { rol: 'yonetici', kisi: 'K-NBOZKURT' }, AMIR = { rol: 'amir', kisi: 'K-AKOC' };
function alan() {
  let simdi = Date.parse('2026-12-18T10:00:00+03:00');
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  return { store, servis: servisOlustur({ store, simdi: () => simdi, demo: true }), ileri: (gun) => { simdi += gun * 86_400_000; } };
}

test('ZIM-02: yanlış yılla girilen belgeyi doğrusu düzeltir; süresi dolunca kapı kapanır', () => {
  const { servis, ileri } = alan();
  servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: '2035-12-30' });
  assert.equal(servis.teslimKontrolu('K-O09', 'FL-03').alabilir, true);
  servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: '2026-12-25' });
  const b = () => servis.belgeler(YON).kisiler.find((k) => k.kod === 'K-O09').belgeler.forklift;
  assert.equal(b().kalanGun, 7);
  ileri(30);
  assert.equal(b().durum, 'doldu');
  assert.match(servis.teslimKontrolu('K-O09', 'FL-03').neden, /gün önce doldu/);
});

test('ZIM-02: iptal yalnız yönetici, gerekçeyle; altındaki yanlış kayıt geri gelmez, üzerindeki araç söylenir, yeni belge girilir', () => {
  const { servis, store } = alan();
  servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: '2035-12-30' });
  servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: '2027-12-30' });
  store.run("INSERT INTO zimmet (id, ekipman, kisi, alis) VALUES ('Z-99999', 'FL-03', 'K-O09', 1)");
  assert.throws(() => servis.belgeIptal(AMIR, { kisi: 'K-O09', tur: 'forklift', gerekce: 'Belge geri alındı' }));
  assert.throws(() => servis.belgeIptal(YON, { kisi: 'K-O09', tur: 'forklift', gerekce: '' }), /gerekçe/);
  const r = servis.belgeIptal(YON, { kisi: 'K-O09', tur: 'forklift', gerekce: 'Belge geri alındı' });
  assert.deepEqual(r.uzerinde, ['FL-03']);
  store.run("DELETE FROM zimmet WHERE id = 'Z-99999'");
  assert.match(servis.teslimKontrolu('K-O09', 'FL-03').neden, /kayıtlı belgen yok/);
  assert.throws(() => servis.belgeIptal(YON, { kisi: 'K-O09', tur: 'forklift', gerekce: 'Belge geri alındı' }), /kaydı yok/);
  assert.ok(store.get("SELECT count(*) n FROM belge WHERE kisi = 'K-O09' AND tur = 'forklift' AND iptal_gerekce = 'Belge geri alındı'").n >= 2, 'kayıt silinmez');
  servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: '2027-06-30' });
  assert.equal(servis.teslimKontrolu('K-O09', 'FL-03').alabilir, true);
});

test('ZIM-05: aynı ağdan yanlış denemeler öteki amirleri kilitlemez; hesap 10 yanlışta kilitlenir ve denetime yazılır', async (t) => {
  const saat = { an: Date.parse('2026-12-19T09:00:00+03:00') };
  const s = await kurum(t, saat);
  const b = s.tarayici(), dene = (eposta, parola = 'yanlis') => b('/api/giris', { eposta, parola });
  for (let i = 0; i < 10; i++) assert.equal((await dene(`yok${i}@firma.test`)).durum, 401);
  await s.giris('ayse@firma.test'); await s.giris('nur@firma.test');
  for (let i = 0; i < 10; i++) assert.equal((await dene('can@firma.test')).durum, 401);
  assert.equal((await dene('can@firma.test', PAROLA)).veri.kod, 'hesap_kilitli', 'kilitli hesaba doğru parola da girmez');
  assert.equal(s.db.all("SELECT nesne FROM denetim WHERE eylem = 'hesap_kilitlendi'").map((x) => x.nesne).join(), 'K-Y10103');
  await s.giris('ayse@firma.test');
  // Ağ sınırı (100) dolunca yanlış 429 alır, doğru parola yine girer
  for (let i = 0; i < 80; i++) await dene(`yok-b${i}@firma.test`);
  assert.equal((await dene('yok-son@firma.test')).veri.kod, 'ag_kilitli');
  await s.giris('nur@firma.test');
  saat.an += 16 * 60_000;
  await s.giris('can@firma.test');
});
