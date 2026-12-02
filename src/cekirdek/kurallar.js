// Zimmet'in kuralları: saf işlevler (veritabanı ve HTTP bilmez). Web, MCP ve sentetik üretici aynı kuralları kullanır.
//
//   teslimKapilari     teslimden önce dört kapı: ekipman uygun mu, belge geçerli mi, aynı türden açık zimmet var mı, kontrol listesi
//   iadeSonucu         iade durumuna göre ekipmanın yeni hali
//   belgeDurumu        yetki belgesi geçerli mi, yaklaşıyor mu, doldu mu
//   kontrolDurumu      periyodik kontrol (raf ve kemer gibi) zamanında mı
//   kayipSuphesi       açık vardiyalık zimmet eşik saati aştı mı
//   kontrolRaporu      periyodik kontrol raporu: İSG-KATİP sözleşmeli mi, imza türü, rapor no
import { AYARLAR, EGITIM_SEBEPLERI, IMZA_TURLERI, belgeTuruBul } from './katalog.js';

export const GUN = 86_400_000;
export const SAAT = 3_600_000;

export class KuralHatasi extends Error {
  constructor(mesaj, { durum = 400, kod = 'kural' } = {}) {
    super(mesaj);
    this.durum = durum;
    this.kod = kod;
  }
}

const gunFark = (a, b) => Math.floor((a - b) / GUN);

/** Belgenin durumu: yok, doldu, yaklasiyor, gecerli. */
export function belgeDurumu(belge, simdi, ayar = AYARLAR) {
  if (!belge) return { durum: 'yok', kalanGun: null };
  const kalanGun = gunFark(belge.bitis, simdi);
  if (belge.bitis < simdi) return { durum: 'doldu', kalanGun };
  if (kalanGun <= ayar.belgeUyariGun) return { durum: 'yaklasiyor', kalanGun };
  return { durum: 'gecerli', kalanGun };
}

/** Periyodik kontrol durumu (yalnız periyodu olan türler). */
export function kontrolDurumu(sonKontrol, periyotAy, simdi, ayar = AYARLAR) {
  if (!periyotAy) return { durum: 'gerekmez', kalanGun: null, sonraki: null };
  if (!sonKontrol) return { durum: 'yok', kalanGun: null, sonraki: null };
  const sonraki = Math.round(sonKontrol + periyotAy * 30.44 * GUN);
  const kalanGun = gunFark(sonraki, simdi);
  return { durum: sonraki < simdi ? 'gecti' : kalanGun <= ayar.kontrolUyariGun ? 'yaklasiyor' : 'zamaninda', kalanGun, sonraki };
}

/**
 * Teslimden önceki dört kapı, sırayla. İlk geçmeyen kapıda durur.
 * @param {object} o
 * @param {{kod:string, ad:string, durum:string, durum_notu?:string, son_kontrol?:number}} o.ekipman
 * @param {{ad:string, belge:string|null, enCok:number, periyotAy:number|null, liste:string[], kalici:boolean}} o.tur
 * @param {{kod:string, ad:string}} o.kisi
 * @param {{tur:string, bitis:number}[]} o.belgeler       kişinin belgeleri
 * @param {{ekipman:string, kisi:string, tur:string}[]} o.acikZimmetler  bütün açık zimmetler
 * @param {Record<string, boolean>|null} o.cevaplar  kontrol listesi cevapları (null: henüz sorulmadı, ilk üç kapıya bakılır)
 * @param {{sebep:string, baslangic:number}[]} [o.egitimSartlari]  kişinin açık işe dönüş eğitimi şartları
 * @returns {{ gecti: boolean, kapi: number|null, neden: string|null, hayirlar?: string[] }}
 */
export function teslimKapilari({ ekipman, tur, kisi, belgeler, acikZimmetler, cevaplar = null, simdi, egitimSartlari = [] }) {
  // 1. Ekipman uygun mu?
  if (ekipman.durum === 'kullanim_disi') return { gecti: false, kapi: 1, neden: `${ekipman.kod} kullanım dışı${ekipman.durum_notu ? `: ${ekipman.durum_notu}` : ''}.` };
  if (ekipman.durum === 'kayip') return { gecti: false, kapi: 1, neden: `${ekipman.kod} kayıp olarak işaretli.` };
  const kimde = acikZimmetler.find((z) => z.ekipman === ekipman.kod);
  if (kimde) return { gecti: false, kapi: 1, neden: kimde.kisi === kisi.kod ? `${ekipman.kod} zaten sende.` : `${ekipman.kod} şu an başkasında; önce iade edilmeli.` };
  const kd = kontrolDurumu(ekipman.son_kontrol, tur.periyotAy, simdi);
  if (kd.durum === 'gecti' || kd.durum === 'yok') return { gecti: false, kapi: 1, neden: `${ekipman.kod}: periyodik kontrolün süresi ${kd.durum === 'yok' ? 'bilinmiyor (kayıt yok)' : `${-kd.kalanGun} gün önce doldu`}.` };
  // 2. Kişinin belgesi var mı?
  if (tur.belge) {
    const en = belgeler.filter((b) => b.tur === tur.belge).sort((a, b) => b.bitis - a.bitis)[0];
    const bd = belgeDurumu(en, simdi);
    const ad = belgeTuruBul(tur.belge)?.ad || tur.belge;
    if (bd.durum === 'yok') return { gecti: false, kapi: 2, neden: `${tur.ad} için ${ad} gerekli; kayıtlı belgen yok.` };
    if (bd.durum === 'doldu') return { gecti: false, kapi: 2, neden: `${ad} süren ${-bd.kalanGun} gün önce doldu.` };
    // Belge geçerli olsa da işe dönüş eğitimi bekleniyorsa ekipman verilmez
    const sart = egitimSartlari[0];
    if (sart) {
      const s = EGITIM_SEBEPLERI[sart.sebep] || { ad: sart.sebep, egitim: 'eğitim' };
      return { gecti: false, kapi: 2, neden: `${s.ad} nedeniyle ${s.egitim} bekleniyor; eğitim kaydı girilmeden ${tur.ad} verilmez.` };
    }
  }
  // 3. Aynı türden açık zimmet var mı?
  const ayniTur = acikZimmetler.filter((z) => z.kisi === kisi.kod && z.tur === ekipman.tur);
  if (ayniTur.length >= tur.enCok) return { gecti: false, kapi: 3, neden: `Üzerinde ${ayniTur.map((z) => z.ekipman).join(', ')} var; önce onu iade et.` };
  // 4. Kontrol listesi (hepsi "evet")
  if (cevaplar === null) return { gecti: true, kapi: null, neden: null, listeBekliyor: tur.liste.length > 0 };
  const hayirlar = tur.liste.filter((m) => cevaplar[m] !== true);
  const eksik = tur.liste.filter((m) => !(m in cevaplar));
  if (eksik.length) return { gecti: false, kapi: 4, neden: 'Kontrol listesindeki her maddeyi cevapla.', hayirlar: [], eksik: true };
  if (hayirlar.length) return { gecti: false, kapi: 4, neden: `Kontrolde hayır denen madde: ${hayirlar.map((m) => `"${m}"`).join(', ')}. Ekipman kullanım dışına alındı, amire bildirildi.`, hayirlar };
  return { gecti: true, kapi: null, neden: null };
}

