// Ön test kararları (Yusuf, 18 Aralık 2026): her karar sunucuda (servis ve API) denenir; ekranda gizlemek yetmez.
//   1 amir kişi satırlarını yalnız kendi vardiyası için görür · 2 hasarı bildiren ekipmanı geri açamaz · 3 periyodik sağlık
//   raporu · 4 vardiya dışı teslim işaretlenir · 5 vardiya değişince araç zimmeti kontrol listesi bekler · 6 teslimde belge uyarısı
//   Ortak: başkasındaki zimmet devralınmaz (ekipman başkasındayken alınamaz, iade ve liste yalnız sahibinden).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';
import { turBul, demoPin } from '../src/cekirdek/katalog.js';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const DK = 60_000, GUN = 86_400_000;
const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, AMIR2 = { rol: 'amir', kisi: 'K-TOZTURK' }, YON = { rol: 'yonetici', kisi: 'K-NBOZKURT' };
const TR = (s) => Date.parse(`${s}+03:00`);
const evet = (tur) => Object.fromEntries(turBul(tur).liste.map((m) => [m, true]));

/** Demo alanı + elle eklenen, demo hikâyesinden bağımsız deneme kişileri. */
function alan(baslangic = TR('2026-12-18T15:30:00')) {
  let simdi = baslangic;
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  const servis = servisOlustur({ store, simdi: () => simdi, demo: true });
  const kisi = (kod, vardiya, belgeler = { forklift: 400, saglik: 200 }, rol = 'calisan') => {
    store.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya) VALUES (?, ?, ?, ?, ?)', kod, String(90000 + Number(kod.slice(-2))), `Deneme ${kod}`, rol, vardiya);
    for (const [tur, gun] of Object.entries(belgeler)) store.run('INSERT INTO belge (kisi, tur, baslangic, bitis, belge_no, ekleyen, tarih) VALUES (?, ?, ?, ?, NULL, ?, ?)', kod, tur, simdi - 30 * GUN, simdi + gun * GUN, 'K-NBOZKURT', simdi);
    return kod;
  };
  const bosta = (tur, haric = []) => servis.envanter(YON).ekipmanlar.find((e) => e.tur === tur && e.durum === 'uygun' && !e.kimde && !haric.includes(e.kod) && !['gecti', 'yok', 'uygunsuz'].includes(e.kontrol.durum)).kod;
  const al = (kod, ekipman) => servis.teslimAl(kod, { ekipman, cevaplar: evet(store.get('SELECT tur FROM ekipman WHERE kod = ?', ekipman).tur) });
  return { store, servis, kisi, bosta, al, ilerle: (ms) => { simdi += ms; }, simdi: () => simdi };
}

test('karar 1: amir kişi satırlarını (belge, "kim neden alamadı", eğitim şartı) yalnız kendi vardiyası için görür; ekipman listesi herkese açık', () => {
  const { store, servis, kisi, bosta } = alan();
  const v2 = kisi('K-T02', 2, { forklift: -3, saglik: 100 }); // belgesi dolmuş, 2. vardiya
  const v1 = kisi('K-T01', 1, { forklift: -3, saglik: 100 });
  const fl = bosta('forklift');
  servis.teslimOn(v2, fl); servis.teslimOn(v1, fl); // ikisi de 2. kapıya takılır, engel yazılır
  const amir = servis.vardiya(AMIR), yon = servis.vardiya(YON);
  assert.ok(yon.engeller.some((g) => g.kisi === v2) && yon.engeller.some((g) => g.kisi === v1), 'yönetici hepsini görür');
  assert.ok(amir.engeller.some((g) => g.kisi === v1), 'amir kendi vardiyasınınkini görür');
  assert.ok(!amir.engeller.some((g) => g.kisi === v2), 'amir başka vardiyanın engelini görmez');
  assert.ok(!amir.belgeUyari.some((b) => b.vardiya !== 1), 'belge uyarısında yalnız 1. vardiya');
  assert.ok(yon.belgeUyari.some((b) => b.kisi === v2));
  assert.deepEqual(amir.kapsam, { tumu: false, vardiya: 1 });
  assert.deepEqual(amir.acik.map((z) => z.id), yon.acik.map((z) => z.id), 'açık zimmet (ekipman) listesi aynı');
  const b = servis.belgeler(AMIR);
  assert.ok(b.kisiler.length && b.kisiler.every((k) => k.vardiya === 1), 'Belgeler: yalnız 1. vardiya');
  assert.ok(!b.egitimSartlari.some((s) => s.kisi === 'K-O14'), 'Okan (3. vardiya) eğitim şartı amire görünmez');
  assert.ok(servis.belgeler(YON).egitimSartlari.some((s) => s.kisi === 'K-O14'));
  assert.ok(servis.belgeler(YON).kisiler.some((k) => k.vardiya === 3));
  // Vardiyası tanımsız amir kişi satırı görmez (en güvenli yol)
  store.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya) VALUES ('K-AMIRX', '19999', 'Vardiyasız Amir', 'amir', NULL)");
  const x = { rol: 'amir', kisi: 'K-AMIRX' };
  assert.equal(servis.belgeler(x).kisiler.length, 0);
  assert.equal(servis.vardiya(x).engeller.length, 0);
  assert.equal(servis.vardiya(x).belgeUyari.length, 0);
});

