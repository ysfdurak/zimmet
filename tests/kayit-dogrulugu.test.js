// Kaydın doğruluğu: ekranlar, CSV, tutanak ve kapılar aynı gerçeği söyler (17 Aralık 2026 çok gözlü taraması, P01-P18).
// Her deneme sabit saatle, gece yarısından sonra (TR 01:30) ve gündüz koşar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';
import { turBul } from '../src/cekirdek/katalog.js';

const ISG = { rol: 'isg', kisi: 'K-ESAHIN' }, AMIR = { rol: 'amir', kisi: 'K-AKOC' }, YON = { rol: 'yonetici', kisi: 'K-NBOZKURT' };
const SAATLER = { 'gece 01:30': Date.UTC(2026, 11, 16, 22, 30), 'gündüz 14:00': Date.UTC(2026, 11, 17, 11), 'gece 23:50': Date.UTC(2026, 11, 17, 20, 50) }; // hepsi 17.12.2026
const gun = (t) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);

/** Aynı denemeyi günün üç saatinde koşar. */
function herSaatte(ad, fn) {
  for (const [etiket, an] of Object.entries(SAATLER)) {
    test(`${ad} (${etiket})`, () => {
      let simdi = an;
      const store = openStore(':memory:');
      alaniDoldur(store, simdi);
      const servis = servisOlustur({ store, simdi: () => simdi, demo: true });
      fn({ store, servis, simdi, ilerle: (ms) => { simdi += ms; } });
      store.close();
    });
  }
}
const bostaForklift = (servis) => servis.envanter(AMIR).ekipmanlar.find((e) => e.tur === 'forklift' && e.durum === 'uygun' && !e.kimde && e.kod !== 'FL-03').kod;
const uygunRapor = { uygun: true, katip: true, imza: 'islak', raporNo: 'PK-1' };
const hepsiEvet = (tur) => Object.fromEntries(turBul(tur).liste.map((m) => [m, true]));

herSaatte('P01 uygunsuz periyodik kontrol onarım notuyla açılmaz; yalnız yeni uygun kontrol açar', ({ servis, simdi }) => {
  const kod = bostaForklift(servis);
  servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi), uygun: false, not: 'Zincir uzaması sınır üstü', raporNo: 'PK-KOTU' });
  const e = servis.ekipman(kod, true);
  assert.notEqual(e.kontrol.durum, 'zamaninda', 'uygunsuz çıkan ekipmanda "Zamanında" yazmaz');
  assert.equal(e.kontrol.durum, 'uygunsuz');
  assert.equal(e.sonRapor.no, 'PK-KOTU', 'olumsuz raporun numarası tutulur');
  assert.throws(() => servis.durumDegistir(AMIR, kod, { durum: 'uygun', not: 'Denendi sorun yok' }), /yeni bir uygun kontrol/);
  assert.equal(servis.teslimKontrolu('K-O02', kod).kapi, 1);
  servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi), not: 'Zincir değişti', ...uygunRapor });
  assert.equal(servis.durumDegistir(ISG, kod, { durum: 'uygun', not: 'Zincir değişti, kontrol uygun' }).kontrol.durum, 'zamaninda', 'aynı gün yeniden kontrol sayılır');
  // Örnek verideki FL-07 de uygunsuz kontrolden kapalı
  assert.equal(servis.ekipman('FL-07', true).kontrol.durum, 'uygunsuz');
  assert.throws(() => servis.durumDegistir(AMIR, 'FL-07', { durum: 'uygun', not: 'Fren balatası değişti' }), /yeni bir uygun kontrol/);
});

herSaatte('P02 eski tarihli kontrol yeniyi ezmez; tarih bugünden ileri olamaz', ({ servis, simdi }) => {
  const kod = bostaForklift(servis);
  servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi - 5 * 864e5), ...uygunRapor });
  const once = servis.ekipman(kod, true);
  const eski = servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi - 362 * 864e5), ...uygunRapor, raporNo: '' });
  assert.deepEqual([eski.sonKontrol, eski.kontrol.durum, eski.sonRapor.no], [once.sonKontrol, 'zamaninda', 'PK-1']);
  const eskiUygunsuz = servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi - 200 * 864e5), uygun: false, not: 'O tarihte fren zayıf' });
  assert.equal(eskiUygunsuz.durum, 'uygun', 'sonradan uygun çıkmış ekipman eski kayıtla kapanmaz');
  assert.equal(servis.ekipmanDetay(AMIR, kod).olaylar.filter((o) => /Daha yeni kontrol/.test(o.not)).length, 2, 'eski kayıt geçmişte durur');
  assert.throws(() => servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi + 864e5), ...uygunRapor }), /bugünden ileri/);
});

