// Uygulama servisi: web ve MCP aynı işlevleri çağırır. Her işlev önce yetkiye bakar, sonra kuralları (src/cekirdek/kurallar.js)
// uygular, yazmaları tek işlemde yapar ve denetim kaydına yazar. HTTP bilmez.
//
// Kim sorusu iki parçadır:
//   oturum : ekranı kullanan (rol + kişi). Amir ve yönetici ekranları buna bakar.
//   kisi   : teslim alan ya da iade eden çalışan. Kioskta her işlemde ayrıca doğrulanır (demoda listeden seçilir,
//            kurumda sicil + PIN; app.js). Ortak bir tablet herkesin elinde dolaştığı için oturum açık kalmaz.
import './i18n.js';
import { AYARLAR, BELGE_TURLERI, EGITIM_SEBEPLERI, EKIPMANLAR, IMZA_TURLERI, KISILER, ROLLER, SAHNELER, TURLER, VARDIYALAR, belgeTuruBul, kisiBul, kodGecerli, turBelgeleri, turBul, DEMO_KIMLIKLER, demoPin } from '../src/cekirdek/katalog.js';
import { EKIPMAN_DURUMLARI, GORUNEN_DURUMLAR, GUN, IADE_DURUMLARI, KAPI_ADLARI, KuralHatasi, SAAT, anahtarVar, belgeDurumu, gorunen, gorunenDurum, gunFark, gunOku, iadeSonucu, kayipSuphesi, kontrolDurumu, kontrolRaporu, listeBekliyor, sayimKarsilastir, gecisDurumu, gecisUyarisi, tarihYaz, teslimKapilari, yaklasanBelge, gunBasiEkle } from '../src/cekirdek/kurallar.js';
import { gunBasi, vardiyaOf } from '../src/cekirdek/uretici.js';
import { kurulumGunu, kurulumYerel } from '../src/cekirdek/saat-dilimi.js';

export { KuralHatasi };

// Yalnız görünmez karakterden oluşan metin boştur; görünen metnin içindeki (ör. emoji birleştirici) olduğu gibi saklanır.
const metin = (v, en = 400) => gorunen(v) && String(v).trim().slice(0, en);
const ZID = /^Z-\d{5,9}$/;

