// Ana veriler: Yıldız Ev & Yaşam deposunun paylaşımlı ekipmanı, ekipman türlerinin kuralları, kişiler ve yetki belgeleri.
// Hepsi kurgusaldır. Forklift ve reach truck kodları ile kişi kodları Arıza Defteri ve Kalkan ile aynıdır (FL-07, K-AKOC…).
//
// KURUM KURALLARI: Hangi ekipmanın hangi belgeyi istediği ve belgelerin geçerlilik süreleri iş yerinin kendi kuralıdır.
// Buradaki değerler örnektir [doğrulanacak: iş yerinin eğitim ve yetkilendirme prosedürü]; değişirse yalnız bu dosya değişir.

/** Yetki belgesi türleri. gecerlilikAy: kurum kuralına göre yenileme süresi (yeni belge girilirken önerilir). */
import '../../server/i18n.js';
import evren from '../evren/evren.json' with { type: 'json' };
export const BELGE_TURLERI = [
  { kod: 'forklift', ad: __n('Forklift operatör belgesi'), gecerlilikAy: 60, not: __n('Forklift ve reach truck için.') },
  { kod: 'transpalet', ad: __n('Akülü transpalet eğitimi'), gecerlilikAy: 24, not: __n('Kurum içi eğitim.') },
  { kod: 'yuksekte', ad: __n('Yüksekte çalışma eğitimi'), gecerlilikAy: 12, not: __n('Emniyet kemeri için.') },
  // Periyodik sağlık raporu (18 Aralık 2026 kararı): forklift ve reach truck için ikinci belge; süresi dolunca teslim durur
  // (öteki belgelerle aynı 2. kapı). Yenileme sıklığının mevzuat maddesi doğrulanamadı: süreyi kurum (işyeri hekimi) belirler,
  // öneri SAGLIK_RAPORU_AY ortam değişkeniyle değişir (server/config.js; varsayılan 12 ay).
  { kod: 'saglik', ad: __n('Periyodik sağlık raporu'), gecerlilikAy: 12, kurumBelirler: true, not: __n('Forklift ve reach truck için. Yenileme süresini kurum (işyeri hekimi) belirler.') },
];

/**
 * Ekipman türleri.
 * belge: teslim için gereken belge · ekBelgeler: ayrıca istenen belgeler (forklift ve reach truck: periyodik sağlık raporu) · enCok: bir kişide aynı anda en çok kaç tane · liste: vardiya başı kontrol maddeleri
 * (hepsi "evet" olmalı) · arac: sürülen araç; bir kişi aynı anda tek araç kullanır (forklift üzerindeyken reach truck verilmez),
 * el terminali, telsiz ve kemer araçla birlikte taşınır · periyotAy: periyodik kontrol (yoksa null) · kalici: vardiyalık değil, tutanakla uzun süreli zimmet
 *
 * Kıyas (Aralık 2026, docs/KIYAS.md): forklift listesine ÇSGB "Forkliftlerle Güvenli Çalışma Rehberi"nin günlük kontrol
 * maddelerinden hidrolik kaçağı ve operatör emniyet kemeri, kemere düşüş göstergesi eklendi. Düşüşü tutan ya da kullanım
 * dışına alınan kemer, yetkili kişi muayene edip yazılı onay vermeden yeniden kullanılmaz (EN 365; üretici talimatları);
 * kemerin periyodik muayenesi en az 12 ayda bir (EN 365).
 */
export const TURLER = [
  { kod: 'terminal', ad: __n('El terminali'), belge: null, enCok: 1, periyotAy: null, kalici: false,
    liste: [__n('Ekran sağlam, dokunmatik çalışıyor'), __n('Pil en az %50'), __n('Barkod okuyucu okuyor')] },
  { kod: 'telsiz', ad: __n('Telsiz'), belge: null, enCok: 1, periyotAy: null, kalici: false,
    liste: [__n('Pil dolu'), __n('Anten ve kasa sağlam'), __n('Kanal 3\'te ses denemesi yapıldı')] },
  { kod: 'forklift', ad: __n('Forklift'), belge: 'forklift', ekBelgeler: ['saglik'], enCok: 1, arac: true, periyotAy: 12, kalici: false,
    liste: [__n('Fren ve el freni tutuyor'), __n('Korna ve geri vites ikazı çalışıyor'), __n('Çatal ve zincirde çatlak ya da gevşeklik yok'), __n('Hidrolik hortum ve silindirlerde yağ kaçağı yok'), __n('Operatör emniyet kemeri takılıyor'), __n('Akü seviyesi yeterli'), __n('Lastiklerde hasar yok')] },
  { kod: 'reach', ad: __n('Reach truck'), belge: 'forklift', ekBelgeler: ['saglik'], enCok: 1, arac: true, periyotAy: 12, kalici: false,
    liste: [__n('Fren tutuyor'), __n('Korna ve ikaz ışığı çalışıyor'), __n('Direk ve çatalda hasar yok'), __n('Hidrolik yağ kaçağı yok'), __n('Akü seviyesi yeterli')] },
  { kod: 'transpalet', ad: __n('Akülü transpalet'), belge: 'transpalet', enCok: 1, arac: true, periyotAy: null, kalici: false,
    liste: [__n('Fren çalışıyor'), __n('Kol ve tekerlekler sağlam'), __n('Akü yeterli')] },
  { kod: 'kemer', ad: __n('Yüksekte çalışma emniyet kemeri'), belge: 'yuksekte', enCok: 1, periyotAy: 12, kalici: false,
    liste: [__n('Dikiş ve kayışlarda yırtık yok'), __n('Tokalar kilitleniyor'), __n('Lanyard ve kanca sağlam'), __n('Düşüş göstergesi açılmamış (kemer bir düşüşü tutmadı)')] },
  { kod: 'tablet', ad: __n('Tablet (kalıcı zimmet)'), belge: null, enCok: 1, periyotAy: null, kalici: true, liste: [] },
];