export const IADE_DURUMLARI = { saglam: 'Sağlam', hasarli: 'Hasarlı', eksik: 'Eksik parça' };
/** İade durumu → ekipmanın yeni hali. Hasarlı ve eksik parça ekipmanı kullanım dışı yapar; geri açmak amirin. */
export function iadeSonucu(durum, not) {
  if (!IADE_DURUMLARI[durum]) throw new KuralHatasi('İade durumu sağlam, hasarlı ya da eksik parça olmalı.');
  if (durum !== 'saglam' && String(not || '').trim().length < 5) throw new KuralHatasi('Hasar ya da eksik parçayı kısaca yaz (amir neyi onaracağını bilmeli).');
  return durum === 'saglam' ? { ekipmanDurumu: 'uygun', olay: null } : { ekipmanDurumu: 'kullanim_disi', olay: durum === 'hasarli' ? 'hasar' : 'eksik' };
}

/** Açık vardiyalık zimmet eşik saati aştıysa kayıp şüphesidir (kalıcı zimmet hariç). */
export function kayipSuphesi(zimmet, simdi, ayar = AYARLAR) {
  return !zimmet.kalici && zimmet.iade == null && simdi - zimmet.alis > ayar.kayipSaat * SAAT;
}

export const KAPI_ADLARI = { 1: 'Ekipman uygun değil', 2: 'Belge ya da eğitim eksik', 3: 'Aynı türden açık zimmet', 4: 'Kontrol listesinde sorun' };
export const EKIPMAN_DURUMLARI = { uygun: 'Uygun', kullanim_disi: 'Kullanım dışı', kayip: 'Kayıp' };

/**
 * Periyodik kontrol raporu (uygun sonuç için). İSG-KATİP'te sözleşmesi olmayan kişinin raporu geçersizdir:
 * kayıt alınmaz. Uygunsuz sonuç ekipmanı her durumda kullanım dışına aldığı için bu denetimden geçmez.
 * @returns {{ katip: true, imza: string, no: string|null }}
 */
export function kontrolRaporu({ katip, imza, raporNo }) {
  if (katip !== true) throw new KuralHatasi('Raporu düzenleyen kişinin İSG-KATİP\'te bu iş yeriyle sözleşmesi olmalı; sözleşmesiz düzenlenen periyodik kontrol raporu geçersizdir.', { kod: 'katip' });
  if (!IMZA_TURLERI[imza]) throw new KuralHatasi('Raporun imza türünü seç (güvenli e-imza ya da ıslak imza).', { kod: 'imza' });
  const no = String(raporNo ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 40);
  return { katip: true, imza, no: no || null };
}

/**
 * Dolap sayımı (kıyas, Aralık 2026: Snipe-IT "audit", Asset Panda sayım). Defterle tutulan depoda telsizin kaybolduğu
 * vardiya sonradan bulunamaz; sayım, sistemin "dolapta olmalı" dediğiyle elle sayılanı karşılaştırır.
 *   beklenen : bölgede durması gereken ekipman (kayıp ya da kullanım dışı değil, kimsede açık zimmeti yok). Kullanım dışı
 *              ekipman onarımda ya da serviste olabilir; yerinde olmaması eksik sayılmaz.
 *   eksik    : beklenen ama sayımda yok → aranacak (kayıp kararı ayrı verilir; sayım kimseyi suçlamaz)
 *   fazla    : sayımda var ama sistemde birinin üzerinde görünüyor → iade alınmadan bırakılmış; amir adına iade alır
 * @param {{ bolgedeki: {kod:string, durum?:string}[], acik: Set<string>, bulunan: Set<string> }} o
 */
export function sayimKarsilastir({ bolgedeki, acik, bulunan }) {
  const beklenen = bolgedeki.filter((e) => !acik.has(e.kod) && e.durum !== 'kullanim_disi');
  const eksik = beklenen.filter((e) => !bulunan.has(e.kod)).map((e) => e.kod);
  const fazla = bolgedeki.filter((e) => acik.has(e.kod) && bulunan.has(e.kod)).map((e) => e.kod);
  return { beklenen: beklenen.length, bulunan: bulunan.size, eksik, fazla, tamam: !eksik.length && !fazla.length };
}