herSaatte('P03 kalıcı zimmetin teslim notu iadede silinmez', ({ servis }) => {
  const { id } = servis.kaliciVer(YON, { ekipman: 'TB-03', kisi: 'K-AKOC', not: 'Kılıf ve şarj aletiyle' });
  servis.iade('K-NBOZKURT', 'yonetici', { ekipman: 'TB-03', durum: 'eksik', not: 'Şarj aleti yok', fotolar: ['ekran-catlak'] });
  const t = servis.tutanak(YON, id);
  assert.match(JSON.stringify(t), /Kılıf ve şarj aletiyle/);
  assert.deepEqual([t.teslimNotu, t.iadeNotu], ['Kılıf ve şarj aletiyle', 'Şarj aleti yok']);
});

herSaatte('P08 "bulundu" durum sorulmadan sağlam yazmaz; P17 amire doğru yol söylenir', ({ servis }) => {
  const z = servis.vardiya(AMIR).acik.find((x) => x.ekipman === 'TS-03');
  assert.throws(() => servis.kayipKarar(AMIR, z.id, { karar: 'bulundu' }), /sağlam, hasarlı/);
  assert.throws(() => servis.iade('K-AKOC', 'calisan', { ekipman: 'TS-03', durum: 'saglam' }), /Vardiya ekranından/);
  const r = servis.kayipKarar(AMIR, z.id, { karar: 'bulundu', durum: 'hasarli', not: 'Anteni kırık bulundu', fotolar: ['anten-kirik'] });
  assert.deepEqual([r.durum, r.sahibi, servis.ekipman('TS-03', true).durum], ['hasarli', 'Zeynep Polat', 'kullanim_disi']);
});

herSaatte('P09-P13 kayıp: iade sayılmaz, ayrı sayılır, sayımda görünür ve bulunursa söylenir', ({ servis }) => {
  const once = servis.pano(YON);
  const z = servis.vardiya(AMIR).acik.find((x) => x.ekipman === 'TS-03');
  servis.kayipKarar(AMIR, z.id, { karar: 'kayip', not: 'Rampa ve dolaplar arandı', fotolar: ['bos-dolap'] });
  const p = servis.pano(YON);
  assert.equal(p.gecIade, once.gecIade, 'hiç iade edilmeyen ekipman geç iade değildir');
  assert.deepEqual([p.simdi.kullanimDisi, p.simdi.kayipEkipman], [once.simdi.kullanimDisi, 1]);
  assert.equal(servis.benim('K-O05').son.find((x) => x.ekipman === 'TS-03').durumAd, 'Kayıp', 'ham anahtar değil adı');
  const dolap = servis.sayimListesi(AMIR).bolgeler.find((b) => b.bolge === 'Ekipman dolabı');
  assert.equal(dolap.ekipmanlar.find((e) => e.kod === 'TS-03')?.durum, 'kayip');
  const r = servis.sayimKaydet(AMIR, { bolge: 'Ekipman dolabı', bulunan: ['TS-03', 'T-07'] });
  assert.deepEqual([r.kayipBulunan, r.tamam], [['TS-03'], false]);
  assert.equal(r.beklenen - r.bulunan, r.eksik.length, 'P16: beklenen - bulunan = eksik');
  assert.ok(servis.vardiya(AMIR).kullanimDisi.find((e) => e.kod === 'TS-03').sayimda, 'vardiya ekranına düşer');
});

