// Ortak bilgisayarda hesap değişimi (1 Ocak 2027): bir sekmede çıkılıp başka amir girince, öteki sekme eski amiri gösterirken
// işlemler yeni amirin adına yazılıyordu. Sayfa açıldığı hesabı yazma isteğinde taşır; uymazsa sunucu işlemi yapmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const PAROLA = 'deneme-parolasi-1';
async function sunucu(t, env) {
  const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-hesap-')), APP_URL: 'http://127.0.0.1/', ...env });
  const app = createApp({ config });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  let cerezler = {};
  const istek = async (yol, govde, hesap) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/${yol}`, { method: govde ? 'POST' : 'GET', body: govde && JSON.stringify(govde),
      headers: { cookie: Object.entries(cerezler).map((c) => c.join('=')).join('; '), 'content-type': 'application/json', ...(hesap ? { 'x-hesap': hesap } : {}) } });
    for (const c of r.headers.getSetCookie()) { const [ad, v] = c.split(';')[0].split('='); cerezler[ad] = v; }
    return { durum: r.status, hesap: r.headers.get('x-hesap'), veri: await r.json() };
  };
  return { app, istek };
}

test('kurum: eski amirin sekmesinden gelen iş yeni amirin adına yazılmaz', async (t) => {
  const { app, istek } = await sunucu(t, { DEMO_MODE: 'false', KIOSK_KODU: 'depokiosk2026qr' });
  const db = app.kurumStore;
  for (const [kod, ad] of [['K-ALI', 'Ali Er'], ['K-ÇAN', 'Çan Öz']]) {   // Türkçe harfli kod başlıkta kodlanmış gider
    db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, aktif, eposta, parola) VALUES (?, ?, ?, 'amir', 1, 1, ?, ?)", kod, kod, ad, `${ad[0].toLowerCase()}@f.test`, app.parolaOzeti(PAROLA));
  }
  db.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum) VALUES ('T-01', 'terminal', 'El terminali', 'Ofis', 'uygun')");
  const gir = (eposta) => istek('giris', { eposta, parola: PAROLA });
  assert.equal((await gir('a@f.test')).durum, 200);
  const ali = (await istek('envanter')).hesap;
  assert.equal(ali, 'K-ALI');
  assert.equal((await istek('cikis', {}, ali)).durum, 200);
  assert.equal((await gir('ç@f.test')).durum, 200);
  const can = (await istek('envanter')).hesap;
  assert.equal(can, encodeURIComponent('K-ÇAN'));
  const not = { durum: 'kullanim_disi', not: 'Ekranı çatlak, servise gidecek' };
  const r = await istek('ekipman/T-01/durum', not, ali);
  assert.equal(r.durum, 409);
  assert.equal(r.veri.kod, 'hesap_degisti');
  assert.equal(db.get("SELECT durum FROM ekipman WHERE kod = 'T-01'").durum, 'uygun');
  // Okuma durmaz ama yanıt oturumdaki kişiyi söyler; kendi sekmesi ve başlıksız (eski) ekran çalışır
  assert.equal((await istek('envanter', undefined, ali)).durum, 200);
  assert.equal((await istek('ekipman/T-01/durum', not, can)).durum, 200);
  assert.equal((await istek('ekipman/T-01/durum', { durum: 'uygun', not: 'Onarıldı, denendi' })).durum, 200);
  // Kiosk: kimliği sicil + PIN verir, oturumun değişmesi çalışanın işini durdurmaz; sicilsiz (amir kendi adına) iş durur
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, aktif, pin) VALUES ('K-EDA', '2001', 'Eda Ak', 'calisan', 1, 1, ?)", app.parolaOzeti('246810'));
  const cevaplar = Object.fromEntries((await istek('ekipman/T-01')).veri.liste.map((m) => [m, true]));
  const eda = { sicil: '2001', pin: '246810' };
  for (const yol of ['teslim', 'teslim/on', 'benim', 'iade', 'liste']) assert.equal((await istek(yol, { ekipman: 'T-01', cevaplar }, ali)).veri.kod, 'hesap_degisti', yol);
  assert.equal((await istek('teslim', { ...eda, pin: '111111', ekipman: 'T-01', cevaplar }, ali)).durum, 401);
  assert.equal((await istek('teslim', { ...eda, ekipman: 'T-01', cevaplar }, ali)).veri.tamam, true);
  assert.equal(db.get("SELECT kisi FROM zimmet WHERE ekipman = 'T-01' AND iade IS NULL").kisi, 'K-EDA');
  assert.equal((await istek('iade', { ...eda, ekipman: 'T-01' }, ali)).durum, 200);
  const yukle = await istek('fotograf', { bos: 1 }, ali);   // JPEG değil: hesap yüzünden değil içerik yüzünden durur
  assert.notEqual(yukle.veri.kod, 'hesap_degisti');
  db.run("DELETE FROM denetim WHERE kim = 'K-EDA'");
  assert.ok(db.all("SELECT kim FROM denetim WHERE nesne = 'T-01'").every((d) => d.kim === 'K-ÇAN'));
});

test('demo: rol değiştirme eski sekmeden de çalışır, başka rolün işi yazılmaz', async (t) => {
  const { istek } = await sunucu(t, { DEMO_MODE: 'true' });
  await istek('demo', {});
  await istek('rol', { rol: 'amir' });
  const amir = (await istek('envanter')).hesap;
  await istek('rol', { rol: 'yonetici' });
  assert.equal((await istek('sayim', { bolge: 'x', bulunan: [] }, amir)).veri.kod, 'hesap_degisti');
  assert.equal((await istek('rol', { rol: 'amir' }, amir)).durum, 200);
  assert.notEqual((await istek('sayim', { bolge: 'x', bulunan: [] }, amir)).veri.kod, 'hesap_degisti');
});
