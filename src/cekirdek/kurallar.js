// Zimmet'in kuralları: saf işlevler (veritabanı ve HTTP bilmez). Web, MCP ve sentetik üretici aynı kuralları kullanır.
//
//   teslimKapilari     teslimden önce dört kapı: ekipman uygun mu, belge geçerli mi, aynı türden açık zimmet ya da ikinci araç var mı, kontrol listesi
//   iadeSonucu         iade durumuna göre ekipmanın yeni hali
//   belgeDurumu        yetki belgesi geçerli mi, yaklaşıyor mu, doldu mu
//   kontrolDurumu      periyodik kontrol (raf ve kemer gibi) zamanında mı
//   kayipSuphesi       açık vardiyalık zimmet eşik saati aştı mı
//   kontrolRaporu      periyodik kontrol raporu: İSG-KATİP sözleşmeli mi, imza türü, rapor no
import '../../server/i18n.js';
import { ayEkle as gunAyEkle, gunGecerli, gunYaz } from './ortak-zaman.js';
import { kurulumAni, kurulumGunu, kurulumYerel, saatFarki } from './saat-dilimi.js';
import { AYARLAR, EGITIM_SEBEPLERI, IMZA_TURLERI, belgeTuruBul, turBelgeleri, turBul } from './katalog.js';

export const GUN = 86_400_000;
export const SAAT = 3_600_000;

export class KuralHatasi extends Error {
  constructor(mesaj, { durum = 400, kod = 'kural' } = {}) {
    super(mesaj);
    this.durum = durum;
    this.kod = kod;
  }
}

/** Günün 00:00'ı (kurulumun saatiyle; ZIMMET_SAAT_DILIMI, boşsa Türkiye). */
export function gunBasi(t) {
  const f = saatFarki(t), bas = Math.floor((t + f) / GUN) * GUN - f;
  return saatFarki(bas) === f ? bas : kurulumAni(kurulumGunu(t));   // o gün saat değiştiyse takvimden
}
/** Gün başından ms kadar sonraki DUVAR saati: saatin değiştiği gün "08:00" yine 08:00'dir (o gün 23 ya da 25 saattir). */
export const duvarSaati = (bas, ms) => { const x = bas + ms; return x + saatFarki(bas) - saatFarki(x); };
/** t'nin gününden n gün sonrasının başı. */
export const gunBasiEkle = (t, n) => gunBasi(gunBasi(t) + n * GUN + GUN / 2);
/**
 * a ile b arasındaki TAKVİM günü farkı (kurulumun saatiyle). Geçen saatten hesaplanmaz: gece 01:30'da 23 Aralık'a "5 gün",
 * 12 gün önce biten belgeye "13 gün önce" yazıyordu (17 Aralık 2026 taraması).
 */
const gunNo = (t) => Math.floor((t + saatFarki(t)) / GUN);
export const gunFark = (a, b) => gunNo(a) - gunNo(b);
/** Takvimde n ay sonrası, aynı günün aynı saati (31 Ocak + 1 ay = 28/29 Şubat). */
export const ayEkle = (t, n) => kurulumAni(gunAyEkle(kurulumGunu(t), n) + kurulumYerel(t).slice(10)) + (t % 60_000);
/**
 * Sözlükte gerçekten tanımlı anahtar mı? `SOZLUK[girdi]` doğrudan bakılınca "__proto__", "constructor", "toString" gibi
 * girdiler de "var" sayılıyordu: "__proto__" iade durumu kayda girdi, imza türü 500 verdi (ön test 18 Aralık 2026).
 */
export const anahtarVar = (sozluk, k) => typeof k === 'string' && Object.hasOwn(sozluk, k);
/**
 * "YYYY-AA-GG" → o günün verilen saati (kurulumun saatiyle). Takvimde olmayan gün NaN döner: Date.parse 30 Şubat'ı sessizce 2 Mart'a
 * çeviriyordu, belge bitişi kullanıcının yazmadığı bir güne kaydoluyordu (ön test 18 Aralık 2026).
 */
export function gunOku(v, saat = '12:00:00') {
  return gunGecerli(v) ? kurulumAni(`${v}T${saat}`) : NaN;
}
/** 17.12.2026 (kayda ve iletiye giren tarih; kurulumun günü). */
const GUN_EN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** Kişinin okuduğu gün: Türkçede 29.11.2026, İngilizce istekte 29 Nov 2026. */
export const tarihYaz = (t) => {
  const g = kurulumGunu(t);
  return globalThis.I18N_DIL?.() === 'en' ? `${GUN_EN.format(new Date(`${g}T12:00:00Z`))} ${g.slice(0, 4)}` : gunYaz(g);
};