test('karar 2: hasarı bildiren kişi o ekipmanı geri "uygun"a açamaz; başka amir ya da yönetici açar', () => {
  const { servis, kisi, bosta } = alan();
  const t = bosta('terminal');
  servis.teslimAl(AMIR.kisi, { ekipman: t, cevaplar: evet('terminal') });
  servis.iade(AMIR.kisi, 'amir', { ekipman: t, durum: 'hasarli', not: 'Ekran çatlak, dokunmatik yok' });
  assert.equal(servis.ekipmanDetay(AMIR, t).hasarBildiren.sen, true);
  assert.throws(() => servis.durumDegistir(AMIR, t, { durum: 'uygun', not: 'Ekran değişti, denendi' }), (e) => e.durum === 403 && e.kod === 'kendi_hasari');
  assert.equal(servis.ekipman(t, true).durum, 'kullanim_disi', 'kendi açamadı');
  assert.equal(servis.ekipmanDetay(AMIR2, t).hasarBildiren.sen, false);
  assert.equal(servis.durumDegistir(AMIR2, t, { durum: 'uygun', not: 'Ekran değişti, denendi' }).durum, 'uygun', 'başka amir açar');
  // Yönetici kendi bildirdiğini de açamaz; amir açar. Kayıp şüphesinden "bulundu, hasarlı" da bildirmedir.
  const t2 = bosta('terminal', [t]);
  servis.teslimAl(YON.kisi, { ekipman: t2, cevaplar: evet('terminal') });
  servis.iade(YON.kisi, 'yonetici', { ekipman: t2, durum: 'eksik', not: 'Kalem yok, kılıf yok' });
  assert.throws(() => servis.durumDegistir(YON, t2, { durum: 'uygun', not: 'Kalem bulundu' }), /başka bir amir/);
  assert.equal(servis.durumDegistir(AMIR, t2, { durum: 'uygun', not: 'Kalem bulundu' }).durum, 'uygun');
  // Çalışanın bildirdiği hasarı amir açabilir (değişmedi)
  const t3 = bosta('terminal', [t, t2]);
  const op = kisi('K-T13', 1);
  assert.equal(servis.teslimAl(op, { ekipman: t3, cevaplar: evet('terminal') }).tamam, true);
  servis.iade(op, 'calisan', { ekipman: t3, durum: 'hasarli', not: 'Kasa çatlak, çalışıyor' });
  assert.equal(servis.durumDegistir(AMIR, t3, { durum: 'uygun', not: 'Kasa değişti' }).durum, 'uygun');
});