herSaatte('P11 CSV, envanter ve hasar sicili aynı durum adını yazar; alışta saat var', ({ servis }) => {
  const { basliklar, satirlar } = servis.disaEnvanter(AMIR);
  const durum = basliklar.indexOf('Durum'), alis = basliklar.indexOf('Alış');
  const satir = (kod) => satirlar.find((s) => s[0] === kod);
  assert.equal(satir('TS-03')[durum], 'Kayıp şüphesi');
  assert.equal(satir('YK-02')[durum], 'Periyodik kontrol süresi geçti');
  assert.match(satir('TS-03')[alis], /^2026-12-16 08:06$/);
  for (const e of servis.envanter(AMIR).ekipmanlar) assert.equal(satir(e.kod)[durum], e.gorunenAd, e.kod);
  for (const h of servis.hasarSicili(AMIR).satirlar) assert.equal(h.durumAd, satir(h.kod)[durum], h.kod);
  for (const z of servis.vardiya(AMIR).acik.filter((x) => x.grup === 'onceki')) assert.equal(satir(z.ekipman)[durum], 'Önceki vardiyadan kaldı');
});

herSaatte('P12 gün sayıları takvim gününden; son gün belge geçerli', ({ servis, store, simdi }) => {
  const b = Object.fromEntries(servis.belgeler(YON).kisiler.map((k) => [k.kod, k.belgeler.forklift]));
  assert.deepEqual([gun(b['K-O09'].bitis), b['K-O09'].kalanGun], ['2026-12-05', -12]);
  assert.deepEqual([gun(b['K-O04'].bitis), b['K-O04'].kalanGun], ['2026-12-23', 6]);
  assert.match(servis.teslimKontrolu('K-O09', 'FL-03').neden, /12 gün önce doldu/);
  const r = servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: gun(simdi) });
  assert.deepEqual([r.durum, r.kalanGun], ['yaklasiyor', 0]);
  assert.equal(servis.teslimKontrolu('K-O09', 'FL-03').alabilir, true);
  assert.throws(() => servis.belgeEkle(YON, { kisi: 'K-O09', tur: 'forklift', bitis: '2026-12-16' }), /geçmişte/);
  // Yıllık kontrol ertesi yıl aynı gün dolar; dolduğu gün hâlâ geçerli, ertesi gün değil
  store.run("UPDATE ekipman SET son_kontrol = ? WHERE kod = 'FL-03'", Date.parse('2025-12-17T12:00:00+03:00'));
  assert.deepEqual([servis.ekipman('FL-03', true).kontrol.durum, servis.ekipman('FL-03', true).kontrol.kalanGun], ['yaklasiyor', 0]);
  store.run("UPDATE ekipman SET son_kontrol = ? WHERE kod = 'FL-03'", Date.parse('2025-12-16T12:00:00+03:00'));
  assert.match(servis.teslimKontrolu('K-O04', 'FL-03').neden, /1 gün önce doldu/);
});

herSaatte('P22 engel metninde çift nokta yok', ({ servis }) => {
  assert.doesNotMatch(servis.teslimKontrolu('K-O01', 'T-07').neden, /\.\./);
});

