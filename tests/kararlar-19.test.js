// Kullanıcı kararları, 19 Aralık 2026 (tur 2 soruları):
//   K19-1 Kiosk PIN: IP sınırı 300, kilit sicil başına; kilitli sicil amirin Vardiya ekranında, amir açar (B).
//   K19-2 Amir kalıcı zimmeti salt okunur görür ve menüde olur (B); zimmetleme verisi (kişi listesi) gitmez.
//   K19-3 Kişi adına hasarlı/eksik/kayıp iadede not ve fotoğraf zorunlu; kişinin ekranında "senin adına" satırı (B).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const KIOSK = 'depokiosk2026qr';
const PIN = '482913', PAROLA = 'cok-gizli-parola-2';
const jpeg = (ek) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xda, 0x00, 0x04, 0x01, 0x02]), Buffer.from(ek.padEnd(16, '.')), Buffer.from([0xff, 0xd9])]);

async function kurum(t) {
  const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-k19-')), APP_URL: 'http://127.0.0.1/', DEMO_MODE: 'false', KIOSK_KODU: KIOSK, DAKIKALIK_ISTEK: '5000' });
  assert.deepEqual(config.errors, []);
  const app = createApp({ config });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const kok = `http://127.0.0.1:${srv.address().port}`;
  const db = app.kurumStore;
  /** Her tarayıcının kendi çerezi; hepsi aynı IP'den (kiosk tableti ve amirler aynı NAT arkasında). */
  const tarayici = () => {
    let cerez = '';
    return async (yol, govde, ek = {}) => {
      const r = await fetch(kok + yol, { method: govde === undefined ? 'GET' : 'POST', headers: { ...(cerez ? { cookie: cerez } : {}), ...(Buffer.isBuffer(govde) ? { 'content-type': 'image/jpeg' } : { 'content-type': 'application/json' }), ...ek },
        body: govde === undefined ? undefined : Buffer.isBuffer(govde) ? govde : JSON.stringify(govde) });
      for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); cerez = [...cerez.split('; ').filter((x) => x && !x.startsWith(kv.split('=')[0] + '=')), kv].join('; '); }
      const metin = await r.text();
      let veri; try { veri = JSON.parse(metin); } catch { veri = metin; }
      return { durum: r.status, veri };
    };
  };
  const pin = app.parolaOzeti(PIN);
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20417', '20417', 'Ali Yılmaz', 'calisan', 1, ?)", pin);
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20999', '20999', 'Gece Çalışanı', 'calisan', 3, ?)", pin);
  for (const [kod, sicil, ad, rol, v, e] of [['K-Y10101', '10101', 'Ayşe Koç', 'amir', 1, 'ayse@firma.test'], ['K-Y10102', '10102', 'Tolga Öztürk', 'amir', 3, 'tolga@firma.test'], ['K-Y10001', '10001', 'Nur Bozkurt', 'yonetici', null, 'nur@firma.test']]) {
    db.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya, eposta, parola) VALUES (?, ?, ?, ?, ?, ?, ?)', kod, sicil, ad, rol, v, e, app.parolaOzeti(PAROLA));
  }
  for (const [k, tur, ad] of [['T-01', 'terminal', 'El terminali 1'], ['T-02', 'terminal', 'El terminali 2'], ['TB-01', 'tablet', 'Tablet 1']]) db.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum) VALUES (?, ?, ?, 'Dolap', 'uygun')", k, tur, ad);
  const giris = async (eposta) => { const b = tarayici(); assert.equal((await b('/api/giris', { eposta, parola: PAROLA })).durum, 200); return b; };
  return { app, db, tarayici, giris, kiosk: tarayici() };
}
const evet = (liste) => Object.fromEntries(liste.map((m) => [m, true]));

test('K19-1 tek IP: 30 yanlış PIN artık bütün kioskları durdurmaz; ağ sınırı 300', async (t) => {
  const s = await kurum(t);
  for (let i = 0; i < 30; i++) assert.equal((await s.kiosk('/api/benim', { k: KIOSK, sicil: String(40000 + i), pin: '000000' })).durum, 401);
  assert.equal((await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).durum, 200, 'eskiden 31. istekte herkes 429 alıyordu');
});

