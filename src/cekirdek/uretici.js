// Hikâyeli sentetik veri: Yıldız Ev & Yaşam deposunun son 60 günündeki teslim ve iadeler. Bir alan açılınca bir kez üretilir.
//
// Tasarlanmış desenler (arayüz ve belgeler bunları açıkça "tasarlandı" diye anlatır):
//   1. El terminali T-07 son üç iadede hasarlı döndü; şu an kullanım dışı (hasar sicilinde öne çıkar).
//   2. Telsiz TS-03 dün sabah alındı, iade edilmedi → kayıp şüphesi.
//   3. Kemal Aksoy'un forklift belgesi 6 gün sonra doluyor; Volkan Şen'inki doldu ve dün forklift almaya çalıştı (engellendi).
//   4. FL-07 kullanım dışı (Kalkan ve Arıza Defteri'ndeki fren hikâyesi).
//   5. Emniyet kemeri YK-02'nin periyodik kontrolü geçti; biri almaya çalıştı (engellendi).
//   6. Önceki vardiyadan bir ekipman henüz iade edilmedi (vardiya sonu listesi).
//   7. Okan Güler 7 aylık ayrılıktan iki gün önce döndü: ayrıyken hiç hareketi yok; dönünce belge istemeyen ekipmanı alır,
//      bilgi yenileme eğitimi verilene kadar forklift alamaz (2. kapı).
// Veri kuralı (tests/uretici.test.js): örnek veri uygulamanın kendi kapılarını çiğneyemez.
// Arka plan: her vardiyada çalışanlar terminal, bazen telsiz ve (belgesi varsa) forklift alır, vardiya sonunda iade eder.
import { EKIPMANLAR, KISILER, VARDIYALAR, turBul } from './katalog.js';
import { uretec } from './rastgele.js';
import { GUN, SAAT, duvarSaati, gunBasi, gunBasiEkle, kontrolDurumu, tarihYaz } from './kurallar.js';

export { gunBasi };

export const URETICI_SURUMU = '6'; // 6: onarılan aracı İSG uzmanı açar; 5: hafta tatili (kimse yedi gün üst üste çalışmaz) · 4: periyodik sağlık raporu (forklift, reach truck) · 3: eğitim şartı açık kişide belgeli ekipman yok, uygunsuz kontrol ayrı, kontroller olaylarda
const DK = 60_000;
const YONETICI = 'K-NBOZKURT';

/** Bir anın vardiyası ve o vardiyanın başlangıcı. */
export function vardiyaOf(t) {
  const bugun = gunBasi(t);
  for (const g of [bugun, gunBasiEkle(t, -1)]) { // gece yarısını aşan vardiya dün başlamış olabilir
    for (const v of VARDIYALAR) {
      const bas = duvarSaati(g, Math.round(v.bas * SAAT)), bit = duvarSaati(g, Math.round(v.bit * SAAT));
      if (t >= bas && t < bit) return { no: v.no, bas, bit };
    }
  }
  throw new Error('Vardiya bulunamadı'); // vardiyalar günü tam kaplar (vardiyaAyarla)
}

/**
 * @param {ReturnType<import('../../server/store.js').openStore>} store
 */