/** Belgenin durumu: yok, doldu, yaklasiyor, gecerli. Bitiş günü belge hâlâ geçerlidir. */
export function belgeDurumu(belge, simdi, ayar = AYARLAR) {
  if (!belge) return { durum: 'yok', kalanGun: null };
  const kalanGun = gunFark(belge.bitis, simdi);
  if (kalanGun < 0) return { durum: 'doldu', kalanGun };
  if (kalanGun <= ayar.belgeUyariGun) return { durum: 'yaklasiyor', kalanGun };
  return { durum: 'gecerli', kalanGun };
}

/**
 * Periyodik kontrol durumu (yalnız periyodu olan türler). sonKontrol: son UYGUN kontrol; sonUygunsuz: ondan sonra gelen
 * uygunsuz kontrol. Uygunsuz kontrolü yalnız yeni bir uygun kontrol kapatır; onarım notuyla geri açmak yetmez.
 */
export function kontrolDurumu(sonKontrol, periyotAy, simdi, ayar = AYARLAR, sonUygunsuz = null) {
  if (!periyotAy) return { durum: 'gerekmez', kalanGun: null, sonraki: null };
  if (sonUygunsuz) return { durum: 'uygunsuz', kalanGun: null, sonraki: null, tarih: sonUygunsuz };
  if (!sonKontrol) return { durum: 'yok', kalanGun: null, sonraki: null };
  const sonraki = ayEkle(sonKontrol, periyotAy);
  const kalanGun = gunFark(sonraki, simdi);
  return { durum: kalanGun < 0 ? 'gecti' : kalanGun <= ayar.kontrolUyariGun ? 'yaklasiyor' : 'zamaninda', kalanGun, sonraki };
}

/**
 * Ekranda, dışa aktarmada ve MCP'de görünen tek durum sözlüğü. Önce her ekran kendi adını veriyordu: CSV'de "Uygun" yazan
 * telsiz ekranda "Kayıp şüphesi" idi. Sıra önemlidir: alınamayan ekipman, kimde olduğundan önce gelir.
 * @param {{ durum: string, kontrol?: {durum:string}, kimde?: {kalici?:boolean, kayip?:boolean, listeBekliyor?:boolean, onceki?:boolean}|null }} e
 */
export const GORUNEN_DURUMLAR = {
  kullanim_disi: __n('Kullanım dışı'), kayip: __n('Kayıp'), kontrol_gecti: __n('Periyodik kontrol süresi geçti'), kayip_suphesi: __n('Kayıp şüphesi'),
  kontrol_bekliyor: __n('Vardiya başı kontrol bekliyor'), onceki: __n('Önceki vardiyadan kaldı'), kalici: __n('Kalıcı zimmetli'), zimmetli: __n('Zimmetli'), bosta: __n('Boşta'),
};
export function gorunenDurum({ durum, kontrol, kimde }) {
  if (durum !== 'uygun') return durum;
  if (['gecti', 'yok', 'uygunsuz'].includes(kontrol?.durum)) return 'kontrol_gecti';
  if (!kimde) return 'bosta';
  return kimde.kalici ? 'kalici' : kimde.kayip ? 'kayip_suphesi' : kimde.listeBekliyor ? 'kontrol_bekliyor' : kimde.onceki ? 'onceki' : 'zimmetli';
}

/**
 * Teslimden önceki dört kapı, sırayla. İlk geçmeyen kapıda durur.
 * @param {object} o
 * @param {{kod:string, ad:string, durum:string, durum_notu?:string, son_kontrol?:number, son_uygunsuz?:number|null}} o.ekipman
 * @param {{ad:string, belge:string|null, enCok:number, periyotAy:number|null, liste:string[], kalici:boolean}} o.tur
 * @param {{kod:string, ad:string}} o.kisi
 * @param {{tur:string, bitis:number}[]} o.belgeler       kişinin belgeleri
 * @param {{ekipman:string, kisi:string, tur:string}[]} o.acikZimmetler  bütün açık zimmetler
 * @param {Record<string, boolean>|null} o.cevaplar  kontrol listesi cevapları (null: henüz sorulmadı, ilk üç kapıya bakılır)
 * @param {{sebep:string, baslangic:number}[]} [o.egitimSartlari]  kişinin açık işe dönüş eğitimi şartları
 * @param {{kod:string, kalanGun:number}|null} [o.gecis]  geçiş süresi içindeki belge türü (sağlık raporu; saglikGecisi)
 * @returns {{ gecti: boolean, kapi: number|null, neden: string|null, hayirlar?: string[], gecisEksik?: object|null }}
 */