const sira = (onek, n, tur, adOnek, ekle = {}) => Array.from({ length: n }, (_, i) => ({ kod: `${onek}-${String(i + 1).padStart(2, '0')}`, tur, ad: `${adOnek} ${i + 1}`, ...ekle }));
const EVREN_TUR = { forklift: 'forklift', reach_truck: 'reach', transpalet: 'transpalet' };
const EVREN_AD = { forklift: __n('Forklift'), reach_truck: __n('Reach truck'), transpalet: __n('Akülü transpalet') };
/** Ekipman listesi. bolge: durduğu yer (dolap, şarj istasyonu). */
export const EKIPMANLAR = [
  ...sira('T', 10, 'terminal', __n('El terminali'), { bolge: __n('Ekipman dolabı') }),
  ...sira('TS', 6, 'telsiz', __n('Telsiz'), { bolge: __n('Ekipman dolabı') }),
  // Forklift, reach truck ve transpalet ortak evrenin Gebze ekipmanıdır (kodlar Arıza Defteri ile aynı); teslim yeri şarj alanı.
  ...evren.ekipmanlar.filter((e) => e.depo === 'GBZ' && EVREN_TUR[e.tip])
    .map((e) => ({ kod: e.kod, tur: EVREN_TUR[e.tip], ad: `${EVREN_AD[e.tip]} ${Number(e.kod.slice(3))}`, bolge: __n('Şarj alanı') })),
  ...sira('YK', 3, 'kemer', __n('Emniyet kemeri'), { bolge: __n('İSG dolabı') }),
  ...sira('TB', 3, 'tablet', __n('Tablet'), { bolge: __n('Ofis') }),
];

/**
 * Kişiler ortak evrenden gelir (src/evren/evren.json, kaynak ysfdurak.com/sablonlar/evren): Gebze'nin operatörleri,
 * vardiya amirleri ve depo müdürü; kodlar Arıza Defteri ve Kalkan ile aynı. Sicil numarası kiosk girişi içindir ve bu
 * servise özgüdür: operatör 10201'den, amir 10101'den, İSG uzmanı 10011, müdür 10001.
 */
const evrenden = (rol) => evren.kisiler.filter((k) => k.depo === 'GBZ' && k.rol === rol);
export const KISILER = [
  ...evrenden('operator').map((k, i) => ({ kod: k.kod, sicil: String(10201 + i), ad: k.ad, rol: 'calisan', vardiya: k.vardiya })),
  ...evrenden('vardiya_amiri').map((k, i) => ({ kod: k.kod, sicil: String(10101 + i), ad: k.ad, rol: 'amir', vardiya: k.vardiya })),
  ...['K-ESAHIN'].map((kod) => evren.kisiler.find((k) => k.kod === kod)).map((k) => ({ kod: k.kod, sicil: '10011', ad: k.ad, rol: 'isg', vardiya: null })),
  ...['K-NBOZKURT'].map((kod) => evren.kisiler.find((k) => k.kod === kod)).map((k) => ({ kod: k.kod, sicil: '10001', ad: k.ad, rol: 'yonetici', vardiya: null })),
];

/**
 * Demo kimlikleri. Demoda da kişi listeden seçilmez: sicil ve PIN girilir, sahada olduğu gibi. Listeden seçtirmek
 * "kalabalık listede kendini ara" ve "başkası adına işlem yap" izlenimi veriyordu (17 Aralık 2026, kullanıcı denemesi).
 * Demo PIN'i gizli değildir; ekranda üç örnek çalışan için yazılır.
 */