export function servisOlustur({ store, simdi = Date.now, demo = true, saglikAy = 12, saglikGecisGun = 0 }) {
  // Periyodik sağlık raporunun önerilen yenileme süresini kurum belirler (SAGLIK_RAPORU_AY); belge girilirken önerilir.
  const belgeTurleri = BELGE_TURLERI.map((b) => (b.kod === 'saglik' ? { ...b, gecerlilikAy: saglikAy } : b));
  // Sağlık raporu geçiş süresi (SAGLIK_GECIS_GUN, 18 Aralık 2026 kararı). Başlangıç, kuralın bu veritabanında ilk devreye
  // girdiği andır (yükseltme ya da yeni kurulum günü) ve bir kez yazılır; ayar sonradan değişirse bitiş bu başlangıçtan
  // yeniden hesaplanır. Demoda geçiş yok (config 0 verir) ve demo alanına bir şey yazılmaz.
  const GECIS_ANAHTAR = 'saglik_gecis_baslangic';
  if ((!demo || saglikGecisGun > 0) && store.meta(GECIS_ANAHTAR) == null) store.meta(GECIS_ANAHTAR, simdi());
  const saglikGecisi = () => ({ ...gecisDurumu(Number(store.meta(GECIS_ANAHTAR) ?? NaN), saglikGecisGun, simdi()), belge: 'saglik', ayar: 'SAGLIK_GECIS_GUN' });
  const gecisKapisi = () => { const g = saglikGecisi(); return g.aktif ? { kod: g.belge, kalanGun: g.kalanGun } : null; };
  const yetki = (oturum, y) => {
    if (!oturum || !ROLLER[oturum.rol]?.yetki.includes(y)) throw new KuralHatasi(__('Bu işlem için yetkin yok.'), { durum: 403, kod: 'yetki' });
  };
  const kisiAdi = (kod) => store.get('SELECT ad FROM kisi WHERE kod = ?', kod)?.ad || (kod === 'sistem' ? __('Sistem') : kod);
  const ekipmanAl = (kod) => {
    if (!kodGecerli(kod)) throw new KuralHatasi(__('Ekipman kodu geçersiz.'), { durum: 404, kod: 'yok' });
    const e = store.get('SELECT * FROM ekipman WHERE kod = ?', kod);
    if (!e) throw new KuralHatasi(__('{0} kayıtlı değil.', [kod]), { durum: 404, kod: 'yok' });
    return e;
  };
  const kisiAl = (kod) => {
    const k = store.get('SELECT kod, sicil, ad, rol, vardiya, aktif FROM kisi WHERE kod = ?', String(kod || ''));
    if (!k || !k.aktif) throw new KuralHatasi(__('Kişi bulunamadı.'), { durum: 404, kod: 'kisi' });
    return k;
  };
  const acikZimmetler = () => store.all('SELECT z.id, z.ekipman, z.kisi, z.alis, z.kalici, z.tutanak, e.tur FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE z.iade IS NULL');
  const acikZimmet = (ekipman) => store.get('SELECT * FROM zimmet WHERE ekipman = ? AND iade IS NULL', ekipman);
  // Geçerli belge en uzak bitişli değil, iptal edilmemiş SON kayıttır (ZIM-02, 24 Aralık 2026): yanlış yılla girilen belge (2035),
  // doğrusu girilse de kapıyı yıllarca açık tutuyordu.
  const sonBelge = (kisi, tur) => store.get('SELECT tur, bitis, belge_no FROM belge WHERE kisi = ? AND tur = ? AND iptal IS NULL ORDER BY tarih DESC, id DESC LIMIT 1', kisi, tur);
  // Geçerli belgeler tek sorguda (sonBelge ile aynı kural: iptal edilmemiş son kayıt). 24 Aralık 2026 gece yük testi: kişi × belge
  // türü başına ayrı sorgu teslimde 8, vardiya ve belge ekranında kişi sayısının 4-5 katı sorgu demekti; işlemci doyunca demo alanı
  // önbelleği boşaldı ve p95 11 ms → 433 ms oldu. Sorgu sayısı veriden bağımsız kalır (tests/sorgu-butcesi.test.js).
  const SON_BELGELER = 'SELECT kisi, tur, bitis, belge_no FROM (SELECT kisi, tur, bitis, belge_no, ROW_NUMBER() OVER (PARTITION BY kisi, tur ORDER BY tarih DESC, id DESC) AS sira FROM belge WHERE iptal IS NULL) WHERE sira = 1';
  const KISININ_SON_BELGELERI = 'SELECT kisi, tur, bitis, belge_no FROM (SELECT kisi, tur, bitis, belge_no, ROW_NUMBER() OVER (PARTITION BY kisi, tur ORDER BY tarih DESC, id DESC) AS sira FROM belge WHERE iptal IS NULL AND kisi = ?) WHERE sira = 1';
  const belgeSatiri = (r) => ({ tur: r.tur, bitis: r.bitis, belge_no: r.belge_no });
  /** Bütün kişilerin geçerli belgeleri: (kisi, tur) → satır ya da undefined. */
  const belgeHaritasi = () => {
    const h = new Map();
    for (const r of store.all(SON_BELGELER)) h.set(`${r.kisi}\u0000${r.tur}`, belgeSatiri(r));
    return (kisi, tur) => h.get(`${kisi}\u0000${tur}`);
  };
  /** Kişinin geçerli belgeleri: her türden en çok bir satır (kapı ve yaklaşan uyarısı bunlara bakar). */
  const belgeleri = (kisi) => {
    const h = new Map(store.all(KISININ_SON_BELGELERI, kisi).map((r) => [r.tur, belgeSatiri(r)]));
    return belgeTurleri.map((b) => h.get(b.kod)).filter(Boolean);
  };
  const fotolar = (sahipTur, sahipId) => store.all('SELECT id, sahne, dosya, tarih FROM fotograf WHERE sahip_tur = ? AND sahip_id = ? ORDER BY tarih', sahipTur, sahipId)
    .map((f) => ({ id: f.id, tarih: f.tarih, sahne: f.sahne, url: f.sahne ? `sahne/${f.sahne}.svg` : f.dosya ? `api/fotograf/${f.id}` : null, silindi: !f.sahne && !f.dosya }));

  /** İade/kayıp fotoğraflarını zimmete bağlar (demoda sahne kodu, kurumda yüklenmiş bekleyen dosya); bağlanan sayıyı döner. */
  const fotoBagla = (liste, zid, an, kim, izinli = (s) => !['saglam', 'bos-dolap'].includes(s.kod), sahipTur = 'zimmet') => {
    let n = 0;
    for (const f of liste) {
      if (demo) {
        if (!SAHNELER.some((s) => s.kod === f && izinli(s))) continue;
        store.run('INSERT INTO fotograf (id, sahip_tur, sahip_id, sahne, dosya, tarih, yukleyen) VALUES (?, ?, ?, ?, NULL, ?, ?)', store.sonrakiId('fotograf', 'F-', 5), sahipTur, zid, f, an, kim);
        n++;
      } else {
        n += Number(store.run("UPDATE fotograf SET sahip_tur = ?, sahip_id = ? WHERE id = ? AND sahip_tur = 'bekleyen'", sahipTur, zid, f).changes || 0);
      }
    }
    return n;
  };
  const kontrolu = (e) => kontrolDurumu(e.son_kontrol, turBul(e.tur).periyotAy, simdi(), AYARLAR, e.son_uygunsuz);
  /** Açık araç zimmeti vardiya değişince yeniden kontrol listesi bekler (kurallar.listeBekliyor). */
  const bekliyor = (z, tur) => listeBekliyor(z, tur, vardiyaOf(simdi()).bas);

  /**
   * Kişiyi değerlendiren satırlar (belge durumu, "kim neden alamadı"): yönetici hepsini, vardiya amiri yalnız kendi
   * vardiyasının çalışanlarını görür (18 Aralık 2026 kararı). Ekipman listeleri herkese açık kalır.
   * Dönüş: null → hepsi; sayı → o vardiya; false → vardiyası tanımsız amir (kişi satırı görmez).
   */
  const kisiKapsami = (oturum) => {
    if (oturum.rol === 'isg') return false; // yalnız ekipmana karar verir, kişi satırı görmez
    if (oturum.rol !== 'amir') return null;
    const v = store.get('SELECT vardiya FROM kisi WHERE kod = ?', oturum.kisi)?.vardiya;
    return Number.isInteger(v) ? v : false;
  };
  /** Kişinin PIN kilidinin bu (Türkiye) gün kaç kez açıldığı: amir ve yönetici açışları birlikte. */
  const bugunAcilan = (kisiKod, an) => store.get("SELECT count(*) n FROM denetim WHERE eylem = 'pin_kilit_acildi' AND nesne = ? AND tarih >= ?", kisiKod, gunBasi(an)).n;
  const kapsamda = (kapsam, vardiya) => kapsam === null || (kapsam !== false && vardiya === kapsam);
  const kapsamBilgisi = (kapsam) => ({ tumu: kapsam === null, vardiya: kapsam === null || kapsam === false ? null : kapsam });

  /**
   * Hasarlı ya da eksik iadeyle kullanım dışına düşen ekipmanı, o hasarı bildiren kişi geri "uygun"a açamaz; başka bir amir
   * ya da yönetici açar (18 Aralık 2026 kararı). Son geri açılıştan sonraki en yeni hasar/eksik olayına bakılır; bulunmak onarım
   * değildir ("bulundu, hasarlı" iadesi aynı anda yazılınca bildiren unutuluyor, kendi hasarını açabiliyordu; 1 Ocak 2027).
   */
  // kim verilirse önce o kişinin bildirimine bakılır: üstüne başkası hasar eklese de kendi bildirdiğini açamaz (hasarEkle)
  const hasarBildireni = (e, kim = '') => {
    if (e.durum !== 'kullanim_disi') return null;
    const acilis = store.get("SELECT max(tarih) t FROM olay WHERE ekipman = ? AND tur = 'geri_acildi'", e.kod)?.t ?? 0;
    const o = store.get("SELECT kim, tarih FROM olay WHERE ekipman = ? AND tur IN ('hasar', 'eksik') AND tarih > ? ORDER BY kim = ? DESC, tarih DESC, id DESC LIMIT 1", e.kod, acilis, kim);
    // Vardiya başı kontrol listesinde "hayır" demek de hasar bildirmektir (karar 18 Aralık 2026). Tur 2 (19 Aralık): amir
    // kendi "hayır"ıyla kullanım dışına aldığı ekipmanı kendisi geri açabiliyordu; yalnız iadedeki hasar/eksik sayılıyordu.
    const l = store.get("SELECT kim, tarih FROM denetim WHERE eylem = 'kullanim_disi' AND nesne = ? AND tarih > ? AND json_extract(ayrinti, '$.neden') = 'kontrol_listesi' ORDER BY kim = ? DESC, tarih DESC, id DESC LIMIT 1", e.kod, acilis, kim);
    const son = [o, l].filter(Boolean).sort((a, b) => (b.kim === kim) - (a.kim === kim) || b.tarih - a.tarih)[0];
    return son ? son.kim : null;
  };

  /** Kullanım dışı araç (forklift, reach truck, akülü transpalet) İSG uzmanının onayını bekler (saha kararı, 25 Aralık 2026). */
  const isgBekliyor = (e) => e.durum === 'kullanim_disi' && !!turBul(e.tur).arac;

  /** Kapanmamış hasar ya da arıza: son geri açılıştan (onarım) sonra hasar, eksik parça ya da kullanım dışı olayı var mı? Her tür ekipman. */
  const acikHasar = (kod) => !!store.get("SELECT 1 FROM olay WHERE ekipman = ? AND tur IN ('hasar', 'eksik', 'kullanim_disi') AND tarih > coalesce((SELECT max(tarih) FROM olay WHERE ekipman = ? AND tur = 'geri_acildi'), 0)", kod, kod);
  const acikHasarNotu = () => __('Bulundu; kaybolmadan önceki arızası kapanmamış.');
  /**
   * Ekipmanın durumunu yazan TEK yer (1 Ocak 2027). Açık hasarı olan ekipman hangi yoldan gelirse gelsin onarım (onarildi: kullanım
   * dışıyken yapılan geri açma, kişi ve İSG denetimi orada) olmadan "uygun" yazılamaz; kullanım dışı kalır.
   */
  const durumYaz = (kod, durum, not, { onarildi = false } = {}) => {
    const acik = durum === 'uygun' && !onarildi && acikHasar(kod);
    store.run('UPDATE ekipman SET durum = ?, durum_notu = ? WHERE kod = ?', acik ? 'kullanim_disi' : durum, acik ? acikHasarNotu() : not, kod);
  };

  /** Ekipmanın kioskta görünen hali. tam: kimin elinde olduğu adıyla (amir, yönetici ve demo). */
  /** Açık zimmetler ekipman koduna göre (kişi adıyla): liste ekranları ekipman başına ayrı sorgu atmasın. */
  const acikHaritasi = () => new Map(store.all('SELECT z.*, k.ad AS kisi_ad FROM zimmet z LEFT JOIN kisi k ON k.kod = z.kisi WHERE z.iade IS NULL').map((z) => [z.ekipman, z]));
  /** z: ekipmanın açık zimmeti (liste ekranı acikHaritasi'ndan verir; null = yok); verilmezse sorulur. */
  function ekipmanKarti(e, tam, z = acikZimmet(e.kod)) {
    const tur = turBul(e.tur);
    const kontrol = kontrolu(e);
    const lb = !!z && bekliyor(z, tur);
    const gorunen = gorunenDurum({ durum: e.durum, kontrol, kimde: z && { kalici: !!z.kalici, kayip: kayipSuphesi(z, simdi()), listeBekliyor: lb, onceki: z.alis < vardiyaOf(simdi()).bas } });
    return {
      kod: e.kod, ad: e.ad, tur: e.tur, turAd: tur.ad, bolge: e.bolge, durum: e.durum, durumAd: EKIPMAN_DURUMLARI[e.durum], durumNotu: e.durum_notu, isgBekliyor: isgBekliyor(e),
      gorunen, gorunenAd: GORUNEN_DURUMLAR[gorunen],
      kontrol, sonKontrol: e.son_uygunsuz ?? e.son_kontrol, sonRapor: e.son_uygunsuz ? { uygunsuz: true, no: e.uygunsuz_rapor } : raporOku(e.son_rapor),
      belge: tur.belge ? { kod: tur.belge, ad: belgeTuruBul(tur.belge).ad } : null, belgeler: turBelgeleri(tur).map((k) => ({ kod: k, ad: belgeTuruBul(k).ad })), liste: tur.liste, kalici: tur.kalici,
      kimde: z ? { zimmet: z.id, kisi: tam ? z.kisi : undefined, ad: tam ? (z.kisi_ad ?? kisiAdi(z.kisi)) : undefined, alis: z.alis, kalici: !!z.kalici, kayip: kayipSuphesi(z, simdi()), listeBekliyor: lb } : null,
    };
  }

  /** Aynı kişi aynı ekipmanda aynı kapıya 10 dakika içinde tekrar takılırsa ikinci kez yazılmaz (sayfa yenileme şişirmesin). */
  function engelYaz(kisi, ekipman, kapi, neden, an) {
    const var_ = store.get('SELECT 1 FROM engel WHERE kisi = ? AND ekipman = ? AND kapi = ? AND tarih > ?', kisi, ekipman, kapi, an - 10 * 60_000);
    if (!var_) store.run('INSERT INTO engel (tarih, ekipman, kisi, kapi, neden) VALUES (?, ?, ?, ?, ?)', an, ekipman, kisi, kapi, neden);
  }

  /** Zimmet nasıl kapandı: iade (sağlam, hasarlı, eksik) ya da kayıp kararı. Kayıp bir iade değildir. */
  const kapanisAd = (d) => (d === 'kayip' ? __('Kayıp') : IADE_DURUMLARI[d] || null);
  const acikEgitimSartlari = (kisi) => store.all('SELECT id, sebep, baslangic FROM egitim_sarti WHERE kisi = ? AND egitim IS NULL ORDER BY baslangic', kisi);
  const raporOku = (j) => {
    if (!j) return null;
    try {
      const r = JSON.parse(j);
      return { katip: r.katip === true, imza: r.imza, imzaAd: IMZA_TURLERI[r.imza] || null, no: r.no || null };
    } catch {
      return null;
    }
  };

  function kapilar(kisi, e, cevaplar, { haric = null } = {}) {
    return teslimKapilari({ ekipman: e, tur: turBul(e.tur), kisi: { kod: kisi.kod, ad: kisi.ad }, belgeler: belgeleri(kisi.kod), acikZimmetler: haric ? acikZimmetler().filter((z) => z.id !== haric) : acikZimmetler(), cevaplar, simdi: simdi(), egitimSartlari: acikEgitimSartlari(kisi.kod), gecis: gecisKapisi() });
  }

  /** Aynı teslimin yeniden gönderilmesi sayılan süre: PIN'i yeniden girip denemeye yeter, vardiya içi yeni teslimle karışmaz. */
  const TEKRAR_MS = 10 * 60_000;
  /** Teslim yanıtı: ilk gönderimde ve tekrarında aynı (vardiya sonu ve belge uyarıları teslim anına göre). */
  function teslimYaniti({ id, alis }, kisi, e, gecisEksik) {
    // Belgesi yakında dolacak operatöre tek satır uyarı (teslimi durdurmaz; 18 Aralık 2026 kararı)
    const yb = yaklasanBelge(turBul(e.tur), belgeleri(kisi.kod), alis);
    const yUyari = yb ? (yb.kalanGun === 0 ? __('{0} bugün doluyor; amirine söyle.', [yb.ad]) : __('{0} {1} gün sonra doluyor; amirine söyle.', [yb.ad, yb.kalanGun])) : null;
    // uyarilar: her biri ayrı satır (arayüz her cümleyi katalogdan çevirir); uyari: hepsi tek metinde (eski istemciler)
    const uyarilar = [gecisEksik ? gecisUyarisi(gecisEksik) : null, yUyari].filter(Boolean);
    return { tamam: true, id, ekipman: e.kod, ad: kisi.ad, alis, vardiyaBitis: vardiyaOf(alis).bit, uyari: uyarilar.join(' ') || null, uyarilar, gecis: gecisEksik || null };
  }

  const api = {
    katalog() {
      return {
        demo,
        turler: TURLER, belgeTurleri, ayarlar: AYARLAR, vardiyalar: VARDIYALAR,
        kapilar: KAPI_ADLARI, iadeDurumlari: IADE_DURUMLARI, ekipmanDurumlari: EKIPMAN_DURUMLARI, sahneler: SAHNELER, egitimSebepleri: EGITIM_SEBEPLERI, imzaTurleri: IMZA_TURLERI,
        roller: Object.fromEntries(Object.entries(ROLLER).map(([k, v]) => [k, v.ad])),
        // Kişi listesi dışarı verilmez: kiosk sicil + PIN ister. Demoda üç örnek çalışanın sicil ve PIN'i yazılır.
        demoKimlikler: demo ? DEMO_KIMLIKLER.map((d) => { const k = KISILER.find((x) => x.kod === d.kisi); return { ad: k.ad, sicil: k.sicil, pin: demoPin(k.sicil), not: d.not }; }) : [],
      };
    },

    /** Kiosk ekipman ızgarası (QR okutmanın demo karşılığı). */
    kiosk(tam) {
      const acik = acikHaritasi();
      return { ekipmanlar: store.all('SELECT * FROM ekipman ORDER BY tur, kod').map((e) => ekipmanKarti(e, tam, acik.get(e.kod) ?? null)) };
    },
    ekipman(kod, tam) { return ekipmanKarti(ekipmanAl(kod), tam); },

    /** Teslimden önce ilk üç kapı (kontrol listesi sorulmadan). Takılırsa engel yazılır: amir "kim neden alamadı" görür. */
    teslimOn(kisiKod, ekipKod) {
      const kisi = kisiAl(kisiKod), e = ekipmanAl(ekipKod);
      const s = kapilar(kisi, e, null);
      // "Zaten sende" engel değildir: amirin "kim neden alamadı" listesine yazılmaz
      if (!s.gecti && acikZimmet(e.kod)?.kisi !== kisi.kod) store.islem(() => engelYaz(kisi.kod, e.kod, s.kapi, s.neden, simdi()));
      return { ...s, ekipman: e.kod, kisi: kisi.kod, ad: kisi.ad, liste: turBul(e.tur).liste };
    },

    /** Teslim: dört kapı. 4. kapıda "hayır" varsa ekipman kullanım dışına alınır (kimse almasın) ve amire düşer. */
    teslimAl(kisiKod, g) {
      const kisi = kisiAl(kisiKod), e = ekipmanAl(g.ekipman);
      const tur = turBul(e.tur);
      if (tur.kalici) throw new KuralHatasi(__('Tablet vardiyalık verilmez; kalıcı zimmeti depo yöneticisi tutanakla verir.'), { durum: 409, kod: 'kalici' });
      const cevaplar = {};
      for (const m of tur.liste) if (typeof g.cevaplar?.[m] === 'boolean') cevaplar[m] = g.cevaplar[m];
      const an = simdi();
      return store.islem(() => {
        // Yanıtı kaybolan ya da iki kez basılan teslim (24 Aralık 2026): ekipman kişinin üzerindeyken ekran "teslim edilmedi" diyor,
        // amirin listesine engel düşüyordu. Kişinin az önceki kendi teslimi aynen döner, ikinci kayıt yazılmaz.
        const var_ = acikZimmet(e.kod);
        const kendi = var_ && var_.kisi === kisi.kod && !var_.kalici;
        if (kendi && an - var_.alis < TEKRAR_MS && !Object.values(cevaplar).includes(false)) {
          return { ...teslimYaniti(var_, kisi, e, kapilar(kisi, e, cevaplar, { haric: var_.id }).gecisEksik), tekrar: true };
        }
        const s = kapilar(kisi, e, cevaplar);
        if (!s.gecti) {
          if (!s.eksik && !kendi) engelYaz(kisi.kod, e.kod, s.kapi, s.neden, an);
          if (s.kapi === 4 && s.hayirlar?.length) {
            const not = __('Vardiya başı kontrolde hayır: {0}', [s.hayirlar.join('; ')]);
            durumYaz(e.kod, 'kullanim_disi', metin(not));
            store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, ?, ?, ?)', an, e.kod, 'kullanim_disi', metin(not), kisi.kod);
            store.denetim(kisi.kod, 'kullanim_disi', e.kod, { neden: 'kontrol_listesi', maddeler: s.hayirlar.join('; ') }, an);
          }
          return { tamam: false, kapi: s.kapi, kapiAd: KAPI_ADLARI[s.kapi], neden: s.neden, hayirlar: s.hayirlar || [] };
        }
        const id = store.sonrakiId('zimmet', 'Z-', 5);
        store.run('INSERT INTO zimmet (id, ekipman, kisi, alis, kalici) VALUES (?, ?, ?, ?, 0)', id, e.kod, kisi.kod, an);
        for (const m of tur.liste) store.run('INSERT INTO kontrol_cevabi (zimmet, madde, cevap) VALUES (?, ?, 1)', id, m);
        store.denetim(kisi.kod, 'teslim', e.kod, { zimmet: id }, an);
        // Geçiş süresinde sağlık raporu eksik ya da dolmuş: teslim oldu, uyarı çıkar ve denetim kaydına yazılır
        if (s.gecisEksik) store.denetim(kisi.kod, 'gecis_teslim', e.kod, { zimmet: id, belge: s.gecisEksik.tur, durum: s.gecisEksik.durum, kalanGun: s.gecisEksik.kalanGun }, an);
        return teslimYaniti({ id, alis: an }, kisi, e, s.gecisEksik);
      });
    },

    /**
     * İade. Elinde olan iade eder; amir başkası adına iade alabilir (vardiya bitti, çalışan çıktı).
     * Hasarlı ya da eksik parça: ekipman kullanım dışına geçer; geri açmak amirin işidir.
     */
    iade(kisiKod, oturumRol, g) {
      const kisi = kisiAl(kisiKod), e = ekipmanAl(g.ekipman);
      const z = acikZimmet(e.kod);
      if (!z) throw new KuralHatasi(__('{0} kimsenin üzerinde görünmüyor; zaten iade edilmiş.', [e.kod]), { durum: 409, kod: 'acik_yok' });
      const adina = z.kisi !== kisi.kod;
      if (adina && !ROLLER[oturumRol]?.yetki.includes('adina_iade')) throw new KuralHatasi(ROLLER[kisi.rol]?.yetki.includes('adina_iade') ? __('{0} senin üzerinde değil. Başkası adına iadeyi Vardiya ekranından alırsın.', [e.kod]) : __('{0} senin üzerinde değil.', [e.kod]), { durum: 403, kod: 'baskasinda' });
      // İade ekranda görülen zimmete bağlıdır: amirin açık kalan formu, ekipmanı o arada devralan başka kişinin adına hasar
      // yazıyordu (1 Ocak 2027). Numara gelmezse (eski ekran, doğrudan istek) eskisi gibi açık zimmet kapanır.
      if (g.zimmet != null && String(g.zimmet) !== z.id) throw new KuralHatasi(adina ? __('{0} bu ekran açıkken el değiştirdi: şimdi {1} üzerinde. İade yazılmadı; sayfayı yenileyip yeniden bak.', [e.kod, kisiAdi(z.kisi)]) : __('{0} bu ekran açıkken yeniden teslim edildi: şimdi senin üzerinde. İade yazılmadı; sayfayı yenileyip yeniden dene.', [e.kod]), { durum: 409, kod: 'el_degisti' });
      if (z.kalici && !ROLLER[oturumRol]?.yetki.includes('kalici')) throw new KuralHatasi(__('Kalıcı zimmetin iadesini depo yöneticisi tutanakla alır.'), { durum: 403, kod: 'kalici' });
      const durum = String(g.durum || 'saglam');
      const not = metin(g.not, 400);
      const sonuc = iadeSonucu(durum, not);
      const an = simdi();
      const sahneler = Array.isArray(g.fotolar) ? g.fotolar.slice(0, 3).map(String) : [];
      // Başkası adına hasarlı/eksik iade (karar 19 Aralık 2026, B): hasar kişinin haberi olmadan sorumluluğuna yazılmasın diye
      // not ve en az bir fotoğraf zorunlu; kişi kendi ekranında (Benim) "senin adına … iade alındı" satırını görür.
      const kanitli = adina && durum !== 'saglam';
      return store.islem(() => {
        store.run('UPDATE zimmet SET iade = ?, iade_durumu = ?, iade_notu = ?, iade_eden = ? WHERE id = ?', an, durum, not || null, kisi.kod, z.id);
        if (sonuc.olay) {
          store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, ?, ?, ?, ?)', an, e.kod, sonuc.olay, not, kisi.kod, z.id);
          durumYaz(e.kod, 'kullanim_disi', not);
          store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, ?, ?, ?, ?)', an + 1, e.kod, 'kullanim_disi', __('{0} iade: otomatik kullanım dışı.', [IADE_DURUMLARI[durum]]), 'sistem', z.id);
        }
        const eklenen = fotoBagla(sahneler, z.id, an, kisi.kod);
        if (kanitli && !eklenen) throw new KuralHatasi(__('Başkası adına hasarlı ya da eksik iadede en az bir fotoğraf zorunlu: kişi neyin kendi adına yazıldığını görecek.'), { kod: 'foto_gerekli' });
        store.denetim(kisi.kod, adina ? 'adina_iade' : 'iade', e.kod, { zimmet: z.id, durum, sahibi: adina ? z.kisi : undefined }, an);
        return { tamam: true, zimmet: z.id, ekipman: e.kod, durum, durumAd: IADE_DURUMLARI[durum], kullanimDisi: !!sonuc.olay, sure: an - z.alis, sahibi: adina ? kisiAdi(z.kisi) : null };
      });
    },

    /**
     * Vardiya değişince açık araç zimmetinde vardiya başı kontrol listesi yeniden doldurulur (18 Aralık 2026 kararı).
     * Yalnız aracı üzerinde tutan kişi doldurur (sicil + PIN). Hepsi evet: zimmet bu vardiya için yeniden "kontrollü" olur.
     * Bir madde hayır: ekipman kullanım dışına geçer (amire düşer), zimmet açık kalır; operatör aracı hasarlı olarak iade eder.
     */
    listeYenile(kisiKod, g) {
      const kisi = kisiAl(kisiKod), e = ekipmanAl(g.ekipman), tur = turBul(e.tur);
      const z = acikZimmet(e.kod);
      if (!z || z.kisi !== kisi.kod) throw new KuralHatasi(__('{0} senin üzerinde değil.', [e.kod]), { durum: 403, kod: 'baskasinda' });
      if (!bekliyor(z, tur)) throw new KuralHatasi(__('{0} için bu vardiyada kontrol listesi zaten dolduruldu.', [e.kod]), { durum: 409, kod: 'liste_tamam' });
      const cevaplar = {};
      for (const m of tur.liste) if (typeof g.cevaplar?.[m] === 'boolean') cevaplar[m] = g.cevaplar[m];
      if (tur.liste.some((m) => !(m in cevaplar))) throw new KuralHatasi(__('Kontrol listesindeki her maddeyi cevapla.'), { kod: 'eksik' });
      const hayirlar = tur.liste.filter((m) => cevaplar[m] !== true);
      const an = simdi();
      return store.islem(() => {
        for (const m of tur.liste) store.run('INSERT INTO kontrol_cevabi (zimmet, madde, cevap, tarih) VALUES (?, ?, ?, ?)', z.id, m, cevaplar[m] ? 1 : 0, an);
        if (hayirlar.length) {
          const not = __('Vardiya başı kontrolde hayır: {0}', [hayirlar.join('; ')]);
          durumYaz(e.kod, 'kullanim_disi', metin(not));
          store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, ?, ?, ?, ?)', an, e.kod, 'kullanim_disi', metin(not), kisi.kod, z.id);
          store.denetim(kisi.kod, 'kullanim_disi', e.kod, { neden: 'kontrol_listesi', zimmet: z.id, maddeler: hayirlar.join('; ') }, an);
          return { tamam: false, ekipman: e.kod, zimmet: z.id, hayirlar, kullanimDisi: true, neden: __('Kontrolde hayır denen madde: {0}. Ekipman kullanım dışına alındı, amire bildirildi; kullanma, hasarlı olarak iade et.', [hayirlar.map((m) => `"${m}"`).join(', ')]) };
        }
        store.run('UPDATE zimmet SET liste_tarihi = ? WHERE id = ?', an, z.id);
        store.denetim(kisi.kod, 'liste_yenilendi', e.kod, { zimmet: z.id }, an);
        return { tamam: true, ekipman: e.kod, zimmet: z.id, ad: kisi.ad, vardiyaBitis: vardiyaOf(an).bit };
      });
    },

    /** Çalışanın kendi ekranı: üzerindekiler, belgeleri, son hareketleri (yalnız kendisi). */
    benim(kisiKod) {
      const kisi = kisiAl(kisiKod), an = simdi();
      const acik = store.all('SELECT z.id, z.ekipman, z.alis, z.kalici, z.tutanak, z.iade, z.liste_tarihi, e.ad, e.tur FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE z.kisi = ? AND z.iade IS NULL ORDER BY z.alis', kisi.kod)
        .map(({ liste_tarihi, ...z }) => ({ ...z, kalici: !!z.kalici, kayip: kayipSuphesi(z, an), turAd: turBul(z.tur).ad, listeBekliyor: bekliyor({ ...z, liste_tarihi }, turBul(z.tur)) }));
      const gecerli = new Map(belgeleri(kisi.kod).map((s) => [s.tur, s]));
      const belgeler = belgeTurleri.map((b) => {
        const s = gecerli.get(b.kod);
        return { tur: b.kod, ad: b.ad, bitis: s?.bitis ?? null, ...belgeDurumu(s, an) };
      });
      const son = store.all('SELECT z.id, z.ekipman, z.alis, z.iade, z.iade_durumu FROM zimmet z WHERE z.kisi = ? AND z.iade IS NOT NULL ORDER BY z.alis DESC LIMIT 10', kisi.kod)
        .map((z) => ({ ...z, durumAd: kapanisAd(z.iade_durumu) }));
      // Başkasının (amir) bu kişi adına hasarlı, eksik ya da kayıp kapattığı zimmetler, son 30 gün: kişi haberdar olsun, itiraz edebilsin.
      const adinaKapanan = store.all(`SELECT z.id, z.ekipman, z.iade, z.iade_durumu, z.iade_notu, z.iade_eden, (SELECT count(*) FROM fotograf f WHERE f.sahip_tur = 'zimmet' AND f.sahip_id = z.id) AS foto
        FROM zimmet z WHERE z.kisi = ? AND z.iade >= ? AND z.iade_eden IS NOT NULL AND z.iade_eden != z.kisi AND z.iade_durumu IN ('hasarli', 'eksik', 'kayip') ORDER BY z.iade DESC LIMIT 20`, kisi.kod, an - 30 * GUN)
        .map((z) => ({ id: z.id, ekipman: z.ekipman, tarih: z.iade, durum: z.iade_durumu, durumAd: kapanisAd(z.iade_durumu), not: z.iade_notu, kim: kisiAdi(z.iade_eden), foto: z.foto }));
      return { kisi: { kod: kisi.kod, ad: kisi.ad, sicil: kisi.sicil, vardiya: kisi.vardiya }, acik, belgeler, son, adinaKapanan, vardiya: vardiyaOf(an) };
    },

    /** Vardiya amirinin ekranı: şu an sahada ne var, ne eksik, kim neden alamadı. */
    vardiya(oturum) {
      yetki(oturum, 'vardiya');
      const an = simdi(), v = vardiyaOf(an), kapsam = kisiKapsami(oturum), gecis = saglikGecisi(), sonB = belgeHaritasi();
      // Geçiş süresinde sağlık raporu eksik ya da dolmuş kişi (kişi satırıdır: amir yalnız kendi vardiyası için görür)
      const gecisEksigi = (kisi) => {
        if (!gecis.aktif) return null;
        const d = belgeDurumu(sonB(kisi, gecis.belge), an);
        return d.durum === 'yok' || d.durum === 'doldu' ? { durum: d.durum, kalanGun: gecis.kalanGun } : null;
      };
      // Açık zimmetler ekipman listesidir (herkese açık). vardiyaDisi: kişi kendi vardiyası dışında almış (fazla mesai olabilir;
      // engellenmez, amire işaretlenir). listeBekliyor: araç vardiya değişiminde yeniden kontrol listesi bekliyor.
      const acik = store.all(`SELECT z.id, z.ekipman, z.kisi, z.alis, z.kalici, z.liste_tarihi, e.tur, e.ad AS ekipmanAd, k.ad, k.rol AS kisiRol, k.vardiya AS kisiVardiya FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman JOIN kisi k ON k.kod = z.kisi
        WHERE z.iade IS NULL AND z.kalici = 0 ORDER BY z.alis`).map(({ liste_tarihi, kisiRol, kisiVardiya, ...z }) => ({ ...z, turAd: turBul(z.tur).ad, kayip: kayipSuphesi(z, an), grup: kayipSuphesi(z, an) ? 'kayip' : z.alis >= v.bas ? 'bu' : 'onceki',
          listeBekliyor: bekliyor({ ...z, liste_tarihi }, turBul(z.tur)), vardiyaDisi: kisiRol === 'calisan' && Number.isInteger(kisiVardiya) && vardiyaOf(z.alis).no !== kisiVardiya,
          saglikGecis: turBelgeleri(turBul(z.tur)).includes(gecis.belge) && kapsamda(kapsam, kisiVardiya) ? gecisEksigi(z.kisi) : null }));
      const engeller = store.all('SELECT g.*, k.ad, k.vardiya AS kisiVardiya FROM engel g JOIN kisi k ON k.kod = g.kisi WHERE g.tarih > ? ORDER BY g.tarih DESC', an - GUN)
        .filter((g) => kapsamda(kapsam, g.kisiVardiya)).map(({ kisiVardiya, ...g }) => g);
      const kullanimDisi = store.all("SELECT * FROM ekipman WHERE durum != 'uygun' ORDER BY kod").map((e) => {
        const o = store.get("SELECT tarih, tur, not_metni, kim FROM olay WHERE ekipman = ? AND tur IN ('kullanim_disi', 'kayip', 'hasar', 'eksik') ORDER BY tarih DESC LIMIT 1", e.kod);
        const sayimda = e.durum === 'kayip' ? store.get("SELECT tarih FROM olay WHERE ekipman = ? AND tur = 'sayim_kayip' AND tarih >= ? ORDER BY tarih DESC LIMIT 1", e.kod, o?.tarih ?? 0) : null;
        return { kod: e.kod, ad: e.ad, durum: e.durum, durumAd: EKIPMAN_DURUMLARI[e.durum], sayimda: sayimda?.tarih ?? null, not: e.durum_notu, isgBekliyor: isgBekliyor(e), tarih: o?.tarih ?? null, kim: o ? kisiAdi(o.kim) : null };
      });
      const belgeUyari = [];
      for (const k of store.all("SELECT kod, ad, vardiya FROM kisi WHERE aktif = 1 AND rol = 'calisan' ORDER BY ad").filter((k) => kapsamda(kapsam, k.vardiya))) {
        for (const b of belgeTurleri) {
          const s = sonB(k.kod, b.kod);
          // Geçiş süresinde: forklift operatör belgesi olup sağlık raporu hiç girilmemiş kişi de listelenir ("eksik, geçiş: X gün")
          const gecisli = gecis.aktif && b.kod === gecis.belge;
          if (!s) {
            if (gecisli && sonB(k.kod, 'forklift')) belgeUyari.push({ kisi: k.kod, ad: k.ad, vardiya: k.vardiya, tur: b.kod, belgeAd: b.ad, bitis: null, durum: 'yok', kalanGun: null, gecisKalanGun: gecis.kalanGun });
            continue;
          }
          const d = belgeDurumu(s, an);
          if (d.durum === 'doldu' && d.kalanGun < -90 && !gecisli) continue; // çok eski dolmuşlar listeyi kalabalıklaştırmasın (belgeler sayfasında var)
          if (d.durum === 'doldu' || d.durum === 'yaklasiyor') belgeUyari.push({ kisi: k.kod, ad: k.ad, vardiya: k.vardiya, tur: b.kod, belgeAd: b.ad, bitis: s.bitis, ...d, ...(gecisli && d.durum === 'doldu' ? { gecisKalanGun: gecis.kalanGun } : {}) });
        }
      }
      const kontrolUyari = store.all('SELECT * FROM ekipman ORDER BY kod').map((e) => ({ kod: e.kod, ad: e.ad, ...kontrolu(e) }))
        .filter((k) => ['gecti', 'yok', 'uygunsuz', 'yaklasiyor'].includes(k.durum));
      // PIN kilidi (karar 19 Aralık 2026, B): yanlış PIN'le kilitlenen sicil amirin listesine düşer, amir açar. Kişi satırıdır:
      // amir yalnız kendi vardiyasını görür. Sicil numarası verilmez (PIN'in yarısıdır); ad ve kalan dakika yeter.
      const pinKilitleri = store.all(`SELECT k.kod, k.ad, k.vardiya, d.son FROM pin_deneme d JOIN kisi k ON k.sicil = d.sicil AND k.aktif = 1
        WHERE d.sayi >= ? AND d.son > ? ORDER BY d.son DESC`, AYARLAR.pinDeneme, an - AYARLAR.pinKilitDk * 60_000)
        .filter((k) => kapsamda(kapsam, k.vardiya)).map((k) => {
          // Amirin günlük açma hakkı (ek karar 19 Aralık 2026): kişi başına günde 2; dolunca satırda "yönetici açar" yazar.
          const bugun = bugunAcilan(k.kod, an);
          return { kisi: k.kod, ad: k.ad, vardiya: k.vardiya, tarih: k.son, kalanDk: Math.max(1, Math.ceil((AYARLAR.pinKilitDk * 60_000 - (an - k.son)) / 60_000)),
            bugunAcilan: bugun, ...(oturum.rol === 'amir' ? { amirAcabilir: bugun < AYARLAR.pinAmirGunluk } : {}) };
        });
      const say = (g) => acik.filter((z) => z.grup === g).length;
      return { vardiya: v, kapsam: kapsamBilgisi(kapsam), acik, engeller, kullanimDisi, pinKilitleri, belgeUyari: belgeUyari.sort((a, b) => (a.kalanGun ?? -1e9) - (b.kalanGun ?? -1e9)), kontrolUyari, saglikGecisi: gecis,
        ozet: { bu: say('bu'), onceki: say('onceki'), kayip: say('kayip'), engel: engeller.length, listeBekliyor: acik.filter((z) => z.listeBekliyor).length, saglikGecis: belgeUyari.filter((b) => b.gecisKalanGun != null).length, vardiyaDisi: acik.filter((z) => z.vardiyaDisi).length, kullanimDisi: kullanimDisi.filter((e) => e.durum !== 'kayip').length, kayipEkipman: kullanimDisi.filter((e) => e.durum === 'kayip').length, pinKilit: pinKilitleri.length } };
    },

    /**
     * Amir PIN kilidini açar: yalnız kapsamındaki (kendi vardiyası; yönetici hepsi) kilitli kişinin. Denetime yazılır.
     * Ek karar (19 Aralık 2026): amir bir kişinin kilidini Türkiye gününde en çok 2 kez açar; üçüncüsünü yönetici açar.
     * "Kilitle–aç" döngüsüyle bir çalışanın PIN'ini tahmin etmek böylece günde (2 + 1) × 5 = 15 denemeyle sınırlanır.
     * Sayım kişi başınadır ve o günün BÜTÜN açılışlarını sayar (yönetici açtıysa da): amir hakkı yeniden dolmaz.
     */
    pinKilidiAc(oturum, kisiKod) {
      yetki(oturum, 'vardiya');
      const kisi = store.get('SELECT kod, ad, sicil, vardiya FROM kisi WHERE kod = ? AND aktif = 1', String(kisiKod || ''));
      if (!kisi || !kapsamda(kisiKapsami(oturum), kisi.vardiya)) throw new KuralHatasi(__('Kişi bulunamadı.'), { durum: 404 });
      const an = simdi();
      const d = store.get('SELECT sayi, son FROM pin_deneme WHERE sicil = ?', kisi.sicil);
      if (!d || d.sayi < AYARLAR.pinDeneme || an - d.son >= AYARLAR.pinKilitDk * 60_000) throw new KuralHatasi(__('{0} için PIN kilidi yok.', [kisi.ad]), { durum: 409, kod: 'kilit_yok' });
      return store.islem(() => {
        const bugun = bugunAcilan(kisi.kod, an);
        if (oturum.rol === 'amir' && bugun >= AYARLAR.pinAmirGunluk) {
          throw new KuralHatasi(__('{0} için PIN kilidi bugün {1} kez açıldı; üçüncüsünü depo yöneticisi açar. Kilit {2} dakika sonra kendiliğinden de açılır.', [kisi.ad, bugun, Math.max(1, Math.ceil((AYARLAR.pinKilitDk * 60_000 - (an - d.son)) / 60_000))]), { durum: 403, kod: 'gunluk_sinir' });
        }
        store.run('DELETE FROM pin_deneme WHERE sicil = ?', kisi.sicil);
        store.denetim(oturum.kisi, 'pin_kilit_acildi', kisi.kod, { deneme: d.sayi, bugun: bugun + 1 }, an);
        return { tamam: true, kisi: kisi.kod, ad: kisi.ad };
      });
    },

    /** Sayım listesi: bölge bölge, orada durması gereken vardiyalık ekipman ve şu an kimde olduğu; son sayım. */
    sayimListesi(oturum) {
      yetki(oturum, 'sayim');
      const an = simdi();
      const acik = new Map(store.all('SELECT z.ekipman, z.alis, k.ad FROM zimmet z JOIN kisi k ON k.kod = z.kisi WHERE z.iade IS NULL').map((z) => [z.ekipman, z]));
      const bolgeler = new Map();
      for (const e of store.all('SELECT * FROM ekipman ORDER BY kod')) {
        if (turBul(e.tur).kalici || !e.bolge) continue;
        if (!bolgeler.has(e.bolge)) {
          const son = store.get('SELECT * FROM sayim WHERE bolge = ? ORDER BY tarih DESC LIMIT 1', e.bolge);
          bolgeler.set(e.bolge, { bolge: e.bolge, ekipmanlar: [], sonSayim: son ? { tarih: son.tarih, kim: kisiAdi(son.kim), eksik: JSON.parse(son.eksik), fazla: JSON.parse(son.fazla), saatOnce: Math.round((an - son.tarih) / SAAT) } : null });
        }
        const z = acik.get(e.kod);
        bolgeler.get(e.bolge).ekipmanlar.push({ kod: e.kod, ad: e.ad, tur: e.tur, turAd: turBul(e.tur).ad, durum: e.durum, kimde: z ? { ad: z.ad, alis: z.alis } : null });
      }
      // Bölge sırası katalogdaki gibi: önce sık kaybolan küçük ekipmanın dolabı (terminal, telsiz)
      const sira = [...new Set(EKIPMANLAR.map((e) => e.bolge))];
      return { bolgeler: [...bolgeler.values()].sort((a, b) => (sira.indexOf(a.bolge) + 1 || 99) - (sira.indexOf(b.bolge) + 1 || 99)) };
    },

    /** Sayımı kaydeder: bulunan kodlar ile sistemin beklediği karşılaştırılır; eksik ve fazla ekipmanın geçmişine yazılır. */
    sayimKaydet(oturum, g) {
      yetki(oturum, 'sayim');
      const an = simdi();
      const bolge = String(g.bolge || '');
      const bolgedeki = store.all('SELECT kod, tur, durum FROM ekipman WHERE bolge = ? ORDER BY kod', bolge).filter((e) => !turBul(e.tur).kalici);
      if (!bolgedeki.length) throw new KuralHatasi(__('Sayılacak bölge bulunamadı.'), { durum: 404, kod: 'yok' });
      if (!Array.isArray(g.bulunan) || g.bulunan.length > 5000) throw new KuralHatasi(__('Bulunan ekipman listesi gerekli.'));
      const gecerli = new Set(bolgedeki.map((e) => e.kod));
      const bulunan = new Set(g.bulunan.map(String).filter((k) => gecerli.has(k)));
      const acik = new Set(store.all('SELECT ekipman FROM zimmet WHERE iade IS NULL').map((z) => z.ekipman));
      const sonuc = sayimKarsilastir({ bolgedeki, acik, bulunan });
      const sonKimde = (kod) => store.get("SELECT z.iade, k.ad FROM zimmet z JOIN kisi k ON k.kod = z.kisi WHERE z.ekipman = ? AND z.iade IS NOT NULL AND z.iade_durumu IS NOT 'kayip' ORDER BY z.iade DESC LIMIT 1", kod);
      const kimde = (kod) => store.get('SELECT z.id, z.alis, k.ad FROM zimmet z JOIN kisi k ON k.kod = z.kisi WHERE z.ekipman = ? AND z.iade IS NULL', kod);
      const eksik = sonuc.eksik.map((kod) => { const s = sonKimde(kod); return { kod, sonIade: s?.iade ?? null, sonKimde: s?.ad ?? null }; });
      const fazla = sonuc.fazla.map((kod) => { const z = kimde(kod); return { kod, zimmet: z.id, kimde: z.ad, alis: z.alis }; });
      return store.islem(() => {
        const id = store.sonrakiId('sayim', 'S-', 4);
        store.run('INSERT INTO sayim (id, tarih, kim, bolge, beklenen, bulunan, eksik, fazla) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          id, an, oturum.kisi, bolge, sonuc.beklenen, sonuc.bulunan, JSON.stringify(sonuc.eksik), JSON.stringify(sonuc.fazla));
        for (const x of eksik) store.run("INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, 'sayim_eksik', ?, ?)", an, x.kod,
          __('{0}: {1} sayımında yoktu{2}.', [id, bolge, x.sonKimde ? (' ' + __('(son iade: {0})', [x.sonKimde])) : '']), oturum.kisi);
        for (const x of fazla) store.run("INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, 'sayim_fazla', ?, ?, ?)", an, x.kod,
          __('{0}: {1} sayımında yerindeydi ama {2} üzerinde görünüyor; iade alınmamış.', [id, bolge, x.kimde]), oturum.kisi, x.zimmet);
        for (const kod of sonuc.kayipBulunan) store.run("INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, 'sayim_kayip', ?, ?)", an, kod,
          __('{0}: kayıp işaretliydi, {1} sayımında yerinde bulundu.', [id, bolge]), oturum.kisi);
        store.denetim(oturum.kisi, 'sayim', id, { bolge, beklenen: sonuc.beklenen, eksik: sonuc.eksik, fazla: sonuc.fazla, ...(sonuc.kayipBulunan.length ? { kayipBulunan: sonuc.kayipBulunan } : {}) }, an);
        return { id, bolge, beklenen: sonuc.beklenen, bulunan: sonuc.bulunan, eksik, fazla, kayipBulunan: sonuc.kayipBulunan, tamam: sonuc.tamam };
      });
    },

    envanter(oturum) {
      yetki(oturum, 'oku');
      const an = simdi();
      const hasar = new Map(store.all("SELECT ekipman, count(*) n FROM olay WHERE tur IN ('hasar', 'eksik') AND tarih > ? GROUP BY ekipman", an - 60 * GUN).map((r) => [r.ekipman, r.n]));
      const acik = acikHaritasi();
      return { ekipmanlar: store.all('SELECT * FROM ekipman ORDER BY tur, kod').map((e) => ({ ...ekipmanKarti(e, true, acik.get(e.kod) ?? null), hasar60: hasar.get(e.kod) || 0 })) };
    },

    /** Ekipmanın geçmişi: hareketler, olaylar, fotoğraflar. Sicil ekipmana bağlıdır, kişiye değil. */
    ekipmanDetay(oturum, kod) {
      yetki(oturum, 'oku');
      const e = ekipmanAl(kod), an = simdi();
      const hareketler = store.all('SELECT z.*, k.ad FROM zimmet z JOIN kisi k ON k.kod = z.kisi WHERE z.ekipman = ? ORDER BY z.alis DESC LIMIT 40', e.kod)
        .map((z) => ({ id: z.id, kisi: z.kisi, ad: z.ad, alis: z.alis, iade: z.iade, durum: z.iade_durumu, durumAd: kapanisAd(z.iade_durumu), not: z.iade_notu, teslimNotu: z.teslim_notu, iadeEden: z.iade_eden && z.iade_eden !== z.kisi ? kisiAdi(z.iade_eden) : null, kalici: !!z.kalici, tutanak: z.tutanak, fotolar: fotolar('zimmet', z.id) }));
      // sonradan: iadeye değil ekipmana yazılmış hasar (hasarEkle); önceki zimmetli anılmaz, fotoğrafı olayın kendisindedir
      const olaylar = store.all('SELECT id, tarih, tur, not_metni AS not_, kim, zimmet FROM olay WHERE ekipman = ? ORDER BY tarih DESC', e.kod)
        .map(({ id, ...o }) => ({ ...o, not: o.not_, not_: undefined, kimAd: kisiAdi(o.kim), ...(o.tur === 'hasar' && !o.zimmet ? { sonradan: true, fotolar: fotolar('olay', String(id)) } : {}) }));
      const son30 = store.all('SELECT alis, iade FROM zimmet WHERE ekipman = ? AND kalici = 0 AND (iade IS NULL OR iade > ?)', e.kod, an - 30 * GUN);
      const saat = son30.reduce((t, z) => t + (Math.min(z.iade ?? an, an) - Math.max(z.alis, an - 30 * GUN)), 0) / SAAT;
      const bildiren = hasarBildireni(e, oturum.kisi);
      return { ...ekipmanKarti(e, true), hareketler, olaylar, hasarBildiren: bildiren ? { kisi: bildiren, ad: kisiAdi(bildiren), sen: bildiren === oturum.kisi } : null, kullanim: { teslim30: son30.length, saat30: Math.round(saat), oran: Math.round((saat / (30 * 24)) * 100) } };
    },

    /** Hasar sicili: son 60 günde hasarlı ya da eksik dönen ekipman. Kişi sıralaması yoktur (bilinçli). */
    hasarSicili(oturum) {
      yetki(oturum, 'oku');
      const an = simdi(), bas = an - 60 * GUN;
      const satirlar = store.all(`SELECT e.*,
          (SELECT count(*) FROM olay o WHERE o.ekipman = e.kod AND o.tur IN ('hasar', 'eksik') AND o.tarih > ?) AS hasar,
          (SELECT count(*) FROM zimmet z WHERE z.ekipman = e.kod AND z.alis > ?) AS teslim,
          (SELECT not_metni FROM olay o WHERE o.ekipman = e.kod AND o.tur IN ('hasar', 'eksik') ORDER BY o.tarih DESC LIMIT 1) AS sonNot,
          (SELECT max(tarih) FROM olay o WHERE o.ekipman = e.kod AND o.tur IN ('hasar', 'eksik')) AS sonTarih,
          (SELECT max(tarih) FROM olay o WHERE o.ekipman = e.kod AND o.tur = 'geri_acildi') AS acilis
        FROM ekipman e`, bas, bas).filter((r) => r.hasar > 0).sort((a, b) => b.hasar - a.hasar || b.sonTarih - a.sonTarih)
        .map((r) => ({ kod: r.kod, ad: r.ad, tur: r.tur, durum: r.durum, hasar: r.hasar, teslim: r.teslim, sonNot: r.sonNot, sonTarih: r.sonTarih, onarim: r.acilis > r.sonTarih ? r.acilis : null,
          turAd: turBul(r.tur).ad, ...(({ gorunen, gorunenAd }) => ({ gorunen, durumAd: gorunenAd }))(ekipmanKarti(r, false)), oran: r.teslim ? Math.round((r.hasar / r.teslim) * 1000) / 10 : null }));
      const turler = TURLER.map((t) => ({ tur: t.kod, ad: t.ad, hasar: satirlar.filter((r) => r.tur === t.kod).reduce((s, r) => s + r.hasar, 0) })).filter((t) => t.hasar);
      return { gun: 60, satirlar, turler };
    },

    /** Dışa aktarma (Excel'de açılan CSV): envanter ve hasar sicili. Okuma yetkisi gerekir. */
    disaEnvanter(oturum) {
      const gun = (ms) => (ms ? kurulumGunu(ms) : '');
      const gunSaat = (ms) => (ms ? kurulumYerel(ms).replace('T', ' ') : '');
      const KONTROL = { gerekmez: __('Gerekmez'), uygunsuz: __('Uygunsuz'), yok: __('Kayıt yok'), gecti: __('Süresi geçti'), yaklasiyor: __('Yaklaşıyor'), zamaninda: __('Zamanında') };
      return {
        basliklar: [__('Kod'), __('Ekipman'), __('Tür'), __('Bölge'), __('Durum'), __('Durum notu'), __('Kimde'), __('Alış'), __('Kalıcı zimmet'), __('Periyodik kontrol'), __('Son kontrol'), __('Sonraki kontrol'), __('Son 60 gün hasar/eksik')],
        satirlar: this.envanter(oturum).ekipmanlar.map((e) => [e.kod, __d(e.ad), __d(e.turAd), __d(e.bolge), __d(e.gorunenAd), __d(e.durumNotu), e.kimde?.ad ?? '', gunSaat(e.kimde?.alis), e.kimde?.kalici ? __('evet') : __('hayır'),
          KONTROL[e.kontrol.durum] ?? e.kontrol.durum, gun(e.sonKontrol), gun(e.kontrol.sonraki), e.hasar60]),
      };
    },
    disaHasar(oturum) {
      const gun = (ms) => (ms ? kurulumGunu(ms) : '');
      const h = this.hasarSicili(oturum);
      return {
        basliklar: [__('Kod'), __('Ekipman'), __('Tür'), __('Durum'), __('Hasar/eksik (son {0} gün)', [h.gun]), __('Teslim sayısı'), __('Hasar oranı (%)'), __('Son hasar'), __('Son not')],
        satirlar: h.satirlar.map((r) => [r.kod, __d(r.ad), __d(r.turAd), __d(r.durumAd), r.hasar, r.teslim, r.oran, gun(r.sonTarih), __d(r.sonNot ?? '')]),
      };
    },

    /**
     * Sonradan bulunan hasar (kullanıcı kararı, 1 Ocak 2027): ekipman el değiştirdikten sonra görülen hasar kime ait olduğu
     * bilinmeden ekipmanın siciline yazılır. Olay zimmete bağlanmaz, kaydı giren yazar. Hasarlı iadedeki kural aynen işler:
     * ekipman kullanım dışına geçer, aracı İSG uzmanı açar, kaydı giren kendisi geri açamaz. Birinin üzerindeyse zimmeti açık kalır.
     */
    hasarEkle(oturum, kod, g) {
      yetki(oturum, 'hasar_ekle');
      const e = ekipmanAl(kod), not = metin(g.not, 400), an = simdi();
      if (gorunen(not).length < 5) throw new KuralHatasi(__('Hasarı kısaca yaz (ör. "Ekranın köşesi çatlak").'));
      if (e.durum === 'kayip') throw new KuralHatasi(__('{0} kayıp işaretli; önce bulunduğunu yaz.', [e.kod]), { durum: 409 });
      const sahneler = Array.isArray(g.fotolar) ? g.fotolar.slice(0, 3).map(String) : [];
      // Yanıtı kaybolan kayıt yeniden gönderilirse ikinci hasar sayılmaz. Arada ekipman geri açıldıysa bu yeni bir hasardır.
      const sonAcilis = store.get("SELECT max(tarih) t FROM olay WHERE ekipman = ? AND tur = 'geri_acildi'", e.kod)?.t ?? 0;
      if (store.get("SELECT 1 FROM olay WHERE ekipman = ? AND tur = 'hasar' AND zimmet IS NULL AND kim = ? AND not_metni = ? AND tarih > ?", e.kod, oturum.kisi, not, Math.max(sonAcilis, an - TEKRAR_MS))) return { ...api.ekipman(e.kod, true), disariAlindi: false };
      const disariAlindi = e.durum === 'uygun';
      return store.islem(() => {
        const { lastInsertRowid } = store.run("INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, 'hasar', ?, ?)", an, e.kod, not, oturum.kisi);
        fotoBagla(sahneler, String(lastInsertRowid), an, oturum.kisi, undefined, 'olay');
        if (disariAlindi) {
          durumYaz(e.kod, 'kullanim_disi', not);
          store.run("INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, 'kullanim_disi', ?, 'sistem')", an + 1, e.kod, __('Sonradan bulunan hasar: otomatik kullanım dışı.'));
        }
        store.denetim(oturum.kisi, 'hasar_eklendi', e.kod, { not }, an);
        return { ...api.ekipman(e.kod, true), disariAlindi };
      });
    },

    /** Amir: ekipmanı kullanım dışına alır ya da geri açar; kayıp ekipman bulununca geri açılır. */
    durumDegistir(oturum, kod, g) {
      yetki(oturum, 'durum_degistir');
      const e = ekipmanAl(kod), yeni = String(g.durum || ''), not = metin(g.not, 300), an = simdi();
      if (!['uygun', 'kullanim_disi'].includes(yeni)) throw new KuralHatasi(__('Durum uygun ya da kullanım dışı olmalı (kayıp kararı açık zimmetten verilir).'));
      if (yeni === e.durum) throw new KuralHatasi(__('{0} zaten {1}.', [e.kod, EKIPMAN_DURUMLARI[yeni].toLowerCase()]));
      if (gorunen(not).length < 5) throw new KuralHatasi(__('Kısa bir gerekçe yaz (ör. "Ekran değişti, servis kontrol etti").'));
      if (yeni === 'kullanim_disi' && acikZimmet(e.kod)) throw new KuralHatasi(__('{0} şu an birinin üzerinde; önce iade alın.', [e.kod]), { durum: 409 });
      if (yeni === 'uygun') {
        const kd = kontrolu(e);
        if (e.durum === 'kayip' && (kd.durum === 'uygunsuz' || acikHasar(e.kod))) { // bulundu, ama yeni uygun kontrole ya da İSG onayına kadar verilmez
          return store.islem(() => {
            durumYaz(e.kod, 'kullanim_disi', kd.durum === 'uygunsuz' ? __('Bulundu; son periyodik kontrol uygunsuz.') : acikHasarNotu());
            store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, ?, ?, ?)', an, e.kod, 'bulundu', not, oturum.kisi);
            store.denetim(oturum.kisi, 'durum_degisti', e.kod, { onceki: 'kayip', yeni: 'kullanim_disi', not }, an);
            return api.ekipman(e.kod, true);
          });
        }
        if (kd.durum === 'uygunsuz') throw new KuralHatasi(__('{0}: son periyodik kontrol uygunsuz ({1}). Onarımdan sonra yeni bir uygun kontrol gir, sonra geri aç.', [e.kod, tarihYaz(kd.tarih)]), { durum: 409, kod: 'kontrol' });
        if (kd.durum === 'gecti' || kd.durum === 'yok') throw new KuralHatasi(__('{0}: periyodik kontrolün süresi dolmuş; önce kontrol kaydını gir.', [e.kod]), { durum: 409, kod: 'kontrol' });
      }
      if (yeni === 'uygun' && isgBekliyor(e) && !ROLLER[oturum.rol].yetki.includes('isg_onayi')) {
        throw new KuralHatasi(__('{0}: kullanım dışı aracı onarımdan sonra İSG uzmanı kontrol edip açar.', [e.kod]), { durum: 403, kod: 'isg_onayi' });
      }
      if (yeni === 'uygun' && hasarBildireni(e, oturum.kisi) === oturum.kisi) {
        throw new KuralHatasi(__('{0}: hasarı sen bildirdin; ekipmanı başka bir amir ya da depo yöneticisi geri açar.', [e.kod]), { durum: 403, kod: 'kendi_hasari' });
      }
      if (yeni === 'uygun' && e.tur === 'kemer' && e.durum === 'kullanim_disi' && g.yetkiliMuayene !== true) {
        throw new KuralHatasi(__('{0}: kullanım dışına alınan emniyet kemeri, yetkili kişi muayene edip yazılı onay vermeden yeniden kullanıma açılmaz (EN 365). Muayene yapıldıysa işaretleyin.', [e.kod]), { durum: 409, kod: 'muayene' });
      }
      const olay = yeni === 'uygun' ? (e.durum === 'kayip' ? 'bulundu' : 'geri_acildi') : 'kullanim_disi';
      return store.islem(() => {
        durumYaz(e.kod, yeni, yeni === 'uygun' ? null : not, { onarildi: e.durum === 'kullanim_disi' });
        const kayitNotu = e.tur === 'kemer' && yeni === 'uygun' && g.yetkiliMuayene === true ? __('{0} (yetkili kişi muayenesi yapıldı)', [not])
          : yeni === 'uygun' && isgBekliyor(e) ? __('{0} (İSG uzmanı onayladı)', [not]) : not;
        store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, ?, ?, ?)', an, e.kod, olay, kayitNotu, oturum.kisi);
        store.denetim(oturum.kisi, 'durum_degisti', e.kod, { onceki: e.durum, yeni, not: kayitNotu }, an);
        return api.ekipman(e.kod, true);
      });
    },

    /** Periyodik kontrol kaydı (forklift, reach, kemer). Uygunsuzsa ekipman kullanım dışına geçer. */
    kontrolKaydet(oturum, kod, g) {
      yetki(oturum, 'durum_degistir');
      const e = ekipmanAl(kod), tur = turBul(e.tur), an = simdi();
      if (!tur.periyotAy) throw new KuralHatasi(__('{0} için periyodik kontrol tutulmuyor.', [tur.ad]));
      const t = gunOku(g.tarih);
      if (!Number.isFinite(t) || gunFark(t, an) > 0 || gunFark(t, an) < -365) throw new KuralHatasi(__('Kontrol tarihi bugünden ileri ya da bir yıldan eski olamaz.'));
      const uygun = g.uygun === true, not = metin(g.not, 300);
      if (!uygun && gorunen(not).length < 5) throw new KuralHatasi(__('Uygunsuzluğu kısaca yaz.'));
      // Uygun sonuç geçerli bir rapora dayanmalı (İSG-KATİP sözleşmesi, imza türü). Uygunsuz sonuç her durumda kullanım dışına alır.
      const rapor = uygun ? kontrolRaporu(g) : null;
      const raporNo = rapor ? rapor.no : metin(g.raporNo, 40).replace(/[\u0000-\u001f\u007f]/g, ' ') || null;
      // Ekipmanın durumunu en yeni TARİHLİ kontrol belirler, en son girilen değil: eski bir kâğıdı sonradan girmek geçerli
      // kontrolü ezmez, yalnız geçmişe yazılır. Aynı güne iki kayıt girilirse sonra girilen sayılır (onarım sonrası yeniden kontrol).
      const enYeni = Math.max(e.son_kontrol ?? 0, e.son_uygunsuz ?? 0);
      const yeniMi = gunFark(t, enYeni) >= 0;
      const gecmis = yeniMi ? '' : ' ' + __('Daha yeni kontrol ({0}) geçerli kaldı.', [tarihYaz(enYeni)]);
      return store.islem(() => {
        if (uygun && yeniMi) store.run('UPDATE ekipman SET son_kontrol = ?, son_rapor = ?, son_uygunsuz = NULL, uygunsuz_rapor = NULL WHERE kod = ?', t, JSON.stringify(rapor), e.kod);
        else if (yeniMi) {
          if (acikZimmet(e.kod)) throw new KuralHatasi(__('{0} şu an birinin üzerinde; önce iade alın.', [e.kod]), { durum: 409 });
          store.run('UPDATE ekipman SET son_uygunsuz = ?, uygunsuz_rapor = ? WHERE kod = ?', t, raporNo, e.kod);
          // Kayıp ekipman kayıp kalır (uygunsuz sonuç yanında durur); bulununca kullanım dışına geçer (durumDegistir)
          if (e.durum !== 'kayip') durumYaz(e.kod, 'kullanim_disi', __('Periyodik kontrol uygunsuz: {0}', [not]));
        }
        const raporYazi = raporNo ? __(', rapor {0}', [raporNo]) : '';
        store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, ?, ?, ?)', an, e.kod, uygun || !yeniMi || e.durum === 'kayip' ? 'kontrol' : 'kullanim_disi',
          (uygun ? __('Periyodik kontrol uygun ({0}{1}, {2}). {3}', [tarihYaz(t), raporYazi, IMZA_TURLERI[rapor.imza].toLocaleLowerCase('tr'), not]).trim()
            : __('Periyodik kontrol uygunsuz: {0}', [`${not} (${tarihYaz(t)}${raporYazi})`])) + gecmis, oturum.kisi);
        store.denetim(oturum.kisi, 'kontrol_girildi', e.kod, { tarih: g.tarih, uygun, ...(raporNo ? { rapor: raporNo } : {}), ...(rapor ? { imza: rapor.imza, katip: true } : {}) }, an);
        return { ...api.ekipman(e.kod, true), yalnizGecmis: !yeniMi };
      });
    },

    /** Kayıp şüphesine amir kararı: bulundu (iade alınır) ya da kayıp (ekipman listeden düşer, olay yazılır). */
    kayipKarar(oturum, zid, g) {
      yetki(oturum, 'kayip_karar');
      if (!ZID.test(String(zid))) throw new KuralHatasi(__('Zimmet bulunamadı.'), { durum: 404 });
      const z = store.get('SELECT * FROM zimmet WHERE id = ?', zid);
      if (!z || z.iade != null) throw new KuralHatasi(__('Bu zimmet açık değil.'), { durum: 409 });
      if (z.kalici) throw new KuralHatasi(__('Kalıcı zimmet kayıp şüphesine düşmez.'), { durum: 409 });
      const karar = String(g.karar || ''), not = metin(g.not, 300), an = simdi();
      if (karar === 'bulundu') {
        if (!g.durum) throw new KuralHatasi(__('İade durumu sağlam, hasarlı ya da eksik parça olmalı.')); // sormadan "sağlam" yazılmaz
        const r = api.iade(oturum.kisi, oturum.rol, { ekipman: z.ekipman, durum: g.durum, not: g.not, fotolar: g.fotolar });
        store.islem(() => store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, ?, ?, ?, ?)', an, z.ekipman, 'bulundu', not || __('Amir iade aldı.'), oturum.kisi, z.id));
        return r;
      }
      if (karar !== 'kayip') throw new KuralHatasi(__('Karar "bulundu" ya da "kayıp" olmalı.'));
      if (gorunen(not).length < 5) throw new KuralHatasi(__('Nerede arandığını ve kime haber verildiğini kısaca yaz.'));
      const kayipFoto = Array.isArray(g.fotolar) ? g.fotolar.slice(0, 3).map(String) : [];
      return store.islem(() => {
        store.run("UPDATE zimmet SET iade = ?, iade_durumu = 'kayip', iade_notu = ?, iade_eden = ? WHERE id = ?", an, not, oturum.kisi, z.id);
        // Kayıp da kişinin adına kapanıştır (karar 19 Aralık 2026, B): arandığı yerin fotoğrafı zorunlu.
        if (z.kisi !== oturum.kisi && !fotoBagla(kayipFoto, z.id, an, oturum.kisi, (s) => s.kod === 'bos-dolap')) throw new KuralHatasi(__('Kayıp kararında arandığı yerin (boş dolap gözü, rampa) fotoğrafı zorunlu: kişi kendi adına kapanan kaydı görecek.'), { kod: 'foto_gerekli' });
        durumYaz(z.ekipman, 'kayip', not);
        store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim, zimmet) VALUES (?, ?, ?, ?, ?, ?)', an, z.ekipman, 'kayip', not, oturum.kisi, z.id);
        store.denetim(oturum.kisi, 'kayip', z.ekipman, { zimmet: z.id }, an);
        return { tamam: true, zimmet: z.id, ekipman: z.ekipman, durum: 'kayip' };
      });
    },

    /** Belge tablosu: kişi × belge türü. */
    belgeler(oturum) {
      yetki(oturum, 'oku');
      const an = simdi(), kapsam = kisiKapsami(oturum), gecis = saglikGecisi(), sonB = belgeHaritasi();
      return {
        turler: belgeTurleri, kapsam: kapsamBilgisi(kapsam), saglikGecisi: gecis,
        kisiler: store.all("SELECT kod, ad, sicil, vardiya FROM kisi WHERE aktif = 1 AND rol = 'calisan' ORDER BY vardiya, ad").filter((k) => kapsamda(kapsam, k.vardiya)).map((k) => ({
          ...k, belgeler: Object.fromEntries(belgeTurleri.map((b) => {
            const s = sonB(k.kod, b.kod), d = belgeDurumu(s, an);
            // gecisKalanGun: geçiş süresinde eksik ya da dolmuş sağlık raporu teslimi durdurmuyor (kaç gün kaldı)
            // (yalnız forklift operatör belgesi olan kişide; Vardiya ekranındaki liste ile aynı ölçüt)
            const gk = gecis.aktif && b.kod === gecis.belge && (d.durum === 'yok' || d.durum === 'doldu') && sonB(k.kod, 'forklift') ? gecis.kalanGun : null;
            return [b.kod, { bitis: s?.bitis ?? null, no: s?.belge_no ?? null, ...d, ...(gk != null ? { gecisKalanGun: gk } : {}) }];
          })),
        })),
        egitimSartlari: store.all('SELECT s.id, s.kisi, k.ad, k.vardiya AS kisiVardiya, s.sebep, s.baslangic, s.egitim FROM egitim_sarti s JOIN kisi k ON k.kod = s.kisi WHERE s.egitim IS NULL OR s.egitim > ? ORDER BY s.egitim IS NOT NULL, s.baslangic', an - 90 * GUN)
          .filter((s) => kapsamda(kapsam, s.kisiVardiya)).map(({ kisiVardiya, ...s }) => ({ ...s, sebepAd: EGITIM_SEBEPLERI[s.sebep]?.ad, egitimAd: EGITIM_SEBEPLERI[s.sebep]?.egitim })),
      };
    },

    /** İşe dönüş eğitimi şartı koyar (yönetici). Şart açıkken belge isteyen ekipman verilmez. */
    egitimSartiEkle(oturum, g) {
      yetki(oturum, 'belge');
      const kisi = kisiAl(g.kisi), an = simdi();
      if (!anahtarVar(EGITIM_SEBEPLERI, g.sebep)) throw new KuralHatasi(__('Sebep 6 aydan uzun ayrılık, iş kazası ya da meslek hastalığı olmalı.'));
      const bas = gunOku(g.baslangic, '08:00:00');
      if (!Number.isFinite(bas) || bas > an + 60 * GUN || bas < an - 365 * GUN) throw new KuralHatasi(__('İşe dönüş tarihi en çok bir yıl önce ya da iki ay sonra olabilir.'));
      if (store.get('SELECT 1 FROM egitim_sarti WHERE kisi = ? AND sebep = ? AND egitim IS NULL', kisi.kod, g.sebep)) throw new KuralHatasi(__('{0} için bu sebeple açık bir şart zaten var.', [kisi.ad]), { durum: 409 });
      return store.islem(() => {
        const r = store.run('INSERT INTO egitim_sarti (kisi, sebep, baslangic, ekleyen, tarih) VALUES (?, ?, ?, ?, ?)', kisi.kod, g.sebep, bas, oturum.kisi, an);
        store.denetim(oturum.kisi, 'egitim_sarti', kisi.kod, { sebep: g.sebep, baslangic: g.baslangic }, an);
        return { tamam: true, id: Number(r.lastInsertRowid), kisi: kisi.kod };
      });
    },

    /** Eğitim verildi: şart kapanır, 2. kapı açılır. */
    egitimVerildi(oturum, id, g) {
      yetki(oturum, 'belge');
      const s = store.get('SELECT * FROM egitim_sarti WHERE id = ?', Number(id));
      if (!s) throw new KuralHatasi(__('Şart bulunamadı.'), { durum: 404, kod: 'yok' });
      if (s.egitim != null) throw new KuralHatasi(__('Bu şart zaten kapanmış.'), { durum: 409 });
      const an = simdi();
      const t = gunOku(g.tarih);
      if (!Number.isFinite(t) || gunFark(t, an) > 0 || t < s.baslangic - 30 * GUN) throw new KuralHatasi(__('Eğitim tarihi bugünden ileri ya da işe dönüşten çok önce olamaz.'));
      return store.islem(() => {
        store.run('UPDATE egitim_sarti SET egitim = ?, kapatan = ? WHERE id = ?', t, oturum.kisi, s.id);
        store.denetim(oturum.kisi, 'egitim_verildi', s.kisi, { sebep: s.sebep, tarih: g.tarih }, an);
        return { tamam: true };
      });
    },
    belgeEkle(oturum, g) {
      yetki(oturum, 'belge');
      const kisi = kisiAl(g.kisi), tur = belgeTurleri.find((b) => b.kod === String(g.tur || '')), an = simdi();
      if (!tur) throw new KuralHatasi(__('Belge türü geçersiz.'));
      const bitis = gunOku(g.bitis, '23:59:00');
      if (!Number.isFinite(bitis)) throw new KuralHatasi(__('Bitiş tarihi geçersiz; takvimde olan bir gün yaz (YYYY-AA-GG).'));
      if (bitis <= an) throw new KuralHatasi(__('Bitiş tarihi geçmişte olamaz.'));
      if (bitis > an + 10 * 365 * GUN) throw new KuralHatasi(__('Bitiş tarihi 10 yıldan uzun olamaz.'));
      const no = metin(g.belgeNo, 40) || null;
      return store.islem(() => {
        store.run('INSERT INTO belge (kisi, tur, baslangic, bitis, belge_no, ekleyen, tarih) VALUES (?, ?, ?, ?, ?, ?, ?)', kisi.kod, tur.kod, gunBasi(an), bitis, no, oturum.kisi, an);
        store.denetim(oturum.kisi, 'belge_eklendi', kisi.kod, { tur: tur.kod, bitis: g.bitis }, an);
        return { tamam: true, kisi: kisi.kod, tur: tur.kod, bitis, ...belgeDurumu({ bitis }, an) };
      });
    },

    /**
     * Belgeyi iptal eder (yönetici, gerekçe zorunlu): yanlış girilmiş ya da geri alınmış belge. O türün iptal edilmemiş bütün kayıtları
     * birlikte düşer; yoksa son kayıt iptal edilince altındaki yanlış yıllı kayıt geri gelirdi. Doğru belge varsa yeniden girilir.
     */
    belgeIptal(oturum, g) {
      yetki(oturum, 'belge');
      const kisi = kisiAl(g.kisi), tur = belgeTurleri.find((b) => b.kod === String(g.tur || '')), an = simdi();
      if (!tur) throw new KuralHatasi(__('Belge türü geçersiz.'));
      const s = sonBelge(kisi.kod, tur.kod);
      if (!s) throw new KuralHatasi(__('{0} için iptal edilecek {1} kaydı yok.', [kisi.ad, tur.ad]), { durum: 404 });
      const gerekce = metin(g.gerekce, 200);
      if (gorunen(gerekce).length < 5) throw new KuralHatasi(__('İptal gerekçesini yaz (en az 5 karakter).'));
      return store.islem(() => {
        const n = store.run('UPDATE belge SET iptal = ?, iptal_eden = ?, iptal_gerekce = ? WHERE kisi = ? AND tur = ? AND iptal IS NULL', an, oturum.kisi, gerekce, kisi.kod, tur.kod).changes;
        store.denetim(oturum.kisi, 'belge_iptal', kisi.kod, { tur: tur.kod, bitis: tarihYaz(s.bitis), neden: gerekce, adet: Number(n) }, an);
        // Belge isteyen ekipman hâlâ üzerindeyse yönetici bilsin: iptal, elindeki aracı kendiliğinden geri almaz.
        const uzerinde = acikZimmetler().filter((z) => z.kisi === kisi.kod).map((z) => ({ kod: z.ekipman, tur: ekipmanAl(z.ekipman).tur })).filter((z) => turBelgeleri(turBul(z.tur)).includes(tur.kod)).map((z) => z.kod);
        return { tamam: true, kisi: kisi.kod, ad: kisi.ad, tur: tur.kod, uzerinde };
      });
    },

    /** Kalıcı zimmetler (tablet): kimde, hangi tutanakla. */
    kalicilar(oturum) {
      yetki(oturum, 'oku');
      const acik = store.all('SELECT z.id, z.ekipman, z.kisi, z.alis, z.tutanak, k.ad, e.ad AS ekipmanAd FROM zimmet z JOIN kisi k ON k.kod = z.kisi JOIN ekipman e ON e.kod = z.ekipman WHERE z.kalici = 1 AND z.iade IS NULL ORDER BY z.alis');
      // Amir salt okunur görür (karar 19 Aralık 2026, B: vardiyada tableti arayan amir kimde olduğunu bilmeli); zimmetleme
      // formunun verisi (boştaki tabletler, bütün kişi listesi) yalnız kalıcı zimmet yetkisi olana gider.
      if (!ROLLER[oturum.rol]?.yetki.includes('kalici')) return { acik, saltOkunur: true };
      const bosta = store.all("SELECT e.kod, e.ad, e.durum FROM ekipman e WHERE e.tur = 'tablet' AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.ekipman = e.kod AND z.iade IS NULL) ORDER BY e.kod");
      return { acik, bosta, kisiler: store.all("SELECT kod, ad, rol FROM kisi WHERE aktif = 1 ORDER BY rol, ad") };
    },
    kaliciVer(oturum, g) {
      yetki(oturum, 'kalici');
      const e = ekipmanAl(g.ekipman), kisi = kisiAl(g.kisi), an = simdi();
      if (!turBul(e.tur).kalici) throw new KuralHatasi(__('{0} vardiyalık ekipman; kalıcı zimmet yalnız tablet gibi kişiye verilen cihazlar için.', [e.kod]));
      if (e.durum !== 'uygun') throw new KuralHatasi(`${e.kod} ${EKIPMAN_DURUMLARI[e.durum].toLowerCase()}.`, { durum: 409 });
      if (acikZimmet(e.kod)) throw new KuralHatasi(__('{0} zaten zimmetli.', [e.kod]), { durum: 409 });
      const not = metin(g.not, 300) || null;
      return store.islem(() => {
        const sayac = Number(store.meta('tutanak_sayac') || 0) + 1;
        store.meta('tutanak_sayac', sayac);
        const tutanak = `ZT-${new Date(an + 3 * SAAT).getUTCFullYear()}-${String(sayac).padStart(3, '0')}`;
        const id = store.sonrakiId('zimmet', 'Z-', 5);
        store.run('INSERT INTO zimmet (id, ekipman, kisi, alis, kalici, tutanak, veren, teslim_notu) VALUES (?, ?, ?, ?, 1, ?, ?, ?)', id, e.kod, kisi.kod, an, tutanak, oturum.kisi, not);
        store.denetim(oturum.kisi, 'kalici_zimmet', e.kod, { zimmet: id, kisi: kisi.kod, tutanak }, an);
        return { tamam: true, id, tutanak };
      });
    },
    /** Yazdırılabilir zimmet tutanağı (teslim ya da iade). */
    tutanak(oturum, zid) {
      yetki(oturum, 'oku');
      if (!ZID.test(String(zid))) throw new KuralHatasi(__('Tutanak bulunamadı.'), { durum: 404 });
      const z = store.get('SELECT * FROM zimmet WHERE id = ? AND kalici = 1', zid);
      if (!z) throw new KuralHatasi(__('Tutanak bulunamadı.'), { durum: 404 });
      const e = store.get('SELECT * FROM ekipman WHERE kod = ?', z.ekipman), k = store.get('SELECT kod, ad, sicil, rol FROM kisi WHERE kod = ?', z.kisi);
      return { id: z.id, tutanak: z.tutanak, ekipman: { kod: e.kod, ad: e.ad, tur: turBul(e.tur).ad }, kisi: { ...k, rolAd: ROLLER[k.rol]?.ad }, alis: z.alis, iade: z.iade, iadeDurumu: z.iade_durumu, veren: z.veren ? kisiAdi(z.veren) : null, iadeAlan: z.iade_eden ? kisiAdi(z.iade_eden) : null, teslimNotu: z.teslim_notu, iadeNotu: z.iade_notu };
    },

    /** Depo yöneticisinin panosu: son 30 gün ve haftalık eğilim. Kişi sıralaması yok. */
    pano(oturum) {
      yetki(oturum, 'denetim');
      const an = simdi(), bas = an - 30 * GUN;
      const teslim = store.get('SELECT count(*) n FROM zimmet WHERE kalici = 0 AND alis > ?', bas).n;
      const engelKapi = Object.fromEntries([1, 2, 3, 4].map((k) => [k, store.get('SELECT count(*) n FROM engel WHERE kapi = ? AND tarih > ?', k, bas).n]));
      const hasar = store.get("SELECT count(*) n FROM olay WHERE tur IN ('hasar', 'eksik') AND tarih > ?", bas).n;
      const kayip = store.get("SELECT count(*) n FROM olay WHERE tur = 'kayip' AND tarih > ?", bas).n;
      const gecIade = store.all("SELECT alis, iade FROM zimmet WHERE kalici = 0 AND alis > ? AND iade IS NOT NULL AND iade_durumu IS NOT 'kayip'", bas).filter((z) => z.iade - z.alis > AYARLAR.kayipSaat * SAAT).length;
      // Kullanım oranı: türün ekipman-saatinin ne kadarında biri üzerindeydi (kullanım dışı ekipman da paydadadır).
      const kullanim = TURLER.filter((t) => !t.kalici).map((t) => {
        // Adet kurumun kendi ekipman listesinden (tools/ekipman.js) sayılır; katalogdaki örnek liste kurumda yoktur
        // (ön test 18 Aralık 2026: tek forklifti olan kurumda pano "8 adet" yazıp kullanımı sekizde bire bölüyordu).
        const adet = store.get('SELECT count(*) n FROM ekipman WHERE tur = ?', t.kod).n;
        if (!adet) return null;
        const zz = store.all('SELECT z.alis, z.iade FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE e.tur = ? AND z.kalici = 0 AND (z.iade IS NULL OR z.iade > ?)', t.kod, bas);
        const saat = zz.reduce((s, z) => s + (Math.min(z.iade ?? an, an) - Math.max(z.alis, bas)), 0) / SAAT;
        const say = (d) => store.get('SELECT count(*) n FROM ekipman WHERE tur = ? AND durum = ?', t.kod, d).n;
        return { tur: t.kod, ad: t.ad, adet, kullanimDisi: say('kullanim_disi'), kayip: say('kayip'), oran: Math.round((saat / (adet * 30 * 24)) * 100) };
      }).filter(Boolean);
      const hafta = [];
      for (let i = 7; i >= 0; i--) {
        const h0 = gunBasiEkle(an, -(i * 7 + 6)), h1 = gunBasiEkle(an, 1 - i * 7);
        hafta.push({ bas: h0, teslim: store.get('SELECT count(*) n FROM zimmet WHERE kalici = 0 AND alis >= ? AND alis < ?', h0, h1).n,
          engel: store.get('SELECT count(*) n FROM engel WHERE tarih >= ? AND tarih < ?', h0, h1).n,
          hasar: store.get("SELECT count(*) n FROM olay WHERE tur IN ('hasar', 'eksik') AND tarih >= ? AND tarih < ?", h0, h1).n });
      }
      const v = api.vardiya({ rol: 'yonetici', kisi: oturum.kisi });
      return { teslim, engelKapi, engel: Object.values(engelKapi).reduce((a, b) => a + b, 0), hasar, kayip, gecIade, kullanim, hafta,
        simdi: { acik: v.ozet.bu + v.ozet.onceki + v.ozet.kayip, bu: v.ozet.bu, kayip: v.ozet.kayip, kullanimDisi: v.ozet.kullanimDisi, kayipEkipman: v.ozet.kayipEkipman, belgeDoldu: v.belgeUyari.filter((b) => b.durum === 'doldu').length, belgeYaklasiyor: v.belgeUyari.filter((b) => b.durum === 'yaklasiyor').length, kontrolGecti: v.kontrolUyari.filter((k) => ['gecti', 'yok'].includes(k.durum)).length } };
    },

    denetimKaydi(oturum, q = {}) {
      yetki(oturum, 'denetim');
      const limit = Math.min(500, Math.max(1, Number(q.limit) || 150));
      return { kayitlar: store.all('SELECT * FROM denetim ORDER BY id DESC LIMIT ?', limit).map((k) => ({ ...k, ekipmanMi: !!k.nesne && !!store.get('SELECT 1 AS v FROM ekipman WHERE kod = ?', k.nesne), kimAd: kisiAdi(k.kim), ayrinti: k.ayrinti ? JSON.parse(k.ayrinti) : null })) };
    },

    /** MCP ve "alabilir mi?" sorusu için: kapılara bakar, hiçbir şey yazmaz. */
    teslimKontrolu(kisiKod, ekipKod) {
      const kisi = kisiAl(kisiKod), e = ekipmanAl(ekipKod);
      const s = kapilar(kisi, e, null);
      return { kisi: kisi.ad, ekipman: e.kod, alabilir: s.gecti, kapi: s.kapi, kapiAd: s.kapi ? KAPI_ADLARI[s.kapi] : null, neden: s.neden, sonraki: s.gecti ? (s.listeBekliyor ? __('Vardiya başı kontrol listesi sorulacak.') : __('Doğrudan teslim edilebilir.')) : null, uyari: s.gecti && s.gecisEksik ? gecisUyarisi(s.gecisEksik) : null };
    },
    kisiBul: (kod) => kisiBul(kod),
  };
  return api;
}
