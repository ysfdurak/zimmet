// Ana veriler: Yıldız Ev & Yaşam deposunun paylaşımlı ekipmanı, ekipman türlerinin kuralları, kişiler ve yetki belgeleri.
// Hepsi kurgusaldır. Forklift ve reach truck kodları ile kişi kodları Arıza Defteri ve Kalkan ile aynıdır (FL-07, K-AKOC…).
//
// KURUM KURALLARI: Hangi ekipmanın hangi belgeyi istediği ve belgelerin geçerlilik süreleri iş yerinin kendi kuralıdır.
// Buradaki değerler örnektir [doğrulanacak: iş yerinin eğitim ve yetkilendirme prosedürü]; değişirse yalnız bu dosya değişir.

/** Yetki belgesi türleri. gecerlilikAy: kurum kuralına göre yenileme süresi (yeni belge girilirken önerilir). */
export const BELGE_TURLERI = [
  { kod: 'forklift', ad: 'Forklift operatör belgesi', gecerlilikAy: 60, not: 'Forklift ve reach truck için.' },
  { kod: 'transpalet', ad: 'Akülü transpalet eğitimi', gecerlilikAy: 24, not: 'Kurum içi eğitim.' },
  { kod: 'yuksekte', ad: 'Yüksekte çalışma eğitimi', gecerlilikAy: 12, not: 'Emniyet kemeri için.' },
];

/**
 * Ekipman türleri.
 * belge: teslim için gereken belge · enCok: bir kişide aynı anda en çok kaç tane · liste: vardiya başı kontrol maddeleri
 * (hepsi "evet" olmalı) · periyotAy: periyodik kontrol (yoksa null) · kalici: vardiyalık değil, tutanakla uzun süreli zimmet
 *
 * Kıyas (Aralık 2026, docs/KIYAS.md): forklift listesine ÇSGB "Forkliftlerle Güvenli Çalışma Rehberi"nin günlük kontrol
 * maddelerinden hidrolik kaçağı ve operatör emniyet kemeri, kemere düşüş göstergesi eklendi. Düşüşü tutan ya da kullanım
 * dışına alınan kemer, yetkili kişi muayene edip yazılı onay vermeden yeniden kullanılmaz (EN 365; üretici talimatları);
 * kemerin periyodik muayenesi en az 12 ayda bir (EN 365).
 */
export const TURLER = [
  { kod: 'terminal', ad: 'El terminali', belge: null, enCok: 1, periyotAy: null, kalici: false,
    liste: ['Ekran sağlam, dokunmatik çalışıyor', 'Pil en az %50', 'Barkod okuyucu okuyor'] },
  { kod: 'telsiz', ad: 'Telsiz', belge: null, enCok: 1, periyotAy: null, kalici: false,
    liste: ['Pil dolu', 'Anten ve kasa sağlam', 'Kanal 3\'te ses denemesi yapıldı'] },
  { kod: 'forklift', ad: 'Forklift', belge: 'forklift', enCok: 1, periyotAy: 12, kalici: false,
    liste: ['Fren ve el freni tutuyor', 'Korna ve geri vites ikazı çalışıyor', 'Çatal ve zincirde çatlak ya da gevşeklik yok', 'Hidrolik hortum ve silindirlerde yağ kaçağı yok', 'Operatör emniyet kemeri takılıyor', 'Akü seviyesi yeterli', 'Lastiklerde hasar yok'] },
  { kod: 'reach', ad: 'Reach truck', belge: 'forklift', enCok: 1, periyotAy: 12, kalici: false,
    liste: ['Fren tutuyor', 'Korna ve ikaz ışığı çalışıyor', 'Direk ve çatalda hasar yok', 'Hidrolik yağ kaçağı yok', 'Akü seviyesi yeterli'] },
  { kod: 'transpalet', ad: 'Akülü transpalet', belge: 'transpalet', enCok: 1, periyotAy: null, kalici: false,
    liste: ['Fren çalışıyor', 'Kol ve tekerlekler sağlam', 'Akü yeterli'] },
  { kod: 'kemer', ad: 'Yüksekte çalışma emniyet kemeri', belge: 'yuksekte', enCok: 1, periyotAy: 12, kalici: false,
    liste: ['Dikiş ve kayışlarda yırtık yok', 'Tokalar kilitleniyor', 'Lanyard ve kanca sağlam', 'Düşüş göstergesi açılmamış (kemer bir düşüşü tutmadı)'] },
  { kod: 'tablet', ad: 'Tablet (kalıcı zimmet)', belge: null, enCok: 1, periyotAy: null, kalici: true, liste: [] },
];