export function teslimKapilari({ ekipman, tur, kisi, belgeler, acikZimmetler, cevaplar = null, simdi, egitimSartlari = [], gecis = null }) {
  // 1. Ekipman uygun mu?
  if (ekipman.durum === 'kullanim_disi') return { gecti: false, kapi: 1, neden: __('{0} kullanım dışı{1}.', [ekipman.kod, ekipman.durum_notu ? `: ${String(ekipman.durum_notu).trim().replace(/[.\s]+$/, '')}` : '']) };
  if (ekipman.durum === 'kayip') return { gecti: false, kapi: 1, neden: __('{0} kayıp olarak işaretli.', [ekipman.kod]) };
  const kimde = acikZimmetler.find((z) => z.ekipman === ekipman.kod);
  if (kimde) return { gecti: false, kapi: 1, neden: kimde.kisi === kisi.kod ? __('{0} zaten sende.', [ekipman.kod]) : __('{0} şu an başkasında; önce iade edilmeli.', [ekipman.kod]) };
  const kd = kontrolDurumu(ekipman.son_kontrol, tur.periyotAy, simdi, AYARLAR, ekipman.son_uygunsuz);
  if (kd.durum === 'uygunsuz') return { gecti: false, kapi: 1, neden: __('{0}: son periyodik kontrol uygunsuz ({1}); yeni bir uygun kontrol girilmeden verilmez.', [ekipman.kod, tarihYaz(kd.tarih)]) };
  if (kd.durum === 'gecti' || kd.durum === 'yok') return { gecti: false, kapi: 1, neden: __('{0}: periyodik kontrolün süresi {1}.', [ekipman.kod, kd.durum === 'yok' ? __('bilinmiyor (kayıt yok)') : __('{0} gün önce doldu', [-kd.kalanGun])]) };
  // 2. Kişinin belgesi var mı?
  // Türün istediği her belge (forklift ve reach truck: operatör belgesi + periyodik sağlık raporu) aynı mantıkla bakılır.
  // Geçiş süresi (SAGLIK_GECIS_GUN, 18 Aralık 2026 kararı): o belge eksik ya da süresi dolmuşsa teslim durmaz, sonuçta uyarı çıkar.
  const istenen = turBelgeleri(tur);
  let gecisEksik = null;
  for (const kod of istenen) {
    const en = belgeler.filter((b) => b.tur === kod).sort((a, b) => b.bitis - a.bitis)[0];
    const bd = belgeDurumu(en, simdi);
    const ad = belgeTuruBul(kod)?.ad || kod;
    if ((bd.durum === 'yok' || bd.durum === 'doldu') && gecis && gecis.kod === kod && gecis.kalanGun > 0) {
      gecisEksik = { tur: kod, ad, durum: bd.durum, kalanGun: gecis.kalanGun };
      continue;
    }
    if (bd.durum === 'yok') return { gecti: false, kapi: 2, neden: __('{0} için {1} gerekli; kayıtlı belgen yok.', [tur.ad, ad]) };
    if (bd.durum === 'doldu') return { gecti: false, kapi: 2, neden: __('{0} süren {1} gün önce doldu.', [ad, -bd.kalanGun]) };
  }
  if (istenen.length) {
    // Belge geçerli olsa da işe dönüş eğitimi bekleniyorsa ekipman verilmez
    const sart = egitimSartlari[0];
    if (sart) {
      const s = EGITIM_SEBEPLERI[sart.sebep] || { ad: sart.sebep, egitim: __('eğitim') };
      return { gecti: false, kapi: 2, neden: __('{0} nedeniyle {1} bekleniyor; eğitim kaydı girilmeden {2} verilmez.', [s.ad, s.egitim, tur.ad]) };
    }
  }
  // 3. Aynı türden açık zimmet ya da kullandığı başka bir araç var mı?
  const uzerinde = acikZimmetler.filter((z) => z.kisi === kisi.kod);
  const ayniTur = uzerinde.filter((z) => z.tur === ekipman.tur);
  if (ayniTur.length >= tur.enCok) return { gecti: false, kapi: 3, neden: __('Üzerinde {0} var; önce onu iade et.', [ayniTur.map((z) => z.ekipman).join(', ')]) };
  const arac = tur.arac && uzerinde.find((z) => turBul(z.tur)?.arac);
  if (arac) return { gecti: false, kapi: 3, neden: __('Üzerinde {0} var. Aynı anda tek araç kullanılır; önce onu iade et.', [arac.ekipman]) };
  // 4. Kontrol listesi (hepsi "evet")
  if (cevaplar === null) return { gecti: true, kapi: null, neden: null, listeBekliyor: tur.liste.length > 0, gecisEksik };
  const hayirlar = tur.liste.filter((m) => cevaplar[m] !== true);
  const eksik = tur.liste.filter((m) => !(m in cevaplar));
  if (eksik.length) return { gecti: false, kapi: 4, neden: __('Kontrol listesindeki her maddeyi cevapla.'), hayirlar: [], eksik: true };
  if (hayirlar.length) return { gecti: false, kapi: 4, neden: __('Kontrolde hayır denen madde: {0}. Ekipman kullanım dışına alındı, amire bildirildi.', [hayirlar.map((m) => `"${m}"`).join(', ')]), hayirlar };
  return { gecti: true, kapi: null, neden: null, gecisEksik };
}

