// Kuralların tam sınırı (31 Aralık 2026, bozma testi: tests/bozma.json). Bu kurallar kodda bozulunca bütün takım yeşil
// kalıyordu. Süreler ve sayılar sabitten okunmaz, elle yazılır: sabit değişirse test de fark etsin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { servisOlustur } from '../server/servis.js';
import { alaniDoldur, vardiyaOf } from '../src/cekirdek/uretici.js';
import { turBul } from '../src/cekirdek/katalog.js';
import { GUN, SAAT, belgeDurumu, gorunenDurum, kayipSuphesi, kontrolDurumu, listeBekliyor, teslimKapilari, yaklasanBelge } from '../src/cekirdek/kurallar.js';

const an = Date.parse('2026-12-18T10:00:00+03:00');
const forklift = turBul('forklift');
const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, YONETICI = { rol: 'yonetici', kisi: 'K-NBOZKURT' };
const evet = (tur) => Object.fromEntries(turBul(tur).liste.map((m) => [m, true]));
const kapi = (o) => teslimKapilari({
  ekipman: { kod: 'FL-03', tur: 'forklift', durum: 'uygun', son_kontrol: an - 100 * GUN }, tur: forklift, kisi: { kod: 'K-1', ad: 'Ada' },
  belgeler: [{ tur: 'forklift', bitis: an + 400 * GUN }, { tur: 'saglik', bitis: an + 200 * GUN }], acikZimmetler: [], simdi: an, ...o });

function alan() {
  let t = an;
  const store = openStore(':memory:');
  alaniDoldur(store, an);
  const servis = servisOlustur({ store, simdi: () => t, demo: true });
  const bosta = (tur) => servis.kiosk(true).ekipmanlar.find((e) => e.tur === tur && !e.kimde && e.gorunen === 'bosta')?.kod;
  const tablet = () => store.get("SELECT z.id, z.ekipman, z.kisi FROM zimmet z WHERE z.kalici = 1 AND z.iade IS NULL LIMIT 1");
  return { store, servis, bosta, tablet, ilerle: (ms) => { t += ms; } };
}

test('belge ve kontrol uyarısı tam 30 gün kala başlar, 31 gün kala başlamaz', () => {
  assert.equal(belgeDurumu({ bitis: an + 30 * GUN }, an).durum, 'yaklasiyor');
  assert.equal(belgeDurumu({ bitis: an + 31 * GUN }, an).durum, 'gecerli');
  const kontrol = (kalan) => {
    const k = kontrolDurumu(Date.parse('2026-01-17T10:00:00+03:00') + kalan * GUN, 12, an);
    assert.equal(k.kalanGun, 30 + kalan);
    return k.durum;
  };
  assert.equal(kontrol(0), 'yaklasiyor');
  assert.equal(kontrol(1), 'zamaninda');
});

test('teslimdeki belge uyarısı tam 7 gün kala çıkar', () => {
  const uyari = (gun) => yaklasanBelge(forklift, [{ tur: 'forklift', bitis: an + gun * GUN }], an)?.kalanGun ?? null;
  assert.equal(uyari(7), 7);
  assert.equal(uyari(8), null);
});

test('uygunsuz kontrollü ekipman boşta görünmez', () => {
  assert.equal(gorunenDurum({ durum: 'uygun', kontrol: { durum: 'uygunsuz' }, kimde: null }), 'kontrol_gecti');
});

test('kontrol kaydı hiç olmayan forklift verilmez', () => {
  const r = kapi({ ekipman: { kod: 'FL-03', tur: 'forklift', durum: 'uygun', son_kontrol: null } });
  assert.equal(r.gecti, false);
  assert.equal(r.kapi, 1);
});

test('araç olmayan ekipmanda da aynı türden ikincisi verilmez', () => {
  const telsiz = turBul('telsiz');
  const r = kapi({ ekipman: { kod: 'TL-02', tur: 'telsiz', durum: 'uygun' }, tur: telsiz, acikZimmetler: [{ ekipman: 'TL-01', kisi: 'K-1', tur: 'telsiz' }] });
  assert.equal(r.kapi, 3);
});