const sira = (onek, n, tur, adOnek, ekle = {}) => Array.from({ length: n }, (_, i) => ({ kod: `${onek}-${String(i + 1).padStart(2, '0')}`, tur, ad: `${adOnek} ${i + 1}`, ...ekle }));
/** Ekipman listesi. bolge: durduğu yer (dolap, şarj istasyonu). */
export const EKIPMANLAR = [
  ...sira('T', 10, 'terminal', 'El terminali', { bolge: 'Ekipman dolabı' }),
  ...sira('TS', 6, 'telsiz', 'Telsiz', { bolge: 'Ekipman dolabı' }),
  ...sira('FL', 8, 'forklift', 'Forklift', { bolge: 'Şarj alanı' }),
  ...sira('RT', 4, 'reach', 'Reach truck', { bolge: 'Şarj alanı' }),
  ...sira('TP', 3, 'transpalet', 'Akülü transpalet', { bolge: 'Şarj alanı' }),
  ...sira('YK', 3, 'kemer', 'Emniyet kemeri', { bolge: 'İSG dolabı' }),
  ...sira('TB', 3, 'tablet', 'Tablet', { bolge: 'Ofis' }),
];

/** Kişiler. Operatörler Arıza Defteri'yle aynı; sicil numarası kiosk girişi için. */
export const KISILER = [
  ...[['Ali Yılmaz', 1], ['Mehmet Kurt', 1], ['Fatma Doğan', 1], ['Kemal Aksoy', 1], ['Zeynep Polat', 1],
    ['Cem Öz', 2], ['Hüseyin Kılıç', 2], ['Gülay Erdem', 2], ['Volkan Şen', 2], ['Derya Tekin', 2],
    ['İsmail Uçar', 3], ['Rıza Bulut', 3], ['Sibel Avcı', 3], ['Okan Güler', 3]]
    .map(([ad, vardiya], i) => ({ kod: `K-O${String(i + 1).padStart(2, '0')}`, sicil: String(10201 + i), ad, rol: 'calisan', vardiya })),
  { kod: 'K-AKOC', sicil: '10101', ad: 'Ayşe Koç', rol: 'amir', vardiya: 1 },
  { kod: 'K-TOZTURK', sicil: '10102', ad: 'Tolga Öztürk', rol: 'amir', vardiya: 2 },
  { kod: 'K-SARSLAN', sicil: '10103', ad: 'Selin Arslan', rol: 'amir', vardiya: 3 },
  { kod: 'K-NBOZKURT', sicil: '10001', ad: 'Nihat Bozkurt', rol: 'yonetici', vardiya: null },
];

/** Roller ve yetkileri. Sunucu her istekte buna bakar. */
export const ROLLER = {
  calisan: { ad: 'Çalışan', yetki: ['teslim', 'benim'] },
  amir: { ad: 'Vardiya amiri', yetki: ['teslim', 'benim', 'oku', 'vardiya', 'durum_degistir', 'kayip_karar', 'adina_iade', 'sayim'] },
  yonetici: { ad: 'Depo yöneticisi', yetki: ['teslim', 'benim', 'oku', 'vardiya', 'durum_degistir', 'kayip_karar', 'adina_iade', 'sayim', 'belge', 'kalici', 'denetim'] },
};

