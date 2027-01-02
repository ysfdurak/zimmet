// Ekipman el değiştirdikten sonra bulunan hasar (kullanıcı kararı, 1 Ocak 2027): kişi adı olmadan ekipmanın siciline yazılır.
// Hasarlı iadedeki kurallar aynen işler: kullanım dışı, araçta İSG onayı, kaydı giren kendisi geri açamaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { openStore } from '../server/store.js';
import { servisOlustur } from '../server/servis.js';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { turBul } from '../src/cekirdek/katalog.js';

const an = Date.parse('2026-12-18T10:00:00+03:00');
const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, YONETICI = { rol: 'yonetici', kisi: 'K-NBOZKURT' }, ISG = { rol: 'isg', kisi: 'K-ESAHIN' };

function alan() {
  let t = an;
  const store = openStore(':memory:');
  alaniDoldur(store, an);
  const servis = servisOlustur({ store, simdi: () => (t += 1000), demo: true });
  const bos = (tur) => servis.kiosk(true).ekipmanlar.find((e) => e.tur === tur && !e.kimde && e.gorunen === 'bosta').kod;
  return { store, servis, bos, ilerle: (ms) => { t += ms; } };
}

test('hasar ekipmana yazılır, önceki ve şimdiki kullanan sorumlu görünmez; sicil, envanter, pano ve CSV aynı sayar', () => {
  const { store, servis, bos } = alan();
  const kod = bos('terminal');
  const [ilk, sonra] = store.all("SELECT kod, ad FROM kisi k WHERE rol = 'calisan' AND aktif = 1 AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.kisi = k.kod AND z.iade IS NULL)");
  const al = (k) => assert.equal(servis.teslimAl(k.kod, { ekipman: kod, cevaplar: Object.fromEntries(turBul('terminal').liste.map((m) => [m, true])) }).tamam, true);
  al(ilk); servis.iade(ilk.kod, 'calisan', { ekipman: kod }); al(sonra);
  const say = () => ({ sicil: servis.hasarSicili(AMIR).satirlar.find((r) => r.kod === kod)?.hasar ?? 0, envanter: servis.envanter(AMIR).ekipmanlar.find((e) => e.kod === kod).hasar60, pano: servis.pano(YONETICI).hasar });
  const once = say();
  const r = servis.hasarEkle(AMIR, kod, { not: 'Ekran köşesi çatlak', fotolar: ['ekran-catlak', 'saglam', 'yok'] });
  assert.equal(r.durum, 'kullanim_disi');
  const d = servis.ekipmanDetay(AMIR, kod), o = d.olaylar.find((x) => x.tur === 'hasar');
  assert.deepEqual([o.sonradan, o.kim, o.zimmet, o.not, o.fotolar.map((f) => f.sahne)], [true, AMIR.kisi, null, 'Ekran köşesi çatlak', ['ekran-catlak']]);
  for (const k of [ilk, sonra]) {
    assert.ok(!JSON.stringify(d.olaylar).includes(k.ad), 'olaylarda kullanan adı yok');
    assert.deepEqual(servis.benim(k.kod).adinaKapanan, []);
  }
  assert.equal(d.hareketler.find((h) => h.kisi === ilk.kod).durum, 'saglam', 'kapanmış iade değişmez');
  assert.equal(d.kimde.kisi, sonra.kod, 'şimdiki zimmet açık kalır');
  const sonraki = say();
  assert.deepEqual(sonraki, { sicil: once.sicil + 1, envanter: once.envanter + 1, pano: typeof once.pano === 'number' ? once.pano + 1 : once.pano });
  assert.ok(servis.disaHasar(AMIR).satirlar.some((s) => s[0] === kod && s.at(-1) === 'Ekran köşesi çatlak'));
  // Şimdiki kullanan sağlam iade eder: ekipman yine de kullanım dışı kalır
  servis.iade(sonra.kod, 'calisan', { ekipman: kod });
  assert.equal(servis.ekipman(kod, true).durum, 'kullanim_disi');
});