test('karar 3: forklift ve reach truck için periyodik sağlık raporu ikinci belge; yoksa ya da dolduysa teslim durur', () => {
  const { servis, kisi, bosta } = alan();
  const yok = kisi('K-T03', 1, { forklift: 400 });
  const doldu = kisi('K-T04', 1, { forklift: 400, saglik: -2 });
  const tamam = kisi('K-T05', 1, { forklift: 400, saglik: 90 });
  const fl = bosta('forklift'), rt = bosta('reach');
  assert.match(servis.teslimKontrolu(yok, fl).neden, /Periyodik sağlık raporu gerekli; kayıtlı belgen yok/);
  assert.equal(servis.teslimKontrolu(yok, rt).kapi, 2, 'reach truck da ister');
  assert.match(servis.teslimKontrolu(doldu, fl).neden, /Periyodik sağlık raporu süren 2 gün önce doldu/);
  assert.equal(servis.teslimKontrolu(doldu, bosta('terminal')).alabilir, true, 'terminal belge istemez');
  assert.equal(servis.teslimKontrolu(tamam, fl).alabilir, true);
  // Belgeler ekranında sütun, katalogda "kurum belirler" ve ayarlanabilir öneri süresi
  assert.ok(servis.belgeler(YON).turler.some((t) => t.kod === 'saglik' && t.kurumBelirler));
  assert.equal(servis.belgeler(YON).kisiler.find((k) => k.kod === yok).belgeler.saglik.durum, 'yok');
  servis.belgeEkle(YON, { kisi: yok, tur: 'saglik', bitis: '2027-06-30' });
  assert.equal(servis.teslimKontrolu(yok, fl).alabilir, true, 'rapor girilince açılır');
  const store = openStore(':memory:');
  alaniDoldur(store, TR('2026-12-18T10:00:00'));
  assert.equal(servisOlustur({ store, saglikAy: 6 }).katalog().belgeTurleri.find((b) => b.kod === 'saglik').gecerlilikAy, 6);
  assert.equal(loadConfig({ SAGLIK_RAPORU_AY: '24' }).saglikRaporuAy, 24);
  assert.equal(loadConfig({}).saglikRaporuAy, 12);
});

test('karar 4: vardiyası dışında teslim engellenmez, amirin listesinde işaretlenir', () => {
  const { servis, kisi, bosta, ilerle } = alan(TR('2026-12-18T10:00:00'));
  const ici = kisi('K-T06', 1), disi = kisi('K-T07', 2);
  const t1 = bosta('terminal'), t2 = bosta('terminal', [t1]);
  assert.equal(servis.teslimAl(ici, { ekipman: t1, cevaplar: evet('terminal') }).tamam, true);
  assert.equal(servis.teslimAl(disi, { ekipman: t2, cevaplar: evet('terminal') }).tamam, true, 'engellenmez');
  let v = servis.vardiya(AMIR);
  assert.equal(v.acik.find((z) => z.ekipman === t1).vardiyaDisi, false);
  assert.equal(v.acik.find((z) => z.ekipman === t2).vardiyaDisi, true);
  assert.ok(v.ozet.vardiyaDisi >= 1);
  // Alış anına göre: kendi vardiyasına girince işaret kaybolmaz (o teslim vardiyası dışındaydı)
  ilerle(7 * 60 * DK);
  v = servis.vardiya(AMIR);
  assert.equal(v.acik.find((z) => z.ekipman === t2).vardiyaDisi, true);
});