test('eski veritabanı: uygunsuz kontrol ve teslim notu yeni sütunlara taşınır', async () => {
  const { copyFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { DatabaseSync } = await import('node:sqlite');
  const db = join(mkdtempSync(join(tmpdir(), 'zimmet-goc-')), 'a.db');
  copyFileSync(new URL('./veri/surum-0.2.0.db', import.meta.url).pathname, db);
  const eski = new DatabaseSync(db);
  eski.exec("UPDATE zimmet SET iade_notu = 'Kılıfıyla' WHERE ekipman = 'TB-01'");
  eski.close();
  const s = openStore(db);
  assert.ok(s.get("SELECT son_uygunsuz FROM ekipman WHERE kod = 'FL-07'").son_uygunsuz, 'FL-07 uygunsuz kontrolden kapalıydı');
  assert.equal(s.get("SELECT son_uygunsuz FROM ekipman WHERE kod = 'T-07'").son_uygunsuz, null);
  assert.equal(new Date(s.get("SELECT son_uygunsuz x FROM ekipman WHERE kod = 'FL-07'").x).getUTCHours(), 9, 'Türkiye öğlesi');
  assert.deepEqual({ ...s.get("SELECT teslim_notu, iade_notu FROM zimmet WHERE ekipman = 'TB-01'") }, { teslim_notu: 'Kılıfıyla', iade_notu: null });
  s.close();
});

herSaatte('N9 kayıp ekipmana uygunsuz kontrol girilince kayıp kalır; bulununca kullanım dışına geçer', ({ servis, simdi }) => {
  const z = servis.vardiya(AMIR).acik.find((x) => x.ekipman === 'TS-03');
  servis.kayipKarar(AMIR, z.id, { karar: 'kayip', not: 'Rampa ve dolaplar arandı', fotolar: ['bos-dolap'] });
  const kod = bostaForklift(servis);
  const e = hepsiEvet('forklift');
  const alis = servis.teslimAl('K-O04', { ekipman: kod, cevaplar: e });
  assert.equal(alis.tamam, true);
  servis.kayipKarar(AMIR, alis.id, { karar: 'kayip', not: 'Sahada bulunamadı', fotolar: ['bos-dolap'] });
  const r = servis.kontrolKaydet(AMIR, kod, { tarih: gun(simdi), uygun: false, not: 'Zincir uzamış' });
  assert.deepEqual([r.durum, r.kontrol.durum, r.durumNotu], ['kayip', 'uygunsuz', 'Sahada bulunamadı']);
  assert.equal(servis.pano(YON).simdi.kayipEkipman, 2);
  const b = servis.durumDegistir(AMIR, kod, { durum: 'uygun', not: 'Otoparkta bulundu' });
  assert.equal(b.durum, 'kullanim_disi', 'bulunur ama uygun kontrol girilene kadar kapalı');
  assert.equal(servis.teslimKontrolu('K-O01', kod).kapi, 1);
});

// N2: göç, uygunsuz kontrolün girildiği günü değil denetim kaydındaki kontrol tarihini alır
for (const [ad, sonra, beklenen] of [['gerçek tarih', [], '2026-12-05'], ['sonradan eski tarihli uygun girilmiş', ['2026-12-01'], '2026-12-05'], ['sonradan yeni tarihli uygun girilmiş', ['2026-12-10'], null]]) {
  test(`N2 göç: uygunsuz kontrolün tarihi denetim kaydından (${ad})`, async () => {
    const { copyFileSync, mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { DatabaseSync } = await import('node:sqlite');
    const db = join(mkdtempSync(join(tmpdir(), 'zimmet-goc-')), 'a.db');
    copyFileSync(new URL('./veri/surum-0.2.0.db', import.meta.url).pathname, db);
    const eski = new DatabaseSync(db);
    const an = Date.parse('2026-12-12T15:00:00+03:00');
    const kayit = (t, uygun, tarih) => {
      eski.prepare("INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, 'FL-02', ?, ?, 'K-AKOC')").run(t, uygun ? 'kontrol' : 'kullanim_disi', uygun ? `Periyodik kontrol uygun (${tarih})` : 'Periyodik kontrol uygunsuz: Zincir');
      eski.prepare("INSERT INTO denetim (tarih, kim, eylem, nesne, ayrinti) VALUES (?, 'K-AKOC', 'kontrol_girildi', 'FL-02', ?)").run(t, JSON.stringify({ tarih, uygun }));
    };
    kayit(an, false, '2026-12-05');
    sonra.forEach((t, i) => kayit(an + (i + 1) * 60_000, true, t));
    eski.exec("UPDATE ekipman SET durum = 'kullanim_disi', durum_notu = 'Periyodik kontrol uygunsuz: Zincir' WHERE kod = 'FL-02'");
    eski.close();
    const s = openStore(db);
    const x = s.get("SELECT son_uygunsuz x FROM ekipman WHERE kod = 'FL-02'").x;
    assert.equal(x && gun(x), beklenen);
    const servis = servisOlustur({ store: s, simdi: () => an + 3600e3, demo: true });
    if (!sonra.length) assert.equal(servis.kontrolKaydet(AMIR, 'FL-02', { tarih: '2026-12-10', ...uygunRapor }).yalnizGecmis, false, 'onarım sonrası kontrol geçerli');
    s.close();
  });
}
