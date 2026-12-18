// Saf kurallar: dört kapı, iade sonucu, belge ve kontrol durumu, kayıp şüphesi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUN, SAAT, belgeDurumu, iadeSonucu, kayipSuphesi, kontrolDurumu, teslimKapilari } from '../src/cekirdek/kurallar.js';
import { turBul } from '../src/cekirdek/katalog.js';

const simdi = Date.UTC(2026, 10, 27, 9);
const forklift = turBul('forklift');
const fl = (ek = {}) => ({ kod: 'FL-03', tur: 'forklift', durum: 'uygun', son_kontrol: simdi - 100 * GUN, ...ek });
const kemal = { kod: 'K-O04', ad: 'Kemal Aksoy' };
const belge = [{ tur: 'forklift', bitis: simdi + 400 * GUN }, { tur: 'saglik', bitis: simdi + 200 * GUN }];
const kapi = (o) => teslimKapilari({ ekipman: fl(), tur: forklift, kisi: kemal, belgeler: belge, acikZimmetler: [], cevaplar: null, simdi, ...o });
const hepsiEvet = Object.fromEntries(forklift.liste.map((m) => [m, true]));

test('dört kapı sırayla: uygun ekipman, belge, aynı tür, kontrol listesi', () => {
  assert.equal(kapi({}).gecti, true);
  assert.equal(kapi({}).listeBekliyor, true);
  assert.equal(kapi({ ekipman: fl({ durum: 'kullanim_disi', durum_notu: 'Fren' }) }).kapi, 1);
  assert.equal(kapi({ ekipman: fl({ durum: 'kayip' }) }).kapi, 1);
  assert.equal(kapi({ ekipman: fl({ son_kontrol: simdi - 400 * GUN }) }).kapi, 1, 'periyodik kontrol geçmiş');
  assert.match(kapi({ acikZimmetler: [{ ekipman: 'FL-03', kisi: 'K-O01', tur: 'forklift' }] }).neden, /başkasında/);
  assert.match(kapi({ acikZimmetler: [{ ekipman: 'FL-03', kisi: 'K-O04', tur: 'forklift' }] }).neden, /zaten sende/);
  assert.equal(kapi({ belgeler: [] }).kapi, 2);
  const doldu = kapi({ belgeler: [{ tur: 'forklift', bitis: simdi - 3 * GUN }, belge[1]] });
  assert.equal(doldu.kapi, 2);
  assert.match(doldu.neden, /3 gün önce doldu/);
  assert.equal(kapi({ belgeler: [{ tur: 'forklift', bitis: simdi - 3 * GUN }, { tur: 'forklift', bitis: simdi + 50 * GUN }, belge[1]] }).gecti, true, 'en yeni belge sayılır');
  assert.equal(kapi({ acikZimmetler: [{ ekipman: 'FL-01', kisi: 'K-O04', tur: 'forklift' }] }).kapi, 3);
  assert.equal(kapi({ acikZimmetler: [{ ekipman: 'T-01', kisi: 'K-O04', tur: 'terminal' }] }).gecti, true, 'başka türden zimmet engel değil');
});

test('4. kapı: eksik cevap ayrı, "hayır" ayrı; hepsi evet geçer', () => {
  assert.equal(kapi({ cevaplar: {} }).eksik, true);
  const hayir = kapi({ cevaplar: { ...hepsiEvet, 'Fren ve el freni tutuyor': false } });
  assert.equal(hayir.kapi, 4);
  assert.deepEqual(hayir.hayirlar, ['Fren ve el freni tutuyor']);
  assert.equal(kapi({ cevaplar: hepsiEvet }).gecti, true);
});

test('belge kapısı belge istemeyen türde sorulmaz', () => {
  const r = teslimKapilari({ ekipman: { kod: 'T-01', tur: 'terminal', durum: 'uygun' }, tur: turBul('terminal'), kisi: kemal, belgeler: [], acikZimmetler: [], cevaplar: null, simdi });
  assert.equal(r.gecti, true);
});

test('iade: hasarlı ve eksik ekipmanı kullanım dışına alır, not ister', () => {
  assert.deepEqual(iadeSonucu('saglam'), { ekipmanDurumu: 'uygun', olay: null });
  assert.throws(() => iadeSonucu('hasarli', ''), /kısaca yaz/);
  assert.deepEqual(iadeSonucu('hasarli', 'Ekran çatlak'), { ekipmanDurumu: 'kullanim_disi', olay: 'hasar' });
  assert.equal(iadeSonucu('eksik', 'Kalem yok, kılıf yok').olay, 'eksik');
  assert.throws(() => iadeSonucu('kayboldu'), /sağlam/);
});

test('belge ve periyodik kontrol durumu, kayıp şüphesi', () => {
  assert.equal(belgeDurumu(null, simdi).durum, 'yok');
  assert.equal(belgeDurumu({ bitis: simdi + 10 * GUN }, simdi).durum, 'yaklasiyor');
  assert.equal(belgeDurumu({ bitis: simdi + 31 * GUN }, simdi).durum, 'gecerli');
  assert.equal(kontrolDurumu(null, null, simdi).durum, 'gerekmez');
  assert.equal(kontrolDurumu(null, 12, simdi).durum, 'yok');
  assert.equal(kontrolDurumu(simdi - 350 * GUN, 12, simdi).durum, 'yaklasiyor');
  assert.equal(kontrolDurumu(simdi - 370 * GUN, 12, simdi).durum, 'gecti');
  assert.equal(kayipSuphesi({ alis: simdi - 13 * SAAT, iade: null, kalici: 0 }, simdi), true);
  assert.equal(kayipSuphesi({ alis: simdi - 11 * SAAT, iade: null, kalici: 0 }, simdi), false);
  assert.equal(kayipSuphesi({ alis: simdi - 90 * GUN, iade: null, kalici: 1 }, simdi), false, 'kalıcı zimmet kayıp olmaz');
});

