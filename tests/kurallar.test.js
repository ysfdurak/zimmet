// Saf kurallar: dört kapı, iade sonucu, belge ve kontrol durumu, kayıp şüphesi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GUN, SAAT, belgeDurumu, iadeSonucu, kayipSuphesi, kontrolDurumu, teslimKapilari } from '../src/cekirdek/kurallar.js';
import { turBul } from '../src/cekirdek/katalog.js';

const simdi = Date.UTC(2026, 10, 27, 9);
const forklift = turBul('forklift');
const fl = (ek = {}) => ({ kod: 'FL-03', tur: 'forklift', durum: 'uygun', son_kontrol: simdi - 100 * GUN, ...ek });
const kemal = { kod: 'K-O04', ad: 'Kemal Aksoy' };
const belge = [{ tur: 'forklift', bitis: simdi + 400 * GUN }];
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
  const doldu = kapi({ belgeler: [{ tur: 'forklift', bitis: simdi - 3 * GUN }] });
  assert.equal(doldu.kapi, 2);
  assert.match(doldu.neden, /3 gün önce doldu/);
  assert.equal(kapi({ belgeler: [{ tur: 'forklift', bitis: simdi - 3 * GUN }, { tur: 'forklift', bitis: simdi + 50 * GUN }] }).gecti, true, 'en yeni belge sayılır');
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