export const demoPin = (sicil) => `1${sicil}`;
export const DEMO_KIMLIKLER = [
  { kisi: 'K-O04', not: __n('belgeleri tamam') },
  { kisi: 'K-O09', not: __n('forklift belgesi dolmuş') },
  { kisi: 'K-O14', not: __n('dönüş eğitimi bekliyor') },
];

/** Roller ve yetkileri. Sunucu her istekte buna bakar. */
export const ROLLER = {
  calisan: { ad: __n('Çalışan'), yetki: ['teslim', 'benim'] },
  amir: { ad: __n('Vardiya amiri'), yetki: ['teslim', 'benim', 'oku', 'vardiya', 'durum_degistir', 'kayip_karar', 'adina_iade', 'sayim', 'hasar_ekle'] },
  // Kullanım dışı aracı yalnız İSG uzmanı yeniden kullanıma açar (saha kararı, 25 Aralık 2026). Yönetici de açamaz: onay rütbeye
  // değil uzmanlığa bağlıdır. Kişiyi değerlendiren satırları (belge, engel) görmez (servis.js → kisiKapsami).
  isg: { ad: __n('İSG uzmanı'), yetki: ['teslim', 'benim', 'oku', 'durum_degistir', 'isg_onayi'] },
  yonetici: { ad: __n('Depo yöneticisi'), yetki: ['teslim', 'benim', 'oku', 'vardiya', 'durum_degistir', 'kayip_karar', 'adina_iade', 'sayim', 'hasar_ekle', 'belge', 'kalici', 'denetim'] },
};

/** Vardiyalar (Türkiye saati). 3. vardiya gece yarısından sabah 8'e. */
export const VARDIYALAR = [
  { no: 1, bas: 8, bit: 16 }, { no: 2, bas: 16, bit: 24 }, { no: 3, bas: 0, bit: 8 },
];

/**
 * Kurumun vardiya saatleri (VARDIYA_SAATLERI=07:00,15:00,23:00): her saat bir vardiyanın başı, sıradaki vardiya başlayınca
 * biter. Saatler kodda sabitken 07-15-23 çalışan depoda "önceki vardiyadan kalan" ve vardiya sonu bir saat kayıktı
 * (AD-08'in türdeşi, 24 Aralık 2026). Demo her zaman 08-16-24'tür (örnek veri öyle üretilir).
 * @param {number[]} baslar saat olarak (7.5 = 07:30); boşsa varsayılan
 */
export function vardiyaAyarla(baslar = []) {
  const l = baslar.length ? baslar : [8, 16, 0];
  const sirali = [...l].sort((a, b) => a - b);
  VARDIYALAR.splice(0, VARDIYALAR.length, ...l.map((bas, i) => { const sonra = sirali[(sirali.indexOf(bas) + 1) % sirali.length]; return { no: i + 1, bas, bit: sonra > bas ? sonra : sonra + 24 }; }));
}

/**
 * Ekipman kodu: harf, rakam ve tire, en çok 20 karakter (Kalkan ile aynı). Adres, sayım, QR ve komut satırı aynı kuralı
 * okur: "1-2 harf + 2 rakam" kuralı bir seriyi 99 ekipmanla sınırlıyordu, T-100 kaydedilemiyordu (ZIM-03).
 */
export const KOD_BICIMI = '[A-Z0-9][A-Z0-9-]{0,19}';
// Dizi metne çevrilince (["T-01"] → "T-01") geçerli görünüp veritabanında 5xx veriyordu: tür de denetlenir.
export const kodGecerli = (kod) => typeof kod === 'string' && new RegExp(`^${KOD_BICIMI}$`).test(kod);

/** Eşikler. Sahadan gelmeyen sayılar ekranda "varsayılan" diye gösterilir. */
export const AYARLAR = {
  kayipSaat: 12, // iade edilmeden bu kadar saat geçen vardiyalık zimmet "kayıp şüphesi" olur
  belgeUyariGun: 30, // belgenin bitişine bu kadar gün kala uyarı
  teslimBelgeUyariGun: 7, // teslim sonucunda "belgen N gün sonra doluyor" satırı (operatöre)
  kontrolUyariGun: 30, // periyodik kontrolün bitişine bu kadar gün kala uyarı
  pinDeneme: 5, // bu kadar yanlış PIN'den sonra ...
  pinKilitDk: 15, // ... bu kadar dakika kilit
  pinAmirGunluk: 2, // amir bir kişinin PIN kilidini (Türkiye) gününde en çok bu kadar kez açar; sonrakini yönetici açar (karar 19 Aralık 2026)
};