test('periyodik kontrol raporu: İSG-KATİP sözleşmesi ve imza türü şart', async () => {
  const { kontrolRaporu } = await import('../src/cekirdek/kurallar.js');
  assert.throws(() => kontrolRaporu({ imza: 'e_imza' }), (e) => e.kod === 'katip');
  assert.throws(() => kontrolRaporu({ katip: 'evet', imza: 'e_imza' }), (e) => e.kod === 'katip', 'yalnız true kabul');
  assert.throws(() => kontrolRaporu({ katip: true, imza: 'faks' }), (e) => e.kod === 'imza');
  assert.deepEqual(kontrolRaporu({ katip: true, imza: 'islak', raporNo: '  PK-7 ' }), { katip: true, imza: 'islak', no: 'PK-7' });
  assert.equal(kontrolRaporu({ katip: true, imza: 'e_imza' }).no, null);
});

test('2. kapı: açık işe dönüş eğitimi şartı belge isteyen ekipmanı kapatır', async () => {
  const { teslimKapilari } = await import('../src/cekirdek/kurallar.js');
  const { turBul } = await import('../src/cekirdek/katalog.js');
  const simdi = Date.UTC(2026, 10, 30, 9);
  const ortak = { kisi: { kod: 'K-O01', ad: 'Ali' }, belgeler: [{ tur: 'forklift', bitis: simdi + 400 * 86_400_000 }, { tur: 'saglik', bitis: simdi + 200 * 86_400_000 }], acikZimmetler: [], simdi };
  const fl = { kod: 'FL-01', tur: 'forklift', durum: 'uygun', son_kontrol: simdi - 10 * 86_400_000 };
  assert.equal(teslimKapilari({ ...ortak, ekipman: fl, tur: turBul('forklift') }).gecti, true);
  const s = teslimKapilari({ ...ortak, ekipman: fl, tur: turBul('forklift'), egitimSartlari: [{ sebep: 'uzun_ayrilik', baslangic: simdi }] });
  assert.equal(s.kapi, 2);
  assert.match(s.neden, /6 aydan uzun ayrılık nedeniyle bilgi yenileme eğitimi bekleniyor/);
  const t = { kod: 'T-01', tur: 'terminal', durum: 'uygun', son_kontrol: null };
  assert.equal(teslimKapilari({ ...ortak, ekipman: t, tur: turBul('terminal'), egitimSartlari: [{ sebep: 'uzun_ayrilik', baslangic: simdi }] }).gecti, true, 'belge istemeyen ekipman etkilenmez');
});

test('sayım karşılaştırması: kimsede olmayan ama yerinde olmayan eksik, birinde görünüp yerinde olan fazla', async () => {
  const { sayimKarsilastir } = await import('../src/cekirdek/kurallar.js');
  const bolgedeki = ['TS-01', 'TS-02', 'TS-03', 'TS-04'].map((kod) => ({ kod }));
  const r = sayimKarsilastir({ bolgedeki, acik: new Set(['TS-03', 'TS-04']), bulunan: new Set(['TS-01', 'TS-04']) });
  assert.deepEqual(r, { beklenen: 2, bulunan: 1, eksik: ['TS-02'], fazla: ['TS-04'], kayipBulunan: [], tamam: false });
  assert.equal(sayimKarsilastir({ bolgedeki, acik: new Set(['TS-03']), bulunan: new Set(['TS-01', 'TS-02', 'TS-04']) }).tamam, true);
  // Kullanım dışı ekipman onarımda olabilir: yerinde olmaması eksik sayılmaz
  const onarimda = sayimKarsilastir({ bolgedeki: [{ kod: 'FL-07', durum: 'kullanim_disi' }, { kod: 'FL-01', durum: 'uygun' }], acik: new Set(), bulunan: new Set(['FL-01']) });
  assert.deepEqual([onarimda.beklenen, onarimda.eksik], [1, []]);
});

test('3. kapı: sürülen araçlardan (forklift, reach truck, akülü transpalet) bir kişide tek tane; terminal ve telsiz engel değil', () => {
  const uzerinde = (...z) => z.map(([ekipman, tur, kisi = 'K-O04']) => ({ ekipman, tur, kisi }));
  for (const tur of ['reach', 'transpalet']) {
    const r = kapi({ acikZimmetler: uzerinde(['X-01', tur]) });
    assert.equal(r.kapi, 3, tur);
    assert.match(r.neden, /Üzerinde X-01 var\. Aynı anda tek araç/);
  }
  assert.equal(kapi({ acikZimmetler: uzerinde(['T-01', 'terminal'], ['TS-01', 'telsiz'], ['YK-01', 'kemer']) }).gecti, true, 'araçla birlikte taşınır');
  assert.equal(kapi({ acikZimmetler: uzerinde(['RT-01', 'reach', 'K-O01']) }).gecti, true, 'başkasının aracı engel değil');
});