/** Vardiyalar (Türkiye saati). 3. vardiya gece yarısından sabah 8'e. */
export const VARDIYALAR = [
  { no: 1, bas: 8, bit: 16 }, { no: 2, bas: 16, bit: 24 }, { no: 3, bas: 0, bit: 8 },
];

/** Eşikler. Sahadan gelmeyen sayılar ekranda "varsayılan" diye gösterilir. */
export const AYARLAR = {
  kayipSaat: 12, // iade edilmeden bu kadar saat geçen vardiyalık zimmet "kayıp şüphesi" olur
  belgeUyariGun: 30, // belgenin bitişine bu kadar gün kala uyarı
  kontrolUyariGun: 30, // periyodik kontrolün bitişine bu kadar gün kala uyarı
  pinDeneme: 5, // bu kadar yanlış PIN'den sonra ...
  pinKilitDk: 15, // ... bu kadar dakika kilit
};

/**
 * İşe dönüş eğitimi şartları (Güncellik Radarı, 30 Kasım 2026). Çalışanların İSG Eğitimlerinin Usul ve Esasları
 * Hakkında Yönetmelik (2 Nisan 2026): altı aydan uzun ayrılıkta işe dönüşte bilgi yenileme eğitimi, iş kazası ya da
 * meslek hastalığı sonrası işe dönüşte ilave eğitim. Şart açıkken belge isteyen ekipman verilmez (2. kapı).
 * [doğrulanacak: Resmî Gazete metni ve İSG uzmanı; eğitimin hangi ekipmanlar için şart sayılacağı kurum kararıdır]
 */
export const EGITIM_SEBEPLERI = {
  uzun_ayrilik: { ad: '6 aydan uzun ayrılık', egitim: 'bilgi yenileme eğitimi' },
  is_kazasi: { ad: 'İş kazası sonrası işe dönüş', egitim: 'ilave eğitim' },
};

/**
 * Periyodik kontrol raporunun imza türü. İş Ekipmanlarının Kullanımında Sağlık ve Güvenlik Şartları Yönetmeliği
 * değişikliği (23 Aralık 2025): İSG-KATİP'te sözleşmesi olmadan düzenlenen periyodik kontrol raporu geçersiz;
 * güvenli elektronik imzalı rapor geçerli. [doğrulanacak: Resmî Gazete metni ve İSG uzmanı]
 */
export const IMZA_TURLERI = { e_imza: 'Güvenli e-imza', islak: 'Islak imza' };

/** Demo için hazır sahne görselleri (hasar fotoğrafı yerine). turler: hangi ekipman türlerinde gösterilir (yoksa hepsinde).
 *  Denetim 2026-12-02: forklift hasarında "çatlak terminal ekranı" seçtirmek demoda yanlış hikâye anlatıyordu. */
export const SAHNELER = [
  { kod: 'ekran-catlak', ad: 'Çatlak terminal ekranı', turler: ['terminal', 'tablet'] },
  { kod: 'anten-kirik', ad: 'Kırık telsiz anteni', turler: ['telsiz'] },
  { kod: 'catal-catlak', ad: 'Çatalda çatlak', turler: ['forklift', 'reach', 'transpalet'] },
  { kod: 'kemer-yipranmis', ad: 'Yıpranmış kemer kayışı', turler: ['kemer'] },
  { kod: 'saglam', ad: 'Sağlam ekipman' },
];

export const turBul = (kod) => TURLER.find((t) => t.kod === kod);
export const ekipmanBul = (kod) => EKIPMANLAR.find((e) => e.kod === kod);
export const kisiBul = (kod) => KISILER.find((k) => k.kod === kod);
export const belgeTuruBul = (kod) => BELGE_TURLERI.find((b) => b.kod === kod);