test('geçiş süresinin son gününden sonra eksik sağlık raporu teslimi durdurur', () => {
  const belgeler = [{ tur: 'forklift', bitis: an + 400 * GUN }];
  assert.equal(kapi({ belgeler, gecis: { kod: 'saglik', kalanGun: 1 } }).gecti, true);
  assert.equal(kapi({ belgeler, gecis: { kod: 'saglik', kalanGun: 0 } }).kapi, 2);
});

test('tam 12 saat kayıp şüphesi değildir, bir dakika sonrası öyledir', () => {
  assert.equal(kayipSuphesi({ alis: an - 12 * SAAT, iade: null }, an), false);
  assert.equal(kayipSuphesi({ alis: an - 12 * SAAT - 60_000, iade: null }, an), true);
});

test('vardiya başladığı anda alınan araç yeniden liste istemez, bir dakika önce alınan ister', () => {
  const bas = vardiyaOf(an).bas;
  assert.equal(listeBekliyor({ alis: bas, iade: null }, forklift, bas), false);
  assert.equal(listeBekliyor({ alis: bas - 60_000, iade: null }, forklift, bas), true);
});

test('birinin üzerindeki ekipman iade alınmadan kullanım dışına alınmaz', () => {
  const { servis, bosta } = alan();
  const t = bosta('terminal');
  assert.equal(servis.teslimAl('K-AKOC', { ekipman: t, cevaplar: evet('terminal') }).tamam, true);
  assert.throws(() => servis.durumDegistir(AMIR, t, { durum: 'kullanim_disi', not: 'Ekranı çizik' }), (e) => e.durum === 409);
  assert.ok(servis.ekipman(t, true).kimde, 'zimmet açık kalır');
});

test('aynı kapıya 10 dakika içinde takılmak bir kez yazılır, sonrası yeniden yazılır', () => {
  const { store, servis, bosta, ilerle } = alan();
  const kisi = store.get("SELECT kod FROM kisi k WHERE rol = 'calisan' AND aktif = 1 AND NOT EXISTS (SELECT 1 FROM belge b WHERE b.kisi = k.kod AND b.tur = 'forklift') AND NOT EXISTS (SELECT 1 FROM engel g WHERE g.kisi = k.kod)").kod;
  const f = bosta('forklift');
  const say = () => store.get('SELECT count(*) n FROM engel WHERE kisi = ? AND ekipman = ?', kisi, f).n;
  assert.equal(servis.teslimOn(kisi, f).kapi, 2);
  ilerle(9 * 60_000); servis.teslimOn(kisi, f);
  assert.equal(say(), 1);
  ilerle(2 * 60_000); servis.teslimOn(kisi, f);
  assert.equal(say(), 2);
});

test('tablet: kiosktan alınmaz, amir iade alamaz, kayıp kararı verilmez', () => {
  const { store, servis, tablet } = alan();
  const bos = store.get("SELECT kod FROM ekipman e WHERE tur = 'tablet' AND durum = 'uygun' AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.ekipman = e.kod AND z.iade IS NULL)").kod;
  assert.throws(() => servis.teslimAl('K-AKOC', { ekipman: bos, cevaplar: {} }), (e) => e.kod === 'kalici' && e.durum === 409);
  const z = tablet();
  assert.throws(() => servis.iade(AMIR.kisi, 'amir', { ekipman: z.ekipman, durum: 'saglam' }), (e) => e.kod === 'kalici' && e.durum === 403);
  assert.throws(() => servis.kayipKarar(YONETICI, z.id, { karar: 'kayip', not: 'Dolapta arandı', fotolar: ['bos-dolap'] }), (e) => e.durum === 409);
  assert.equal(tablet().id, z.id, 'zimmet açık kalır');
});

test('10 yılı aşan belge bitişi kabul edilmez (yanlış yazılmış yıl)', () => {
  const { servis } = alan();
  const ekle = (bitis) => servis.belgeEkle(YONETICI, { kisi: 'K-AKOC', tur: 'forklift', bitis });
  assert.throws(() => ekle('2037-12-18'), /10 yıl/);
  assert.equal(ekle('2036-12-01').tamam, true);
});