test('yetki, not ve kayıp denetimi; yeniden gönderilen kayıt bir kez sayılır', () => {
  const { store, servis, bos, ilerle } = alan();
  const kod = bos('telsiz'), g = { not: 'Anteni kırık' };
  const say = () => store.get("SELECT count(*) n FROM olay WHERE ekipman = ? AND tur = 'hasar'", kod).n, once = say();
  for (const o of [ISG, { rol: 'calisan', kisi: 'K-O04' }, null]) assert.throws(() => servis.hasarEkle(o, kod, g), (e) => e.durum === 403);
  for (const not of ['', '  a ', undefined, null]) assert.throws(() => servis.hasarEkle(AMIR, kod, { not }), /kısaca yaz/);
  assert.equal(say(), once);
  servis.hasarEkle(YONETICI, kod, g); servis.hasarEkle(YONETICI, kod, g);
  assert.equal(say(), once + 1);
  servis.hasarEkle(AMIR, kod, g);
  ilerle(11 * 60_000); servis.hasarEkle(YONETICI, kod, g);
  assert.equal(say(), once + 3);
  assert.equal(store.get("SELECT count(*) n FROM olay WHERE ekipman = ? AND not_metni LIKE 'Sonradan bulunan hasar%'", kod).n, 1, 'zaten kullanım dışıyken ikinci kez düşürülmez');
  store.run("UPDATE ekipman SET durum = 'kayip' WHERE kod = ?", kod);
  assert.throws(() => servis.hasarEkle(AMIR, kod, g), (e) => e.durum === 409);
});

test('araç İSG onayıyla açılır; hasarı yazan kendisi açamaz, üstüne başkası hasar eklese de', () => {
  const { servis, bos } = alan();
  const fl = bos('forklift'), ts = bos('telsiz'), ac = { durum: 'uygun', not: 'Onarıldı, denendi' };
  servis.hasarEkle(YONETICI, fl, { not: 'Çatalda çatlak' });
  for (const o of [AMIR, YONETICI]) assert.throws(() => servis.durumDegistir(o, fl, ac), (e) => e.kod === 'isg_onayi');
  assert.equal(servis.durumDegistir(ISG, fl, ac).durum, 'uygun');
  servis.hasarEkle(AMIR, ts, { not: 'Anteni kırık' });
  servis.hasarEkle(YONETICI, ts, { not: 'Klipsi de yok' });
  assert.equal(servis.ekipmanDetay(AMIR, ts).hasarBildiren.sen, true);
  for (const o of [AMIR, YONETICI]) assert.throws(() => servis.durumDegistir(o, ts, ac), (e) => e.kod === 'kendi_hasari');
  assert.equal(servis.durumDegistir(ISG, ts, ac).durum, 'uygun');
});

// Denetim (1 Ocak 2027): birinin üzerindeyken yazılan hasar, "kayıp → bulundu" ya da "bulundu, sağlam" yoluyla siliniyor ya da
// yazan amir kendisi açabiliyordu.
for (const tur of ['terminal', 'telsiz', 'kemer', 'forklift', 'reach', 'transpalet']) {
  test(`${tur}: üzerindeyken yazılan hasar hiçbir yoldan onarımsız kapanmaz, yazan kendisi açamaz`, () => {
    const YOLLAR = {
      kayip: (s, kod, z) => { s.kayipKarar(AMIR, z, { karar: 'kayip', not: 'Her yerde arandı', fotolar: ['bos-dolap'] }); s.durumDegistir(AMIR, kod, { durum: 'uygun', not: 'Dolapta bulundu' }); },
      bulundu: (s, kod, z) => s.kayipKarar(AMIR, z, { karar: 'bulundu', durum: 'saglam', not: 'Amir aldı' }),
      iade: (s, kod) => s.iade(AMIR.kisi, 'amir', { ekipman: kod, durum: 'saglam' }),
    };
    for (const [ad, yol] of Object.entries(YOLLAR)) {
      const { store, servis, ilerle } = alan();
      const kod = store.get("SELECT kod FROM ekipman e WHERE tur = ? AND durum = 'uygun' AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.ekipman = e.kod AND z.iade IS NULL)", tur).kod;
      store.run('UPDATE ekipman SET son_kontrol = ?, son_uygunsuz = NULL WHERE kod = ?', an, kod);
      store.run("INSERT INTO zimmet (id, ekipman, kisi, alis) VALUES ('Z-99000', ?, 'K-O04', ?)", kod, an);
      ilerle(13 * 3_600_000);
      servis.hasarEkle(AMIR, kod, { not: 'Gövdede çatlak' });
      yol(servis, kod, 'Z-99000');
      assert.equal(servis.ekipman(kod, true).durum, 'kullanim_disi', ad);
      const ac = { durum: 'uygun', not: 'Onarıldı, denendi', yetkiliMuayene: true };
      assert.throws(() => servis.durumDegistir(AMIR, kod, ac), (e) => ['kendi_hasari', 'isg_onayi'].includes(e.kod), ad);
      if (tur === 'kemer') assert.throws(() => servis.durumDegistir(YONETICI, kod, { ...ac, yetkiliMuayene: false }), /EN 365/);
      assert.equal(servis.durumDegistir(['forklift', 'reach', 'transpalet'].includes(tur) ? ISG : YONETICI, kod, ac).durum, 'uygun', ad);
    }
  });
}