/**
 * Belge geçiş süresi (18 Aralık 2026 kararı: sağlık raporu kuralı kurumda devreye girince raporlar girilene kadar bütün
 * forkliftler durmasın). baslangic: kuralın kurumda ilk devreye girdiği an (meta tablosunda), gun: SAGLIK_GECIS_GUN.
 * kalanGun: bitişe kalan takvim günü; 0 ya da altı: süre bitti, belge kapısı yeniden durdurur. gun 0: hemen zorunlu.
 */
export function gecisDurumu(baslangic, gun, simdi) {
  if (!gun || !Number.isFinite(baslangic)) return { gun: gun || 0, baslangic: Number.isFinite(baslangic) ? baslangic : null, bitis: null, kalanGun: 0, aktif: false };
  const bitis = gunBasi(baslangic) + gun * GUN;
  const kalanGun = gunFark(bitis, simdi);
  return { gun, baslangic, bitis, kalanGun: Math.max(0, kalanGun), aktif: kalanGun > 0 };
}

/** Geçiş süresindeki eksik belge için teslim sonucunda ve kontrolde görünen cümle. */
export function gecisUyarisi(g) {
  return g.durum === 'doldu'
    ? __('{0} süresi dolmuş (geçiş: {1} gün kaldı); süre bitince teslim durur, amirine söyle.', [g.ad, g.kalanGun])
    : __('{0} eksik (geçiş: {1} gün kaldı); süre bitince teslim durur, amirine söyle.', [g.ad, g.kalanGun]);
}

/**
 * Teslim sonucundaki tek satırlık uyarı: türün istediği belgelerden bitişine `gun` gün ya da daha az kalan (en yakını).
 * Teslimi durdurmaz; operatör amirine söylesin diye (18 Aralık 2026 kararı).
 */
export function yaklasanBelge(tur, belgeler, simdi, gun = AYARLAR.teslimBelgeUyariGun) {
  let en = null;
  for (const kod of turBelgeleri(tur)) {
    const son = belgeler.filter((b) => b.tur === kod).sort((a, b) => b.bitis - a.bitis)[0];
    const bd = belgeDurumu(son, simdi);
    if (bd.durum !== 'yok' && bd.kalanGun >= 0 && bd.kalanGun <= gun && (!en || bd.kalanGun < en.kalanGun)) en = { tur: kod, ad: belgeTuruBul(kod)?.ad || kod, kalanGun: bd.kalanGun, bitis: son.bitis };
  }
  return en;
}

/** Metnin görünen hâli: yapıştırılan sıfır genişlikli boşluk (U+200B) ve benzeri görünmez karakter zorunlu gerekçeyi doldurmaz. */
export const gorunen = (v) => String(v ?? '').replace(/\p{DI}/gu, '').normalize('NFC').trim();   // NFC: Mac'teki ayrışık "ö" iki karakter sayılmaz

export const IADE_DURUMLARI = { saglam: __n('Sağlam'), hasarli: __n('Hasarlı'), eksik: __n('Eksik parça') };
/** İade durumu → ekipmanın yeni hali. Hasarlı ve eksik parça ekipmanı kullanım dışı yapar; geri açmak amirin. */
export function iadeSonucu(durum, not) {
  if (!anahtarVar(IADE_DURUMLARI, durum)) throw new KuralHatasi(__('İade durumu sağlam, hasarlı ya da eksik parça olmalı.'));
  if (durum !== 'saglam' && gorunen(not).length < 5) throw new KuralHatasi(__('Hasar ya da eksik parçayı kısaca yaz (amir neyi onaracağını bilmeli).'));
  return durum === 'saglam' ? { ekipmanDurumu: 'uygun', olay: null } : { ekipmanDurumu: 'kullanim_disi', olay: durum === 'hasarli' ? 'hasar' : 'eksik' };
}