test('K19-1 kilitli sicil amirin Vardiya ekranında (yalnız kendi vardiyası), amir açar, denetime yazılır', async (t) => {
  const s = await kurum(t);
  for (let i = 0; i < 5; i++) await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: '111111' });
  for (let i = 0; i < 5; i++) await s.kiosk('/api/benim', { k: KIOSK, sicil: '20999', pin: '111111' });
  assert.equal((await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).veri.kod, 'kilit');
  const ayse = await s.giris('ayse@firma.test'), tolga = await s.giris('tolga@firma.test'), nur = await s.giris('nur@firma.test');
  const v = (await ayse('/api/vardiya')).veri;
  assert.deepEqual(v.pinKilitleri.map((k) => k.kisi), ['K-20417'], '1. vardiya amiri yalnız kendi vardiyasındaki kilidi görür');
  assert.equal(v.ozet.pinKilit, 1);
  assert.ok(!('sicil' in v.pinKilitleri[0]), 'sicil numarası (PIN\'in yarısı) listede yok');
  assert.deepEqual((await nur('/api/vardiya')).veri.pinKilitleri.map((k) => k.kisi).sort(), ['K-20417', 'K-20999'], 'yönetici hepsini görür');
  // Aşma yolları: başka vardiyanın amiri açamaz; oturumsuz (kiosk) açamaz
  assert.equal((await tolga('/api/pin-kilidi/K-20417/ac', {})).durum, 404);
  assert.equal((await s.kiosk('/api/pin-kilidi/K-20417/ac', { k: KIOSK })).durum, 401);
  const ac = await ayse('/api/pin-kilidi/K-20417/ac', {});
  assert.equal(ac.durum, 200, JSON.stringify(ac.veri));
  assert.equal((await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).durum, 200, 'kilit açılınca girer');
  assert.equal((await ayse('/api/pin-kilidi/K-20417/ac', {})).veri.kod, 'kilit_yok');
  const d = s.db.get("SELECT kim, nesne FROM denetim WHERE eylem = 'pin_kilit_acildi'");
  assert.deepEqual({ ...d }, { kim: 'K-Y10101', nesne: 'K-20417' });
  assert.equal((await tolga('/api/pin-kilidi/K-20999/ac', {})).durum, 200, 'kendi vardiyasının amiri açar');
});