test('geri açılan ekipmana 10 dakika içinde aynı notla yazılan hasar yeni hasardır', () => {
  const { store, servis, bos } = alan();
  const kod = bos('telsiz'), g = { not: 'Anteni kırık' }, say = () => store.get("SELECT count(*) n FROM olay WHERE ekipman = ? AND tur = 'hasar' AND zimmet IS NULL", kod).n;
  servis.hasarEkle(AMIR, kod, g);
  servis.durumDegistir(YONETICI, kod, { durum: 'uygun', not: 'Anten değişti' });
  assert.equal(servis.hasarEkle(AMIR, kod, g).durum, 'kullanim_disi');
  servis.hasarEkle(AMIR, kod, g);
  assert.equal(say(), 2);
});

function png() {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
  const parca = (ad, v) => { const g = Buffer.concat([Buffer.from(ad), v]), u = Buffer.alloc(4), k = Buffer.alloc(4); u.writeUInt32BE(v.length); k.writeUInt32BE(crc(g)); return Buffer.concat([u, g, k]); };
  const bas = Buffer.alloc(13); bas.writeUInt32BE(1, 0); bas.writeUInt32BE(1, 4); bas[8] = 8; bas[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), parca('IHDR', bas), parca('IDAT', deflateSync(Buffer.from([0, 9, 9, 9]))), parca('IEND', Buffer.alloc(0))]);
}

test('kurum: uçtan yazılır, yüklenen fotoğraf görünür ve saklama süresi dolunca silinir', async (t) => {
  let saat = an;
  const dir = mkdtempSync(join(tmpdir(), 'zimmet-sonradan-'));
  const app = createApp({ config: loadConfig({ DEMO_MODE: 'false', KIOSK_KODU: 'depokiosk2026qr', DATA_DIR: dir, APP_URL: 'http://127.0.0.1/', FOTO_SAKLAMA_GUN: '30' }), simdi: () => saat });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const db = app.kurumStore, kok = `http://127.0.0.1:${srv.address().port}/api/`;
  for (const [kod, rol] of [['K-AMR', 'amir'], ['K-UZM', 'isg']]) db.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya, aktif, eposta, parola) VALUES (?, ?, ?, ?, 1, 1, ?, ?)', kod, kod, kod, rol, `${rol}@f.test`, app.parolaOzeti('deneme-parolasi-1'));
  db.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum) VALUES ('T-01', 'terminal', 'El terminali', 'Ofis', 'uygun')");
  const gir = async (rol) => (await fetch(`${kok}giris`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ eposta: `${rol}@f.test`, parola: 'deneme-parolasi-1' }) })).headers.getSetCookie()[0].split(';')[0];
  const amir = await gir('amir'), isg = await gir('isg');
  const post = async (yol, cookie, body, tur = 'application/json') => { const r = await fetch(kok + yol, { method: 'POST', headers: { cookie, 'content-type': tur }, body: tur === 'application/json' ? JSON.stringify(body) : body }); return { durum: r.status, veri: await r.json() }; };
  const foto = await post('fotograf', amir, png(), 'image/png');
  assert.equal(foto.durum, 201, JSON.stringify(foto.veri));
  const g = { not: 'Ekran köşesi çatlak', fotolar: [foto.veri.id] };
  assert.equal((await post('ekipman/T-01/hasar', isg, g)).durum, 403);
  assert.equal((await post('ekipman/T-01/hasar', '', g)).durum, 401);
  assert.equal((await post('ekipman/T-01/hasar', amir, g)).durum, 201);
  const gecmis = async () => (await (await fetch(`${kok}ekipman/T-01/gecmis`, { headers: { cookie: amir } })).json()).olaylar.find((o) => o.sonradan);
  const url = (await gecmis()).fotolar[0].url;
  assert.equal((await fetch(kok + url.replace('api/', ''), { headers: { cookie: amir } })).status, 200);
  const dosya = () => readdirSync(join(dir, 'foto')).length;
  saat += 31 * 86_400_000; app.bakim();
  assert.equal(dosya(), 1, 'onarım sürerken fotoğraf durur');
  db.run("UPDATE ekipman SET durum = 'uygun'"); app.bakim();
  assert.equal(dosya(), 0);
  assert.equal(db.get("SELECT dosya FROM fotograf WHERE sahip_tur = 'olay'").dosya, null);
});