export function alaniDoldur(store, simdi = Date.now(), tohum = 'zimmet-v1') {
  const r = uretec(tohum);
  const rs = uretec(`${tohum}:saglik`);
  const bugun = gunBasi(simdi);
  const ekipman = new Map(EKIPMANLAR.map((e) => [e.kod, { ...e, durum: 'uygun', durum_notu: null, son_kontrol: null }]));
  const zimmetler = [], engeller = [], olaylar = [], belgeler = [], fotolar = [];
  const mesgul = new Map(); // ekipman → serbest kalacağı an

  // --- Periyodik kontroller -------------------------------------------------
  for (const e of ekipman.values()) if (turBul(e.tur).periyotAy) e.son_kontrol = bugun - r.tam(40, 300) * GUN + 10 * SAAT;
  ekipman.get('YK-02').son_kontrol = bugun - 381 * GUN + 10 * SAAT;
  ekipman.get('FL-07').son_uygunsuz = bugun - 14 * GUN + 10 * SAAT;

  // --- Belgeler (bitiş gününün sonuna kadar geçerli, belge formundaki gibi 23:59) ---
  const gunSonu = 23 * SAAT + 59 * DK;
  const okanDonus = bugun - 2 * GUN + 8 * SAAT;
  const operatorler = KISILER.filter((k) => k.rol === 'calisan');
  const belgesiz = new Set(['K-O03', 'K-O08', 'K-O13']); // forklift belgesi olmayanlar
  for (const k of operatorler) {
    if (!belgesiz.has(k.kod)) {
      let bitis = bugun + r.tam(200, 1400) * GUN + gunSonu;
      if (k.kod === 'K-O04') bitis = bugun + 6 * GUN + gunSonu; // Kemal Aksoy: yaklaşıyor
      if (k.kod === 'K-O09') bitis = bugun - 12 * GUN + gunSonu; // Volkan Şen: doldu
      belgeler.push({ kisi: k.kod, tur: 'forklift', baslangic: bitis - 60 * 30.44 * GUN, bitis, no: `FO-${r.tam(10000, 99999)}` });
    }
    // Periyodik sağlık raporu (forklift ve reach truck için ikinci belge): forklift belgesi olan herkesin geçerli raporu var.
    // Ayrı üreteçten: ana üretecin sırası değişmesin, demo hikâyesinin geri kalanı aynı kalsın.
    if (!belgesiz.has(k.kod)) belgeler.push({ kisi: k.kod, tur: 'saglik', baslangic: bugun - rs.tam(20, 300) * GUN, bitis: bugun + rs.tam(45, 340) * GUN + gunSonu, no: null });
    belgeler.push({ kisi: k.kod, tur: 'transpalet', baslangic: bugun - r.tam(30, 600) * GUN, bitis: bugun + r.tam(60, 700) * GUN + gunSonu, no: null });
    if (['K-O01', 'K-O06', 'K-O11'].includes(k.kod)) belgeler.push({ kisi: k.kod, tur: 'yuksekte', baslangic: bugun - 200 * GUN, bitis: bugun + 165 * GUN + gunSonu, no: null });
  }

  // --- Hikâye 4: FL-07 kullanım dışı; T-07 hasar geçmişi --------------------
  const fl07 = bugun - 14 * GUN + 11 * SAAT;
  olaylar.push({ tarih: fl07, ekipman: 'FL-07', tur: 'kullanim_disi', not: 'Periyodik kontrol uygunsuz: fren balatası sınırda, korna yetersiz. Onarım bekleniyor.', kim: 'K-AKOC' });
  const t07Hasar = new Map([[40, 'Ekran köşesinde çatlak, dokunmatik çalışıyor.'], [19, 'Ekran çatlağı büyümüş, alt kısım dokunmaya tepki vermiyor.'], [2, 'Ekran çatlak, dokunmatik tepki vermiyor.']]);
  const ts05Kayip = 30;

  // --- Arka plan: 60 günlük vardiyalar ----------------------------------------
  const sec = (tur, kisi) => {
    const adaylar = [...ekipman.values()].filter((e) => e.tur === tur && e.kod !== 'FL-07' && e.kod !== 'YK-02' && (mesgul.get(e.kod) || 0) <= kisi.alis);
    if (!adaylar.length) return null;
    return adaylar.at(r.tam(0, adaylar.length - 1));
  };
  // Hafta tatili (İş Kanunu md. 46: yedi günde kesintisiz en az 24 saat): depo yedi gün açık, kişiler dönüşümlü dinlenir.
  // Gün bugüne göre sayılır; bugün, dün ve önceki gün demo hikâyesindeki kişiler işte olsun diye tatil o üç güne düşmez.
  const haftaTatili = (kod, d) => d % 7 === 3 + Number(kod.slice(-2)) % 4;
  for (let d = 60; d >= 0; d--) {
    for (const v of VARDIYALAR) {
      const vBas = bugun - d * GUN + v.bas * SAAT, vBit = bugun - d * GUN + v.bit * SAAT;
      if (vBas > simdi) continue;
      const suanki = vBas <= simdi && simdi < vBit;
      for (const k of operatorler.filter((x) => x.vardiya === v.no)) {
        if (k.kod === 'K-O14' && vBas < okanDonus) continue; // Okan 7 aydır ayrı: bu dönemde hareketi olamaz
        if (haftaTatili(k.kod, d)) continue;
        if (r.sayi() < 0.08) continue; // izinli
        const alis = vBas + r.tam(2, 25) * DK;
        if (alis + 4 * DK > simdi) continue;
        const istekler = ['terminal'];
        if (r.sayi() < 0.45) istekler.push('telsiz');
        if (!belgesiz.has(k.kod) && r.sayi() < 0.5) istekler.push(r.sayi() < 0.75 ? 'forklift' : 'reach');
        else if (r.sayi() < 0.2) istekler.push('transpalet');
        if (['K-O01', 'K-O06', 'K-O11'].includes(k.kod) && r.sayi() < 0.25) istekler.push('kemer'); // yüksekte çalışma belgeliler, raf üstü işler
        for (const tur of istekler) {
          if ((tur === 'forklift' || tur === 'reach') && k.kod === 'K-O09' && d < 12) continue; // belgesi doldu
          if (turBul(tur).belge && k.kod === 'K-O14') continue; // işe dönüş eğitimi bekleniyor (2. kapı)
          if (turBul(tur).arac && k.kod === 'K-O04' && suanki) continue; // demo turu: Kemal şu an araçsız
          const e = sec(tur, { alis });
          if (!e) continue;
          const iade = suanki ? null : Math.min(vBit - r.tam(3, 20) * DK, simdi - DK);
          const z = { ekipman: e.kod, kisi: k.kod, alis: alis + r.tam(0, 4) * DK, iade, durum: iade ? 'saglam' : null, not: null, iadeEden: iade ? k.kod : null };
          if (e.kod === 'T-07' && iade) {
            const hasar = t07Hasar.get(d);
            if (hasar && v.no === 1) { z.durum = 'hasarli'; z.not = hasar; t07Hasar.delete(d); }
          }
          zimmetler.push(z);
          mesgul.set(e.kod, iade ?? Number.MAX_SAFE_INTEGER);
        }
      }
    }
  }
  // T-07'nin hasarlı iadeleri (vardiya 1'de alınmadıysa ayrıca eklenir) ve onarımlar
  for (const [d, not] of t07Hasar) {
    const alis = bugun - d * GUN + 8 * SAAT + 12 * DK;
    zimmetler.push({ ekipman: 'T-07', kisi: r.sec(operatorler.filter((k) => k.vardiya === 1)).kod, alis, iade: alis + 7.5 * SAAT, durum: 'hasarli', not, iadeEden: null });
  }
  for (const z of zimmetler.filter((x) => x.ekipman === 'T-07' && x.durum === 'hasarli')) {
    z.iadeEden ||= z.kisi;
    olaylar.push({ tarih: z.iade, ekipman: 'T-07', tur: 'hasar', not: z.not, kim: z.kisi, zimmetRef: z });
    olaylar.push({ tarih: z.iade + 1, ekipman: 'T-07', tur: 'kullanim_disi', not: 'Hasarlı iade: otomatik kullanım dışı.', kim: 'sistem' });
    if (z.iade < bugun - 3 * GUN) olaylar.push({ tarih: z.iade + 2 * GUN, ekipman: 'T-07', tur: 'geri_acildi', not: 'Ekran koruyucu değişti, servis kontrol etti.', kim: 'K-AKOC' });
    fotolar.push({ sahip: z, sahne: 'ekran-catlak', tarih: z.iade });
  }
  // Arka plan hasarları: arada bir hasarlı ya da eksik dönen, ertesi gün onarılan ekipman (sicil tek kalemli olmasın).
  for (const [kod, d, durum, not, sahne] of [['T-02', 48, 'hasarli', 'Kılıf yırtık, ekran sağlam.', null], ['TS-01', 33, 'hasarli', 'Anten kırık, ses cızırtılı.', 'anten-kirik'],
    ['TP-02', 27, 'eksik', 'Kol üstündeki koruma kapağı yok.', null], ['RT-03', 15, 'hasarli', 'Sol ayna çatlak.', null]]) {
    const z = zimmetler.find((x) => x.ekipman === kod && x.iade && x.alis >= bugun - (d + 8) * GUN && x.alis < bugun - (d - 1) * GUN);
    if (!z) continue;
    z.durum = durum; z.not = not;
    const onarim = z.iade + 20 * SAAT;
    for (let i = zimmetler.length - 1; i >= 0; i--) { const x = zimmetler[i]; if (x.ekipman === kod && x.alis > z.alis && x.alis < onarim + 10 * DK) zimmetler.splice(i, 1); }
    olaylar.push({ tarih: z.iade, ekipman: kod, tur: durum === 'eksik' ? 'eksik' : 'hasar', not, kim: z.kisi, zimmetRef: z });
    olaylar.push({ tarih: z.iade + 1, ekipman: kod, tur: 'kullanim_disi', not: `${durum === 'eksik' ? 'Eksik parça' : 'Hasarlı'} iade: otomatik kullanım dışı.`, kim: 'sistem' });
    olaylar.push({ tarih: onarim, ekipman: kod, tur: 'geri_acildi', not: 'Parça değişti, denendi.', kim: turBul(ekipman.get(kod).tur).arac ? 'K-ESAHIN' : ['K-AKOC', 'K-TOZTURK', 'K-SARSLAN'][d % 3] });
    if (sahne) fotolar.push({ sahip: z, sahne, tarih: z.iade });
  }

  // T-07 iki onarım arasında kullanılmaya devam etti; son hasardan sonra açık zimmeti olmamalı
  const t07Son = Math.max(...zimmetler.filter((x) => x.ekipman === 'T-07' && x.durum === 'hasarli').map((x) => x.iade));
  for (let i = zimmetler.length - 1; i >= 0; i--) if (zimmetler[i].ekipman === 'T-07' && zimmetler[i].alis > t07Son) zimmetler.splice(i, 1);
  ekipman.get('T-07').durum = 'kullanim_disi';
  ekipman.get('T-07').durum_notu = 'Ekran çatlak, dokunmatik tepki vermiyor.';
  ekipman.get('FL-07').durum = 'kullanim_disi';
  ekipman.get('FL-07').durum_notu = 'Fren ve korna onarımı bekleniyor.';

  // TS-05: 30 gün önce kayıp, iki gün sonra bulundu
  const ts05 = zimmetler.find((z) => z.ekipman === 'TS-05' && z.alis > bugun - ts05Kayip * GUN && z.iade);
  if (ts05) {
    olaylar.push({ tarih: ts05.alis + 13 * SAAT, ekipman: 'TS-05', tur: 'kayip', not: 'Vardiya sonunda iade edilmedi, sahada bulunamadı.', kim: 'K-TOZTURK' });
    olaylar.push({ tarih: ts05.alis + 50 * SAAT, ekipman: 'TS-05', tur: 'bulundu', not: 'Mal kabul rampası altında bulundu, sağlam.', kim: 'K-TOZTURK' });
    ts05.iade = ts05.alis + 50 * SAAT; ts05.iadeEden = 'K-TOZTURK'; ts05.not = 'Amir tarafından iade alındı (bulundu).';
    for (let i = zimmetler.length - 1; i >= 0; i--) { const z = zimmetler[i]; if (z !== ts05 && z.ekipman === 'TS-05' && z.alis >= ts05.alis && z.alis < ts05.iade + 10 * DK) zimmetler.splice(i, 1); }
  }

  // --- Hikâye 2 ve 6: iade edilmeyenler ---------------------------------------
  const suan = vardiyaOf(simdi);
  // Dünün 1. vardiyasında alınan TS-03 iade edilmedi.
  for (let i = zimmetler.length - 1; i >= 0; i--) if (zimmetler[i].ekipman === 'TS-03' && zimmetler[i].alis > bugun - GUN) zimmetler.splice(i, 1);
  const ts03 = { ekipman: 'TS-03', kisi: 'K-O05', alis: bugun - GUN + 8 * SAAT + 6 * DK, iade: null, durum: null, not: null };
  // Zeynep o günden beri başka telsiz almamış olmalı (üzerinde açık telsiz var; 3. kapı izin vermezdi).
  for (let i = zimmetler.length - 1; i >= 0; i--) { const z = zimmetler[i]; if (z.kisi === 'K-O05' && ekipman.get(z.ekipman).tur === 'telsiz' && z.alis >= ts03.alis - 9 * SAAT) zimmetler.splice(i, 1); }
  zimmetler.push(ts03);
  // Önceki vardiyada alınan bir ekipman iade edilmedi (vardiya sonu listesi; saat ilerledikçe kayıp şüphesine döner).
  const onceki = vardiyaOf(suan.bas - 1);
  const oncekiZ = zimmetler.filter((z) => z.alis >= onceki.bas && z.alis < onceki.bit && z.iade && ['terminal', 'reach', 'telsiz'].includes(ekipman.get(z.ekipman).tur));
  for (const z of oncekiZ.slice(0, 1)) {
    // Bu ekipmanı sonradan alan olmasın
    const sonra = zimmetler.filter((x) => x.ekipman === z.ekipman && x.alis > z.alis);
    for (const x of sonra) zimmetler.splice(zimmetler.indexOf(x), 1);
    z.iade = null; z.durum = null; z.iadeEden = null;
  }

  // --- Hikâye 3 ve 5: engellenen denemeler -----------------------------------------
  engeller.push({ tarih: bugun - GUN + 16 * SAAT + 9 * DK, ekipman: 'FL-03', kisi: 'K-O09', kapi: 2, neden: 'Forklift operatör belgesi süren 11 gün önce doldu.' });
  const ykEngel = bugun - 3 * GUN + 8 * SAAT + 20 * DK;
  engeller.push({ tarih: ykEngel, ekipman: 'YK-02', kisi: 'K-O01', kapi: 1, neden: `YK-02: periyodik kontrolün süresi ${-kontrolDurumu(ekipman.get('YK-02').son_kontrol, 12, ykEngel).kalanGun} gün önce doldu.` });
  engeller.push({ tarih: bugun - 5 * GUN + 0 * SAAT + 15 * DK, ekipman: 'FL-02', kisi: 'K-O13', kapi: 2, neden: 'Forklift için Forklift operatör belgesi gerekli; kayıtlı belgen yok.' });
  engeller.push({ tarih: bugun - 9 * GUN + 16 * SAAT + 12 * DK, ekipman: 'T-04', kisi: 'K-O07', kapi: 3, neden: 'Üzerinde T-02 var; önce onu iade et.' });
  const fl05 = bugun - 22 * GUN + 8 * SAAT + 14 * DK;
  engeller.push({ tarih: fl05, ekipman: 'FL-05', kisi: 'K-O02', kapi: 4, neden: 'Kontrolde hayır denen madde: "Korna ve geri vites ikazı çalışıyor". Ekipman kullanım dışına alındı, amire bildirildi.' });
  olaylar.push({ tarih: fl05 + DK, ekipman: 'FL-05', tur: 'kullanim_disi', not: 'Vardiya başı kontrolde "Korna ve geri vites ikazı çalışıyor" maddesi hayır.', kim: 'sistem' });
  olaylar.push({ tarih: fl05 + 5 * SAAT, ekipman: 'FL-05', tur: 'geri_acildi', not: 'Korna sigortası değişti, denendi.', kim: 'K-ESAHIN' });
  // FL-05 kullanım dışıyken alınmış olmasın
  for (let i = zimmetler.length - 1; i >= 0; i--) { const z = zimmetler[i]; if (z.ekipman === 'FL-05' && z.alis >= fl05 && z.alis < fl05 + 5 * SAAT) zimmetler.splice(i, 1); }

  // --- Kalıcı zimmet (tablet) -----------------------------------------------------
  const kalicilar = [{ ekipman: 'TB-01', kisi: 'K-AKOC', alis: bugun - 120 * GUN + 10 * SAAT }, { ekipman: 'TB-02', kisi: 'K-TOZTURK', alis: bugun - 85 * GUN + 10 * SAAT }];

  // Periyodik kontroller ekipmanın olaylarında da görünür
  const raporNo = (e) => `PK-${new Date(e.son_kontrol).getUTCFullYear()}-${e.kod}`;
  for (const e of ekipman.values()) if (e.son_kontrol) olaylar.push({ tarih: e.son_kontrol, ekipman: e.kod, tur: 'kontrol', not: `Periyodik kontrol uygun (${tarihYaz(e.son_kontrol)}, rapor ${raporNo(e)}, ${e.kod.startsWith('YK') ? 'ıslak imza' : 'güvenli e-imza'}).`, kim: 'K-AKOC' });

  // --- Yaz -------------------------------------------------------------------------
  zimmetler.sort((a, b) => a.alis - b.alis);
  store.islem(() => {
    for (const e of ekipman.values()) {
      // Periyodik kontrollü ekipmanın son raporu (rastgele sayı tüketmez: eski verinin geri kalanı aynı kalır)
      const rapor = e.son_kontrol ? JSON.stringify({ katip: true, imza: e.kod.startsWith('YK') ? 'islak' : 'e_imza', no: raporNo(e) }) : null;
      store.run('INSERT INTO ekipman (kod, tur, ad, bolge, durum, durum_notu, son_kontrol, son_rapor, son_uygunsuz) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', e.kod, e.tur, e.ad, e.bolge, e.durum, e.durum_notu, e.son_kontrol, rapor, e.son_uygunsuz ?? null);
    }
    for (const k of KISILER) store.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya) VALUES (?, ?, ?, ?, ?)', k.kod, k.sicil, k.ad, k.rol, k.vardiya);
    for (const b of belgeler) store.run('INSERT INTO belge (kisi, tur, baslangic, bitis, belge_no, ekleyen, tarih) VALUES (?, ?, ?, ?, ?, ?, ?)', b.kisi, b.tur, Math.round(b.baslangic), Math.round(b.bitis), b.no, YONETICI, Math.round(b.baslangic));
    let n = 0;
    for (const z of zimmetler) {
      z.id = `Z-${String(++n).padStart(5, '0')}`;
      store.run('INSERT INTO zimmet (id, ekipman, kisi, alis, iade, iade_durumu, iade_notu, iade_eden, kalici) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
        z.id, z.ekipman, z.kisi, z.alis, z.iade, z.iade ? z.durum : null, z.not, z.iade ? (z.iadeEden || z.kisi) : null);
      // Kontrol listesi cevapları yalnız son 7 günün teslimlerine yazılır: hiçbir ekranda okunmuyor (denetim kaydı) ama
      // 60 günün tamamı alan dosyasının %43'üydü. 1000 ziyaretçi alanı (her biri ~0,5 MB) 384 MB kapta sayfa önbelleğine
      // sığmayınca okumalar diske düşüyor, disk yoğunken istekler 6-30 sn bekliyordu (yük testi, Aralık 2026).
      if (z.alis >= bugun - 7 * GUN) for (const m of turBul(ekipman.get(z.ekipman).tur).liste) store.run('INSERT INTO kontrol_cevabi (zimmet, madde, cevap) VALUES (?, ?, 1)', z.id, m);
    }
    kalicilar.forEach((k, i) => {
      const id = `Z-${String(++n).padStart(5, '0')}`;
      store.run('INSERT INTO zimmet (id, ekipman, kisi, alis, kalici, tutanak, veren) VALUES (?, ?, ?, ?, 1, ?, ?)', id, k.ekipman, k.kisi, k.alis, `ZT-${new Date(k.alis).getUTCFullYear()}-${String(i + 1).padStart(3, '0')}`, YONETICI);
    });
    store.meta('tutanak_sayac', kalicilar.length);
    for (const e of engeller.sort((a, b) => a.tarih - b.tarih)) store.run('INSERT INTO engel (tarih, ekipman, kisi, kapi, neden) VALUES (?, ?, ?, ?, ?)', e.tarih, e.ekipman, e.kisi, e.kapi, e.neden);
    for (const o of olaylar.sort((a, b) => a.tarih - b.tarih)) store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, ?, ?, ?, ?)', o.tarih, o.ekipman, o.tur, o.not, o.kim, o.zimmetRef?.id ?? null);
    fotolar.forEach((f, i) => store.run('INSERT INTO fotograf (id, sahip_tur, sahip_id, sahne, dosya, tarih, yukleyen) VALUES (?, ?, ?, ?, NULL, ?, ?)', `F-${String(i + 1).padStart(5, '0')}`, 'zimmet', f.sahip.id, f.sahne, f.tarih, f.sahip.kisi));
    // Demo: Okan Güler 7 aylık ayrılıktan dönüyor; forklift belgesi geçerli ama bilgi yenileme eğitimi verilene kadar forklift alamaz (2. kapı)
    store.run('INSERT INTO egitim_sarti (kisi, sebep, baslangic, ekleyen, tarih) VALUES (?, ?, ?, ?, ?)', 'K-O14', 'uzun_ayrilik', okanDonus, YONETICI, bugun - 2 * GUN + 9 * SAAT);
    store.meta('uretici', URETICI_SURUMU);
    store.meta('uretim_zamani', simdi);
    store.denetim('sistem', 'sentetik_veri', null, { zimmet: zimmetler.length, engel: engeller.length }, simdi);
  });
  return { zimmet: zimmetler.length + kalicilar.length, engel: engeller.length, olay: olaylar.length, belge: belgeler.length };
}