test('karar 5: vardiya değişince açık araç zimmeti kontrol listesi bekler; yalnız sahibi yeniden doldurur', () => {
  const { servis, kisi, bosta, ilerle, store } = alan(TR('2026-12-18T15:30:00'));
  const op = kisi('K-T08', 1), baska = kisi('K-T09', 1);
  const fl = bosta('forklift'), t = bosta('terminal');
  servis.teslimAl(op, { ekipman: fl, cevaplar: evet('forklift') });
  servis.teslimAl(op, { ekipman: t, cevaplar: evet('terminal') });
  assert.equal(servis.ekipman(fl, true).kimde.listeBekliyor, false, 'aynı vardiyada beklemez');
  assert.throws(() => servis.listeYenile(op, { ekipman: fl, cevaplar: evet('forklift') }), (e) => e.durum === 409);
  ilerle(40 * DK); // 16:10, 2. vardiya
  const e = servis.ekipman(fl, true);
  assert.equal(e.kimde.listeBekliyor, true);
  assert.equal(e.gorunen, 'kontrol_bekliyor');
  assert.equal(servis.ekipman(t, true).kimde.listeBekliyor, false, 'terminal araç değil');
  assert.ok(servis.benim(op).acik.find((z) => z.ekipman === fl).listeBekliyor);
  assert.equal(servis.vardiya(AMIR).acik.find((z) => z.ekipman === fl).listeBekliyor, true);
  assert.ok(servis.vardiya(AMIR).ozet.listeBekliyor >= 1);
  // Devralma yok: başkası dolduramaz; eksik cevap kabul edilmez
  assert.throws(() => servis.listeYenile(baska, { ekipman: fl, cevaplar: evet('forklift') }), (x) => x.durum === 403);
  assert.throws(() => servis.listeYenile(op, { ekipman: fl, cevaplar: {} }), /her maddeyi/);
  const r = servis.listeYenile(op, { ekipman: fl, cevaplar: evet('forklift') });
  assert.equal(r.tamam, true);
  assert.equal(servis.ekipman(fl, true).kimde.listeBekliyor, false);
  assert.equal(store.get("SELECT count(*) n FROM kontrol_cevabi WHERE zimmet = ? AND tarih IS NOT NULL", r.zimmet).n, turBul('forklift').liste.length);
  // Bir sonraki vardiyada yine sorulur; "hayır" ekipmanı kullanım dışına alır, zimmet açık kalır (operatör hasarlı iade eder)
  ilerle(8 * 60 * DK);
  const cevap = { ...evet('forklift'), 'Fren ve el freni tutuyor': false };
  const h = servis.listeYenile(op, { ekipman: fl, cevaplar: cevap });
  assert.equal(h.tamam, false);
  assert.equal(h.kullanimDisi, true);
  assert.equal(servis.ekipman(fl, true).durum, 'kullanim_disi');
  assert.ok(servis.ekipman(fl, true).kimde, 'zimmet açık kalır');
  assert.equal(servis.iade(op, 'calisan', { ekipman: fl, durum: 'hasarli', not: 'Fren tutmuyor, vardiya başı kontrol' }).tamam, true);
});

test('karar 6: belgesi 7 gün içinde dolacak operatöre teslim sonucunda tek satır uyarı', () => {
  const { servis, kisi, bosta } = alan();
  const yakin = kisi('K-T10', 1, { forklift: 5, saglik: 200 });
  const saglikYakin = kisi('K-T11', 1, { forklift: 400, saglik: 3 });
  const uzak = kisi('K-T12', 1, { forklift: 30, saglik: 200 });
  const fl1 = bosta('forklift'), fl2 = bosta('forklift', [fl1]), fl3 = bosta('forklift', [fl1, fl2]);
  assert.match(servis.teslimAl(yakin, { ekipman: fl1, cevaplar: evet('forklift') }).uyari, /^Forklift operatör belgesi 5 gün sonra doluyor; amirine söyle\.$/);
  assert.match(servis.teslimAl(saglikYakin, { ekipman: fl2, cevaplar: evet('forklift') }).uyari, /Periyodik sağlık raporu 3 gün sonra doluyor/);
  assert.equal(servis.teslimAl(uzak, { ekipman: fl3, cevaplar: evet('forklift') }).uyari, null, '7 günden uzaksa uyarı yok');
});