/**
 * Vardiya sınırını aşan araç zimmeti (18 Aralık 2026 kararı): forklift, reach truck ya da akülü transpaleti bırakmadan yeni
 * vardiyaya geçen operatör, vardiya başı kontrol listesini yeniden doldurmadan aracı kullanmaya devam etmez.
 * listeTarihi: son doldurulan kontrol listesinin anı (teslimde alış anı). vardiyaBasi: şu anki vardiyanın başlangıcı.
 */
export function listeBekliyor(zimmet, tur, vardiyaBasi) {
  return !!tur?.arac && !zimmet.kalici && zimmet.iade == null && (zimmet.liste_tarihi ?? zimmet.alis) < vardiyaBasi;
}

/** Açık vardiyalık zimmet eşik saati aştıysa kayıp şüphesidir (kalıcı zimmet hariç). */
export function kayipSuphesi(zimmet, simdi, ayar = AYARLAR) {
  return !zimmet.kalici && zimmet.iade == null && simdi - zimmet.alis > ayar.kayipSaat * SAAT;
}

export const KAPI_ADLARI = { 1: __n('Ekipman uygun değil'), 2: __n('Belge ya da eğitim eksik'), 3: __n('Aynı tür ya da ikinci araç'), 4: __n('Kontrol listesinde sorun') };
export const EKIPMAN_DURUMLARI = { uygun: __n('Uygun'), kullanim_disi: __n('Kullanım dışı'), kayip: __n('Kayıp') };

/**
 * Periyodik kontrol raporu (uygun sonuç için). İSG-KATİP'te sözleşmesi olmayan kişinin raporu geçersizdir:
 * kayıt alınmaz. Uygunsuz sonuç ekipmanı her durumda kullanım dışına aldığı için bu denetimden geçmez.
 * @returns {{ katip: true, imza: string, no: string|null }}
 */
export function kontrolRaporu({ katip, imza, raporNo }) {
  if (katip !== true) throw new KuralHatasi(__('Raporu düzenleyen kişinin İSG-KATİP\'te bu iş yeriyle sözleşmesi olmalı; sözleşmesiz düzenlenen periyodik kontrol raporu geçersizdir.'), { kod: 'katip' });
  if (!anahtarVar(IMZA_TURLERI, imza)) throw new KuralHatasi(__('Raporun imza türünü seç (güvenli e-imza ya da ıslak imza).'), { kod: 'imza' });
  const no = String(raporNo ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40);
  return { katip: true, imza, no: gorunen(no) ? no : null };
}

/**
 * Dolap sayımı (kıyas, Aralık 2026: Snipe-IT "audit", Asset Panda sayım). Defterle tutulan depoda telsizin kaybolduğu
 * vardiya sonradan bulunamaz; sayım, sistemin "dolapta olmalı" dediğiyle elle sayılanı karşılaştırır.
 *   beklenen : bölgede durması gereken ekipman (kayıp ya da kullanım dışı değil, kimsede açık zimmeti yok). Kullanım dışı
 *              ekipman onarımda ya da serviste olabilir; yerinde olmaması eksik sayılmaz.
 *   eksik    : beklenen ama sayımda yok → aranacak (kayıp kararı ayrı verilir; sayım kimseyi suçlamaz)
 *              Kayıp ekipman da beklenmez, ama yerinde bulunursa ayrıca söylenir.
 *   bulunan  : beklenenlerden yerinde olan (beklenen - eksik)
 *   kayipBulunan : "kayıp" işaretli ama yerinde → amir bulundu kararı verir
 *   fazla    : sayımda var ama sistemde birinin üzerinde görünüyor → iade alınmadan bırakılmış; amir adına iade alır
 * @param {{ bolgedeki: {kod:string, durum?:string}[], acik: Set<string>, bulunan: Set<string> }} o
 */
export function sayimKarsilastir({ bolgedeki, acik, bulunan }) {
  const beklenen = bolgedeki.filter((e) => !acik.has(e.kod) && !['kullanim_disi', 'kayip'].includes(e.durum));
  const eksik = beklenen.filter((e) => !bulunan.has(e.kod)).map((e) => e.kod);
  const fazla = bolgedeki.filter((e) => acik.has(e.kod) && bulunan.has(e.kod)).map((e) => e.kod);
  const kayipBulunan = bolgedeki.filter((e) => e.durum === 'kayip' && bulunan.has(e.kod)).map((e) => e.kod);
  return { beklenen: beklenen.length, bulunan: beklenen.length - eksik.length, eksik, fazla, kayipBulunan, tamam: !eksik.length && !fazla.length && !kayipBulunan.length };
}