test('K19-2 amir kalıcı zimmeti salt okunur görür; zimmetleme verisi ve yazma yalnız yöneticide', async (t) => {
  const s = await kurum(t);
  const nur = await s.giris('nur@firma.test'), ayse = await s.giris('ayse@firma.test');
  assert.equal((await nur('/api/kalici', { ekipman: 'TB-01', kisi: 'K-20417', not: 'Kılıf' })).durum, 201);
  const a = await ayse('/api/kalici');
  assert.equal(a.durum, 200);
  assert.deepEqual(a.veri.acik.map((z) => [z.ekipman, z.ad]), [['TB-01', 'Ali Yılmaz']], 'amir tableti kimde görür');
  assert.equal(a.veri.saltOkunur, true);
  assert.ok(!('kisiler' in a.veri) && !('bosta' in a.veri), 'eskiden bütün kişi listesi amire de gidiyordu');
  assert.equal((await ayse('/api/kalici', { ekipman: 'TB-01', kisi: 'K-20417' })).durum, 403);
  assert.ok('kisiler' in (await nur('/api/kalici')).veri);
  const menu = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8').match(/^ {2}amir: \[.*$/m)[0];
  assert.match(menu, /#\/kalici/, 'amir menüsünde Kalıcı zimmet');
});

test('K19-3 adına hasarlı/eksik/kayıp: not ve fotoğraf zorunlu; kişi kendi ekranında görür', async (t) => {
  const s = await kurum(t);
  const liste = (await s.kiosk(`/api/ekipman/T-01?k=${KIOSK}`)).veri.liste;
  assert.equal((await s.kiosk('/api/teslim', { k: KIOSK, sicil: '20417', pin: PIN, ekipman: 'T-01', cevaplar: evet(liste) })).durum, 201);
  const ayse = await s.giris('ayse@firma.test');
  // Fotoğrafsız adına hasarlı iade: reddedilir, zimmet açık kalır (işlem geri alınır)
  const r1 = await ayse('/api/iade', { ekipman: 'T-01', durum: 'hasarli', not: 'Ekran çatlak bulundu' });
  assert.equal(r1.durum, 400, JSON.stringify(r1.veri));
  assert.equal(r1.veri.kod, 'foto_gerekli');
  assert.ok(s.db.get("SELECT 1 FROM zimmet WHERE ekipman = 'T-01' AND iade IS NULL"), 'zimmet açık kaldı');
  assert.equal(s.db.get("SELECT durum FROM ekipman WHERE kod = 'T-01'").durum, 'uygun', 'ekipman kullanım dışına geçmedi');
  // Sahte fotoğraf kimliği sayılmaz
  assert.equal((await ayse('/api/iade', { ekipman: 'T-01', durum: 'hasarli', not: 'Ekran çatlak bulundu', fotolar: ['F-99999'] })).veri.kod, 'foto_gerekli');
  const foto = await ayse('/api/fotograf', jpeg('catlak'));
  assert.equal(foto.durum, 201);
  assert.equal((await ayse('/api/iade', { ekipman: 'T-01', durum: 'hasarli', not: 'Ekran çatlak bulundu', fotolar: [foto.veri.id] })).durum, 200);
  // Kayıp: fotoğrafsız reddedilir (aynı kişi T-02'yi alır, iade etmez)
  assert.equal((await s.kiosk('/api/teslim', { k: KIOSK, sicil: '20417', pin: PIN, ekipman: 'T-02', cevaplar: evet(liste) })).durum, 201);
  const z2 = s.db.get("SELECT id FROM zimmet WHERE ekipman = 'T-02' AND iade IS NULL").id;
  assert.equal((await ayse(`/api/zimmet/${z2}/kayip`, { karar: 'kayip', not: 'Dolap ve rampa arandı, yok' })).veri.kod, 'foto_gerekli');
  const f2 = await ayse('/api/fotograf', jpeg('bos-dolap'));
  assert.equal((await ayse(`/api/zimmet/${z2}/kayip`, { karar: 'kayip', not: 'Dolap ve rampa arandı, yok', fotolar: [f2.veri.id] })).durum, 200);
  // Kişi kendi ekranında görür
  const b = (await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).veri;
  assert.deepEqual(b.adinaKapanan.map((z) => [z.ekipman, z.durum, z.kim, z.foto]).sort(), [['T-01', 'hasarli', 'Ayşe Koç', 1], ['T-02', 'kayip', 'Ayşe Koç', 1]]);
  assert.equal(b.adinaKapanan.find((z) => z.ekipman === 'T-01').not, 'Ekran çatlak bulundu');
});

test('K19-3 kendi iadesinde fotoğraf istenmez; adına sağlam iade fotoğrafsız; "bulundu" yolu da fotoğraf ister', async (t) => {
  const s = await kurum(t);
  const liste = (await s.kiosk(`/api/ekipman/T-01?k=${KIOSK}`)).veri.liste;
  assert.equal((await s.kiosk('/api/teslim', { k: KIOSK, sicil: '20417', pin: PIN, ekipman: 'T-01', cevaplar: evet(liste) })).durum, 201);
  assert.equal((await s.kiosk('/api/iade', { k: KIOSK, sicil: '20417', pin: PIN, ekipman: 'T-01', durum: 'hasarli', not: 'Tuş takımı yapışıyor' })).durum, 200, 'kendi iadesi');
  assert.equal((await s.kiosk('/api/teslim', { k: KIOSK, sicil: '20417', pin: PIN, ekipman: 'T-02', cevaplar: evet(liste) })).durum, 201);
  const ayse = await s.giris('ayse@firma.test');
  const z = s.db.get("SELECT id FROM zimmet WHERE ekipman = 'T-02' AND iade IS NULL").id;
  assert.equal((await ayse(`/api/zimmet/${z}/kayip`, { karar: 'bulundu', durum: 'eksik', not: 'Kalemi yok' })).veri.kod, 'foto_gerekli', 'aşma yolu: bulundu + eksik');
  assert.equal((await ayse(`/api/zimmet/${z}/kayip`, { karar: 'bulundu', durum: 'saglam' })).durum, 200, 'adına sağlam iade fotoğrafsız');
  assert.deepEqual((await s.kiosk('/api/benim', { k: KIOSK, sicil: '20417', pin: PIN })).veri.adinaKapanan, [], 'kendi hasarlı iadesi ve sağlam iade listede yok');
});