/**
 * İşe dönüş eğitimi şartları (Güncellik Radarı, 30 Kasım 2026; meslek hastalığı 17 Aralık 2026). Çalışanların İş Sağlığı
 * ve Güvenliği Eğitimlerinin Usul ve Esasları Hakkında Yönetmelik (RG 02.04.2026, sayı 33212):
 *   - altı aydan fazla işten uzak kalana, tekrar işe başlatılmadan önce bilgi yenileme eğitimi (ikincil kaynaklara göre m. 18);
 *   - iş kazası geçiren veya meslek hastalığına yakalanan çalışana, işe dönüşünde çalışmaya başlamadan önce ilave eğitim
 *     (ikincil kaynaklara göre m. 19).
 * Hükümler ÇSGB İSG Genel Müdürlüğü'nün "Çalışanların İş Sağlığı ve Güvenliği Eğitimleri Uygulama Rehberi" (Nisan 2026,
 * s. 10-11, "Bilgi Yenileme Eğitimi" ve "İş Kazası Geçiren veya Meslek Hastalığına Yakalanan Çalışana Verilecek İlave Eğitim")
 * ile doğrulandı. Madde numaraları Resmî Gazete metninden okunamadı (Hukuki Haber yayını); RG metniyle teyit bekleniyor.
 * İş kazası ve meslek hastalığı ayrı sebeptir: ilave eğitim olayın kendi sebepleri ve korunma yolları üzerinedir (Rehber s. 11),
 * bu yüzden ikisi aynı kişide birlikte açık olabilir ve her biri kendi eğitimiyle kapanır.
 * Şart açıkken belge isteyen ekipman verilmez (2. kapı). Eğitimin hangi ekipmanlar için şart sayılacağı kurum kararıdır.
 * Yeni sebep eklenirse server/store.js'teki CHECK kısıtı ve göçü de değişir (tests/meslek-hastaligi.test.js denetler).
 */
export const EGITIM_SEBEPLERI = {
  uzun_ayrilik: { ad: __n('6 aydan uzun ayrılık'), egitim: __n('bilgi yenileme eğitimi') },
  is_kazasi: { ad: __n('İş kazası sonrası işe dönüş'), egitim: __n('ilave eğitim') },
  meslek_hastaligi: { ad: __n('Meslek hastalığı sonrası işe dönüş'), egitim: __n('ilave eğitim') },
};

/**
 * Periyodik kontrol raporunun imza türü. İş Ekipmanlarının Kullanımında Sağlık ve Güvenlik Şartları Yönetmeliği
 * değişikliği (23 Aralık 2025): İSG-KATİP'te sözleşmesi olmadan düzenlenen periyodik kontrol raporu geçersiz;
 * güvenli elektronik imzalı rapor geçerli. [doğrulanacak: Resmî Gazete metni ve İSG uzmanı]
 */
export const IMZA_TURLERI = { e_imza: __n('Güvenli e-imza'), islak: __n('Islak imza') };

/** Demo için hazır sahne görselleri (hasar fotoğrafı yerine). turler: hangi ekipman türlerinde gösterilir (yoksa hepsinde).
 *  Denetim 2026-12-02: forklift hasarında "çatlak terminal ekranı" seçtirmek demoda yanlış hikâye anlatıyordu. */
export const SAHNELER = [
  { kod: 'ekran-catlak', ad: __n('Çatlak terminal ekranı'), turler: ['terminal', 'tablet'] },
  { kod: 'anten-kirik', ad: __n('Kırık telsiz anteni'), turler: ['telsiz'] },
  { kod: 'catal-catlak', ad: __n('Çatalda çatlak'), turler: ['forklift', 'reach', 'transpalet'] },
  { kod: 'kemer-yipranmis', ad: __n('Yıpranmış kemer kayışı'), turler: ['kemer'] },
  { kod: 'saglam', ad: __n('Sağlam ekipman') },
  // Kayıp kararının kanıtı (19 Aralık 2026): arandığı yer. Hasar seçicisinde görünmez (turler boş).
  { kod: 'bos-dolap', ad: __n('Boş dolap gözü (arandı, yok)'), turler: [] },
];

export const turBul = (kod) => TURLER.find((t) => t.kod === kod);
export const ekipmanBul = (kod) => EKIPMANLAR.find((e) => e.kod === kod);
export const kisiBul = (kod) => KISILER.find((k) => k.kod === kod);
export const belgeTuruBul = (kod) => BELGE_TURLERI.find((b) => b.kod === kod);
/** Türün teslimde istediği bütün belgeler (ana belge + ek belgeler), sırayla. */
export const turBelgeleri = (tur) => [...(tur?.belge ? [tur.belge] : []), ...(tur?.ekBelgeler || [])];