// --- API: kurallar ekranda değil sunucuda ---------------------------------------------------------
async function sunucu(simdi) {
  const config = loadConfig({ DEMO_MODE: 'true', DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-karar-')), APP_URL: 'http://127.0.0.1/' });
  const app = createApp({ config, simdi });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const kok = `http://127.0.0.1:${srv.address().port}`;
  let cerez = '';
  const istek = async (yol, govde) => {
    const r = await fetch(kok + yol, { method: govde ? 'POST' : 'GET', headers: { ...(cerez ? { cookie: cerez } : {}), ...(govde ? { 'content-type': 'application/json' } : {}) }, body: govde ? JSON.stringify(govde) : undefined });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const ad = kv.split('=')[0]; cerez = [...cerez.split('; ').filter((x) => x && !x.startsWith(ad + '=')), kv].join('; '); }
    return { durum: r.status, veri: await r.json() };
  };
  return { istek, kapat: () => { srv.close(); app.kapat(); } };
}

test('API: amirin belge ve vardiya ekranı yalnız kendi vardiyası; kendi hasarını açamaz; kontrol listesi yeniden ve teslim uyarısı', async (t) => {
  let simdi = TR('2026-12-18T15:30:00');
  const s = await sunucu(() => simdi);
  t.after(s.kapat);
  await s.istek('/api/demo', {});
  await s.istek('/api/rol', { rol: 'amir' });
  const b = (await s.istek('/api/belgeler')).veri;
  assert.ok(b.kisiler.every((k) => k.vardiya === 1) && !b.kisiler.some((k) => k.kod === 'K-O09'), 'Volkan (2. vardiya) amire gelmez');
  assert.ok(b.turler.some((x) => x.kod === 'saglik'));
  assert.ok(!(await s.istek('/api/vardiya')).veri.belgeUyari.some((x) => x.kisi === 'K-O09'));
  await s.istek('/api/rol', { rol: 'yonetici' });
  assert.ok((await s.istek('/api/belgeler')).veri.kisiler.some((k) => k.kod === 'K-O09'));
  // Kemal (belgesi 6 gün sonra doluyor) forklift alır: uyarı satırı
  const bos = (await s.istek('/api/kiosk')).veri.ekipmanlar.filter((e) => !e.kimde && e.durum === 'uygun' && !['gecti', 'yok', 'uygunsuz'].includes(e.kontrol.durum));
  const fl = bos.find((e) => e.tur === 'forklift');
  const kemal = { sicil: '10204', pin: demoPin('10204') };
  await s.istek('/api/rol', { rol: 'calisan' });
  const r = await s.istek('/api/teslim', { ...kemal, ekipman: fl.kod, cevaplar: Object.fromEntries(fl.liste.map((m) => [m, true])) });
  assert.equal(r.durum, 201);
  assert.match(r.veri.uyari, /6 gün sonra doluyor/);
  // Vardiya değişti: liste yeniden; başkası (Ali) dolduramaz
  simdi += 40 * DK;
  assert.equal((await s.istek(`/api/ekipman/${fl.kod}`)).veri.gorunen, 'kontrol_bekliyor');
  const cevap = Object.fromEntries(fl.liste.map((m) => [m, true]));
  assert.equal((await s.istek('/api/liste', { sicil: '10201', pin: demoPin('10201'), ekipman: fl.kod, cevaplar: cevap })).durum, 403);
  assert.equal((await s.istek('/api/liste', { ekipman: fl.kod, cevaplar: cevap })).durum, 400, 'PIN olmadan olmaz');
  assert.equal((await s.istek('/api/liste', { ...kemal, ekipman: fl.kod, cevaplar: cevap })).veri.tamam, true);
  // Amir kendi bildirdiği hasarı geri açamaz (API)
  await s.istek('/api/rol', { rol: 'amir' });
  const tr = bos.find((e) => e.tur === 'terminal');
  assert.equal((await s.istek('/api/teslim', { ekipman: tr.kod, cevaplar: Object.fromEntries(tr.liste.map((m) => [m, true])) })).durum, 201);
  assert.equal((await s.istek('/api/iade', { ekipman: tr.kod, durum: 'hasarli', not: 'Ekran çatlak, dokunmatik yok' })).durum, 200);
  const ac = await s.istek(`/api/ekipman/${tr.kod}/durum`, { durum: 'uygun', not: 'Ekran değişti' });
  assert.equal(ac.durum, 403);
  assert.equal(ac.veri.kod, 'kendi_hasari');
  await s.istek('/api/rol', { rol: 'yonetici' });
  assert.equal((await s.istek(`/api/ekipman/${tr.kod}/durum`, { durum: 'uygun', not: 'Ekran değişti' })).durum, 200, 'yönetici açar');
});
