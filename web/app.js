// Anonim kullanım ölçümü ve geri bildirim düğmesi (ortak servis: olcum.ysfdurak.com; kaynak: ysfdurak.com → sunucu/olcum).
// Yalnız resmî demo adresinde yüklenir: kurum kurulumları dışarıya hiç istek atmaz.
// Gönderilenler: ekran adı ("kiosk", "vardiya"…), yapılan işlemin adı ("teslim aldı"), aktif süre, cihaz türü, dil. Ekipman kodu, kişi ya da not gönderilmez; çerez yok; DNT/GPC'ye uyar.
if (location.hostname === 'zimmet.ysfdurak.com') {
  window.olcumKuyruk ||= [];
  const s = document.createElement('script');
  s.src = 'https://olcum.ysfdurak.com/olcum.js';
  s.defer = true;
  s.dataset.proje = 'zimmet';
  document.head.appendChild(s);
} else {
  // Resmî demo dışında (kurum kurulumu, yerel kopya) ortak ölçüm yüklenmez; yerine ağ isteği göndermeyen
  // "Geri bildirim ver" düğmesi gelir (ysfdurak.com/sablonlar/geri-bildirim). Ayarı index.html'deki
  // <meta name="geri-bildirim">; kurum adresi ve kapatma sunucuda ZIMMET_GERI_BILDIRIM_ADRES / ZIMMET_GERI_BILDIRIM=kapali.
  const g = document.createElement('script');
  g.src = '/geri-bildirim.js';
  g.defer = true;
  document.head.appendChild(g);
}

// Zimmet arayüzü: tek sayfa, adres çubuğundaki # ile gezinir (#/kiosk, #/e/FL-03, #/vardiya…).
// Güvenlik: sayfaya giden her metin textContent ile yazılır; innerHTML kullanılmaz. Stil yalnız style.css ve CSSOM.
'use strict';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
// Yüzde işareti Türkçede başta (%36), İngilizcede sonda (36%)
const yuzdeIsareti = (n) => (window.DIL === 'en' ? `${n}%` : `%${n}`);

/** el('li', { class: 'x', onclick: f }, 'metin', çocuk) */
/** Tarayıcının kendi append/replaceChildren'ı null'ı "null" yazısı olarak basar; el() atlar. Koşullu öğe doğrudan eklenirken süzülür. */
const dolu = (...x) => x.filter((y) => y != null);
function el(etiket, ozellik = {}, ...cocuklar) {
  const e = document.createElement(etiket);
  for (const [k, v] of Object.entries(ozellik || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  ekle(e, cocuklar);
  return e;
}
// Sunucudan gelen değer (ekipman, durum, sunucu cümlesi) İngilizcede __d() ile katalogdan çevrilir; kullanıcının
// yazdığı not translate="no" öğede durur ve çevrilmez.
function ekle(e, cocuklar) {
  const cevir = e.getAttribute && e.getAttribute('translate') === 'no' ? String : (x) => window.__d(String(x));
  for (const c of cocuklar.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(cevir(c)));
  return e;
}
function svg(etiket, ozellik = {}, ...cocuklar) {
  const e = document.createElementNS(NS, etiket);
  for (const [k, v] of Object.entries(ozellik || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, String(v));
  }
  for (const c of cocuklar.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

// --- Biçim -----------------------------------------------------------------------------
const GUN = 86_400_000;
// İngilizcede ay adıyla: 02/03/2026'yı ABD'li okur 3 Şubat okur
const AY_BICIM = window.DIL === 'en' ? 'short' : '2-digit';
const tarih = (t) => (t ? new Date(t).toLocaleDateString('tr-TR', { timeZone: OrtakSaat.saatDilimi(), day: '2-digit', month: AY_BICIM, year: 'numeric' }) : '–');
const tarihSaat = (t) => (t ? new Date(t).toLocaleString('tr-TR', { timeZone: OrtakSaat.saatDilimi(), day: '2-digit', month: AY_BICIM, hour: '2-digit', minute: '2-digit' }) : '–');
const tarihSaatYil = (t) => (t ? `${tarih(t)} ${saat(t)}` : '–'); // tutanak gibi saklanan belgede yıl da yazar
const sayi = (x) => (x == null ? '–' : Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 1 }));
// Takvim günü farkı (kurulumun saatiyle), geçen saat değil: dün 15:42'deki olay gece 01:30'da da "dün"dür, önceki günkü "2 gün önce"
function once(t) {
  const g = OrtakZaman.gunFarki(isoGun(t), isoGun());
  if (g <= 0) return __('bugün');
  if (g === 1) return __('dün');
  if (g < 30) return __('{0} gün önce', [g]);
  if (g < 365) return __('{0} ay önce', [Math.round(g / 30)]);
  return __('{0} yıl önce', [Math.round(g / 365)]);
}
const isoGun = (t = Date.now()) => OrtakSaat.kurulumGunu(t);

const saat = (t) => (t ? new Date(t).toLocaleTimeString('tr-TR', { timeZone: OrtakSaat.saatDilimi(), hour: '2-digit', minute: '2-digit' }) : '–');
function sure(ms) {
  const dk = Math.round(ms / 60_000);
  if (dk < 60) return __('{0} dk', [dk]);
  const s = Math.floor(dk / 60);
  return s < 48 ? __('{0} sa {1}', [s, dk % 60 ? __('{0} dk', [dk % 60]) : '']).trim() : __('{0} gün', [Math.round(s / 24)]);
}

// --- Durum ---------------------------------------------------------------------------
// k: kurumda QR'daki kiosk kodu.
const D = { oturum: null, demo: true, alan: false, katalog: null, k: null, sayimTaslak: null };
// Dil düğmesi (i18n.js + i18n-en.js, anahtar tabanlı): İngilizcedeyken Türkçeye, Türkçedeyken İngilizceye geçer
const dilDugmesi = document.getElementById('dil');
if (dilDugmesi) {
  dilDugmesi.textContent = window.DIL === 'en' ? 'Türkçe' : 'English';
  dilDugmesi.lang = window.DIL === 'en' ? 'tr' : 'en';
  dilDugmesi.addEventListener('click', () => window.dilDegistir(window.DIL === 'en' ? 'tr' : 'en'));
}

const ROL_ANASAYFA = { calisan: '#/kiosk', amir: '#/vardiya', isg: '#/onay', yonetici: '#/pano' };
const MENU = {
  calisan: [['#/kiosk', __('Ekipman al / iade et')], ['#/benim', __('Üzerimdekiler')]],
  amir: [['#/vardiya', __('Vardiya')], ['#/kiosk', __('Kiosk')], ['#/envanter', __('Envanter')], ['#/hasar', __('Hasar sicili')], ['#/belgeler', __('Belgeler')], ['#/kalici', __('Kalıcı zimmet')]],
  isg: [['#/onay', __('Araç onayı')], ['#/envanter', __('Envanter')], ['#/hasar', __('Hasar sicili')], ['#/kiosk', __('Kiosk')]],
  yonetici: [['#/pano', __('Pano')], ['#/vardiya', __('Vardiya')], ['#/envanter', __('Envanter')], ['#/belgeler', __('Belgeler')], ['#/kalici', __('Kalıcı zimmet')], ['#/denetim', __('Denetim')]],
};

class ApiHatasi extends Error {
  constructor(mesaj, durum, veri) { super(mesaj); this.durum = durum; this.kod = veri?.kod; this.veri = veri; }
}
// fetch yalnız ağ düzeyinde (bağlantı yok, DNS, sunucu kapalı) düşer ve tarayıcının ham İngilizce iletisini taşır ("Failed to
// fetch" Chrome'da, "Load failed" Safari'de). Kullanıcı ne olduğunu ve ne yapacağını Türkçe görsün. Hata durum 0 ve ag=true ile
// işaretlenir: bağlantısız kuyruk ve ekranlar onu ağ hatası olarak tanımaya devam eder.
// (Kullanıcı gibi deneyen ajan, ortak gece yük testi, Aralık 2026.)
const BAGLANTI_OKU = __('Sunucuya ulaşılamıyor. İnternet bağlantını kontrol et; bağlantı gelince sayfayı yenile.');
const BAGLANTI_YAZ = __('Bağlantı yok, kaydedilmedi. Bağlantı gelince tekrar dene; yazdıkların silinmedi.');
// 200 durumuyla JSON yerine sayfa döndüyse (ağın giriş sayfası, araya giren vekil) kayıt yapılmış sayılmaz (1 Ocak 2027).
const YANIT_OKU = __('Sunucudan beklenmeyen bir yanıt geldi. Ağ girişi gerekiyor olabilir; bağlantını kontrol edip sayfayı yenile.');
const YANIT_YAZ = __('Beklenmeyen bir yanıt geldi, kaydedildiği doğrulanamadı. Ağ girişi gerekiyor olabilir; bağlantını kontrol edip tekrar dene. Yazdıkların silinmedi.');
// Öteki sekmede hesap ya da rol değiştiyse bu sekme eski kişiyi gösterir. Uyarı sayfa içeriğinin dışındadır: yazılanlar
// silinmez, sayfa yenilenene kadar kalkmaz. Yazma isteğini sunucu zaten yapmaz (409 hesap_degisti).
const HESAP_UCLARI = ['oturum', 'rol', 'giris', 'cikis', 'demo'];
function hesapUyarisi(goster) {
  const eski = $('hesap-uyari');
  if (!goster) { eski?.remove(); return; }
  if (!eski) $('icerik').before(el('div', { id: 'hesap-uyari', class: 'hesap-uyari sarmal', role: 'alert' },
    el('span', {}, __('Bu tarayıcıda başka bir hesaba geçildi. Bu sekme {0} adına açılmıştı; onun adına işlem yapılamaz. Yazdığın bir şey varsa kopyala, sonra sayfayı yenile.', [D.oturum.ad])),
    el('button', { class: 'dugme', type: 'button', onclick: () => location.reload() }, __('Sayfayı yenile'))));
}
function baglantiHatasi(kayit, sebep) {
  const m = kayit ? BAGLANTI_YAZ : BAGLANTI_OKU;
  const h = new ApiHatasi(m, 0, { kod: 'ag' }); h.ag = true; h.cause = sebep; return h;
}
/**
 * Anonim ölçümde sayılan işlemler (1 Ocak 2027): istek başarıyla bitince yalnız adı gider ("islem:teslim"). Kod, kişi, not ve
 * gövde gitmez. window.olcumKuyruk yalnız resmî demo adresinde vardır; kurum kurulumunda bu işlev hiçbir şey yapmaz.
 * Yol listesi sunucudaki uçlarla tests/islem-olcumu.test.js'de karşılaştırılır.
 */
const OLCUM_ISLEM = [
  [/^teslim$/, 'islem:teslim'],
  [/^iade$/, 'islem:iade'],
  [/^liste$/, 'islem:kontrol-listesi'],
  [/^sayim$/, 'islem:sayim'],
  [/^zimmet\/[^/]+\/kayip$/, 'islem:kayip'],
  [/^ekipman\/[^/]+\/durum$/, 'islem:ekipman_durum'],
  [/^ekipman\/[^/]+\/kontrol$/, 'islem:periyodik-kontrol'],
  [/^belgeler$/, 'islem:belge'],
  [/^kalici$/, 'islem:kalici'],
];
function olcumIslem(yol) {
  const ad = OLCUM_ISLEM.find(([k]) => k.test(yol))?.[1];
  if (ad && window.olcumKuyruk) window.olcumKuyruk.push(['olay', ad]);
}
async function api(yol, govde, secenek = {}) {
  const istek = { method: govde === undefined ? 'GET' : 'POST', headers: {}, credentials: 'same-origin' };
  if (govde !== undefined) {
    if (govde instanceof Blob) { istek.body = govde; istek.headers['Content-Type'] = govde.type || 'application/octet-stream'; }
    else { istek.body = JSON.stringify(govde); istek.headers['Content-Type'] = 'application/json'; }
  }
  if (D.oturum && govde !== undefined) istek.headers['X-Hesap'] = encodeURIComponent(D.oturum.kisi);
  const gonderen = D.oturum?.kisi;
  let r;
  try { r = await fetch(`api/${yol}`, istek); } catch (e) { throw baglantiHatasi(istek.method !== 'GET', e); }
  const oturumdaki = r.headers.get('x-hesap');
  // Yanıt yoldayken bu sekmede hesap ya da rol değiştiyse yanıt öncekinindir: karşılaştırılmaz
  if (D.oturum && D.oturum.kisi === gonderen && oturumdaki && !HESAP_UCLARI.includes(yol)) hesapUyarisi(oturumdaki !== encodeURIComponent(D.oturum.kisi));
  let bozuk = false;
  const veri = await r.json().catch(() => { bozuk = true; return {}; });
  if (r.ok && bozuk) throw new ApiHatasi(istek.method === 'GET' ? YANIT_OKU : YANIT_YAZ, 0, { kod: 'yanit' });
  if (!r.ok) {
    if (veri.kod === 'alan_yok' && !secenek.sessiz) { D.alan = false; location.hash = '#/'; }
    // Yazma isteği sunucuda Türkçe çalışır: iletisi İngilizcede katalog deseninden çevrilir
    throw new ApiHatasi(veri.hata ? window.__d(veri.hata) : __('İstek başarısız oldu.'), r.status, veri);
  }
  // Kapı teslimi durdurduysa (tamam: false) teslim sayılmaz
  if (govde !== undefined && !(yol === 'teslim' && !veri.tamam)) olcumIslem(yol);
  return veri;
}
const kq = () => (D.k ? `?k=${encodeURIComponent(D.k)}` : '');

let toastZaman;
function toast(m) {
  const t = $('toast');
  t.textContent = window.__d(m);
  t.classList.add('goster');
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => t.classList.remove('goster'), 3600);
}

/** Bir düğmeyi işlem süresince kilitler, hatayı formun altına yazar. */
async function islem(dugme, hataYeri, fn) {
  dugme.disabled = true;
  if (hataYeri) { hataYeri.textContent = ''; hataYeri.classList.add('gizli'); }
  try { return await fn(); } catch (e) {
    if (hataYeri) { hataYeri.textContent = e.message; hataYeri.classList.remove('gizli'); } else toast(e.message);
    return undefined;
  } finally { dugme.disabled = false; }
}
const hataKutusu = () => el('p', { class: 'form-hata gizli', role: 'alert' });

// --- Ortak parçalar ---------------------------------------------------------------------
function bolum(baslik, aciklama, ...icerik) {
  return el('section', { class: 'kart' }, el('h2', {}, baslik), aciklama ? el('p', { class: 'soluk kucuk' }, aciklama) : null, icerik);
}
/** Excel'e aktarma bağlantısı (CSV; Türkçe Excel'de doğrudan açılır). */
function disaAktar(yol) {
  return el('a', { class: 'dugme ikincil', href: window.DIL === 'en' ? `${yol}?lang=en` : yol, download: '' }, __('Excel\'e aktar (CSV)'));
}

function sayfaBasi(baslik, aciklama, ...sag) {
  return el('div', { class: 'sayfa-bas' }, el('div', {}, el('h1', {}, baslik), aciklama ? el('p', {}, aciklama) : null), sag.length ? el('div', { class: 'dugmeler yazdirma-gizle' }, sag) : null);
}
const turAd = (kod) => D.katalog.turler.find((t) => t.kod === kod)?.ad || kod;
// Durumun adı sunucudan gelir (kurallar.js GORUNEN_DURUMLAR): bütün ekranlarda ve CSV'de aynı ad
const DURUM_SINIF = { kullanim_disi: 'kotu', kayip: 'kotu', kontrol_gecti: 'kotu', kayip_suphesi: 'kotu', kontrol_bekliyor: 'uyari', onceki: 'uyari', kalici: 'ana', zimmetli: 'ana', bosta: 'iyi' };
const durumRozet = (e) => el('span', { class: `rozet ${DURUM_SINIF[e.gorunen]}` }, e.gorunenAd);
const KONTROL = { zamaninda: ['iyi', __('Zamanında')], yaklasiyor: ['uyari', __('Yaklaşıyor')], gecti: ['kotu', __('Süresi geçti')], uygunsuz: ['kotu', __('Uygunsuz')], yok: ['kotu', __('Kayıt yok')] };
function kontrolRozet(k) {
  if (!k || k.durum === 'gerekmez') return el('span', { class: 'soluk kucuk' }, '–');
  const [s, a] = KONTROL[k.durum];
  return el('span', { class: `rozet ${s}` }, `${a}${k.durum === 'yaklasiyor' ? (' ' + __('· {0} gün', [k.kalanGun])) : k.durum === 'gecti' ? (' ' + __('· {0} gün', [-k.kalanGun])) : ''}`);
}
const BELGE = { gecerli: ['iyi', __('Geçerli')], yaklasiyor: ['uyari', __('Yaklaşıyor')], doldu: ['kotu', __('Doldu')], yok: ['gri', __('Yok')] };
function belgeRozet(b) {
  // Geçiş süresinde eksik ya da dolmuş sağlık raporu teslimi durdurmaz: kaç gün kaldığı yazılır (SAGLIK_GECIS_GUN)
  if (b.gecisKalanGun != null) return el('span', { class: 'rozet uyari', title: __('Geçiş süresi bitince teslim durur.') }, b.durum === 'doldu' ? __('Süresi dolmuş (geçiş: {0} gün kaldı)', [b.gecisKalanGun]) : __('Eksik (geçiş: {0} gün kaldı)', [b.gecisKalanGun]));
  const [s, a] = BELGE[b.durum];
  return el('span', { class: `rozet ${s}`, title: b.bitis ? __('Bitiş: {0}', [tarih(b.bitis)]) : undefined }, `${a}${b.durum === 'yaklasiyor' ? (' ' + __('· {0} gün', [b.kalanGun])) : b.durum === 'doldu' ? (' ' + __('· {0} gün önce', [-b.kalanGun])) : ''}`);
}
/** Telefonda satırları karta dönen tablo: sütun adı her değerin önüne yazılır, hiçbir sütun ekran dışında kalmaz. */
function kartTablo(basliklar, satirlar, ek = {}) {
  for (const tr of satirlar) [...tr.children].forEach((td, i) => { td.setAttribute('data-baslik', window.__d(basliklar[i])); if (td.textContent === '–') td.classList.add('degersiz'); });
  return el('table', { ...ek, class: `kart-tablo ${ek.class || ''}`.trim() }, el('thead', {}, el('tr', {}, basliklar.map((h) => el('th', {}, h)))), el('tbody', {}, satirlar));
}
function fotoSira(fotolar) {
  if (!fotolar?.length) return null;
  return el('div', { class: 'foto-sira' }, fotolar.map((f) => f.silindi ? el('span', { class: 'soluk kucuk' }, __('Fotoğraf vardı, saklama süresi dolunca silindi.')) : el('figure', {},
    el('img', { src: f.url, alt: f.sahne ? (D.katalog.sahneler.find((s) => s.kod === f.sahne)?.ad || __('Sahne görseli')) : __('Hasar fotoğrafı'), loading: 'lazy' }),
    el('figcaption', {}, tarih(f.tarih)))));
}

/**
 * Fotoğraf seçici. Demoda hazır sahne görselleri (gerçek fotoğraf yüklenmez); kurumda kameradan ya da dosyadan.
 * Döner: { dugum, al: async () => [kimlik/sahne kodu] }
 */
function fotoSecici({ etiket = __('Fotoğraf (isteğe bağlı)'), enCok = 3, tur = null, sahne = null } = {}) {
  if (D.demo) {
    const secili = new Set();
    const izgara = el('div', { class: 'sahne-sec', role: 'group', 'aria-label': etiket });
    // Seçici yalnız hasarlı ya da eksik iadede açılır: "Sağlam ekipman" görseli (köşesinde yeşil onay işareti) seçili gibi
    // görünüp hasar kaydına çelişkili fotoğraf olarak girebiliyordu (ön test 18 Aralık 2026).
    for (const s of D.katalog.sahneler.filter((x) => (sahne ? x.kod === sahne : x.kod !== 'saglam' && (!tur || !x.turler || x.turler.includes(tur))))) {
      const b = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
        if (secili.has(s.kod)) secili.delete(s.kod); else if (secili.size < enCok) secili.add(s.kod);
        b.setAttribute('aria-pressed', String(secili.has(s.kod)));
      } }, el('img', { src: `sahne/${s.kod}.svg`, alt: '' }), el('span', {}, s.ad));
      izgara.append(b);
    }
    return {
      dugum: el('div', {}, el('label', {}, etiket), el('p', { class: 'ipucu' }, sahne ? __('Demoda gerçek fotoğraf yüklenmez. Görseli seç.') : __('Demoda gerçek fotoğraf yüklenmez. Hasara en yakın görseli seç.')), izgara),
      al: async () => [...secili],
    };
  }
  const girdi = el('input', { type: 'file', accept: 'image/jpeg,image/png', capture: 'environment', multiple: true });
  return {
    dugum: el('div', {}, el('label', {}, etiket, girdi), el('p', { class: 'ipucu' }, __('JPEG ya da PNG, en çok 3 MB. Konum ve cihaz bilgisi sunucuda silinir. Yalnız ekipmanı çek.'))),
    al: async () => {
      const idler = [];
      for (const f of [...girdi.files].slice(0, enCok)) {
        if (f.size > 3 * 1024 * 1024) throw new Error(__('{0} 3 MB\'tan büyük.', [f.name]));
        const r = await api(`fotograf${kq()}`, f);
        idler.push(r.id);
      }
      return idler;
    },
  };
}

/** Giriş yapmış amir ya da yöneticinin kişi kodu. Çalışanın oturumu yoktur: kimliğini her işlemde sicil + PIN ile verir. */
const benimKod = () => (D.oturum && D.oturum.rol !== 'calisan' ? D.oturum.kisi : null);

/**
 * "Kim?" alanı: sicil + 6 haneli PIN, her işlemde yeniden (ortak tablette bir önceki kişinin oturumu açık kalmasın).
 * Giriş yapmış amir kendisi için sicilsiz geçebilir. Demo da aynıdır; yalnız üç örnek çalışanın kimliği tek dokunuşla dolar.
 * Kişi listesi yoktur: herkes kendi sicilini girer, başkasının adına işlem yapamaz.
 * Döner: { dugum, kimlik: () => {sicil, pin, k} }
 */
function kimAlani() {
  const sicil = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 10, placeholder: __('Sicil no'), 'aria-label': __('Sicil no') });
  const pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 6, class: 'pin', placeholder: __('6 haneli PIN'), 'aria-label': __('6 haneli PIN') });
  const ben = benimKod();
  const ornekler = D.demo && !ben ? el('div', { class: 'ornek-kimlik' },
    el('p', { class: 'ipucu' }, __('Sahada herkes kendi sicilini ve PIN\'ini girer; başkasının adına ekipman alınmaz. Denemek için örnek bir çalışanın kimliğini kullan:')),
    el('div', { class: 'cipler' }, D.katalog.demoKimlikler.map((k) => el('button', { type: 'button', class: 'cip', onclick: () => { sicil.value = k.sicil; pin.value = k.pin; } }, `${k.ad} · ${k.not}`)))) : null;
  return {
    dugum: el('div', {}, el('label', {}, __('Kim?')), el('div', { class: 'pin-satir' }, sicil, pin), ben ? el('p', { class: 'ipucu' }, __('Boş bırakırsan işlem {0} adına yapılır.', [D.oturum.ad])) : null, ornekler),
    kimlik: () => (ben && !sicil.value ? {} : { sicil: sicil.value.trim(), pin: pin.value, k: D.k || undefined }),
    temizle: () => { pin.value = ''; },
  };
}

// --- Sayfalar -------------------------------------------------------------------------
const SAYFALAR = {};

/** Başlangıç: demo alanı aç ya da rol seç; kurumda giriş. */
SAYFALAR[''] = async (main) => {
  if (D.demo && !D.alan) {
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme', type: 'button', onclick: () => islem(dugme, hata, async () => {
      await api('demo', {}); D.alan = true; D.sayimTaslak = null; await oturumYenile(); location.hash = '#/'; yonlendir();
    }) }, __('Deneme alanını aç'));
    main.append(
      el('section', { class: 'kart' },
        el('h1', {}, __('Telsiz kimde, forklift anahtarı sağlam mı?')),
        el('p', {}, __('Zimmet, vardiyada elden ele geçen ekipmanı (el terminali, telsiz, forklift ve reach truck, akülü transpalet, emniyet kemeri) teslim ve iadesiyle izler. Çalışan ekipmandaki QR\'ı okutur, sicil ve PIN\'iyle alır; vardiya sonunda durumunu söyleyerek iade eder.')),
        el('ul', {},
          el('li', {}, __('Teslimden önce dört kapı: ekipman uygun mu, belgen geçerli mi, üzerinde aynı türden ya da başka araç var mı, vardiya başı kontrolde her şey evet mi.')),
          el('li', {}, __('Belgesi dolmuş operatöre forklift verilmez; kontrolde "fren tutmuyor" diyen ekipmanı kimse alamaz, amire düşer.')),
          el('li', {}, __('12 saattir iade edilmeyen telsiz "kayıp şüphesi" olur. Hasar ekipmanın siciline yazılır, kişiye değil.'))),
        el('p', { class: 'soluk kucuk' }, __('Deneme alanı Yıldız Ev & Yaşam adlı kurgusal deponun son 60 gününün sentetik verisiyle açılır. Yalnız sana aittir, 24 saat sonra silinir.')),
        el('div', { class: 'dugmeler' }, dugme), hata));
    return;
  }
  if (!D.demo && !D.oturum) return girisSayfasi(main);
  main.append(sayfaBasi(__('Kimin gözünden bakmak istersin?'), __('Rolü istediğin an üstten değiştirebilirsin. Aynı ekipmana dört farklı iş açısından bakılır.')));
  const ROL_ACIKLAMA = {
    calisan: [__('Çalışan (kiosk)'), __('Ekipmanı al, kontrol listesini cevapla, vardiya sonunda iade et. Kendi üzerindekileri ve belgelerini gör.')],
    amir: [__('Vardiya amiri'), __('Şu an sahada ne var, kim neden alamadı, ne iade edilmedi. Onarılan ekipmanı geri aç; araçları İSG uzmanı açar.')],
    isg: [__('İSG uzmanı'), __('Kullanım dışına düşen forklift, reach truck ve transpaletler. Onarımdan sonra kontrol et, uygunsa yeniden kullanıma aç.')],
    yonetici: [__('Depo yöneticisi'), __('Kullanım oranı, engeller ve hasar eğilimi. Belgeleri gir, tableti tutanakla kalıcı zimmetle.')],
  };
  main.append(el('div', { class: 'rol-kartlari' }, Object.entries(ROL_ACIKLAMA).map(([rol, [ad, ac]]) => el('button', {
    class: 'rol-karti', type: 'button', onclick: async () => { try { await rolSec(rol); location.hash = ROL_ANASAYFA[rol]; } catch (e) { toast(e.message); } },
  }, el('b', {}, ad), el('span', { class: 'soluk' }, ac)))));
  if (D.demo) {
    main.append(bolum(__('3 dakikalık deneme'), __('Teslimden önce dört kontrol var; uygulamada her birine "kapı" denir: 1 ekipman uygun, 2 belge ve eğitim tamam, 3 üzerinde aynı türden ya da başka araç yok, 4 vardiya başı kontrol. Hasar ekipmanın siciline yazılır.'),
      el('ol', { class: 'adimlar' },
        el('li', {}, el('b', {}, (__('Çalışan:') + ' ')), __('Kioskta Volkan Şen olarak FL-03\'ü almayı dene: belgesi dolduğu için 2. kapıda durursun.')),
        el('li', {}, el('b', {}, (__('Çalışan:') + ' ')), __('Kemal Aksoy olarak aynı forkliftte kontrol listesini cevapla ve teslim al. Sonra hasarlı iade et.')),
        el('li', {}, el('b', {}, (__('Çalışan → yönetici:') + ' ')), __('Okan Güler olarak bir forklifti almayı dene: 7 aylık ayrılıktan döndüğü için bilgi yenileme eğitimi bekleniyor, 2. kapıda durursun. Yönetici Belgeler sayfasında "Eğitim verildi" deyince kapı açılır.')),
        el('li', {}, el('b', {}, (__('Vardiya amiri:') + ' ')), __('Dünden beri iade edilmeyen TS-03 için karar ver; Kemal\'in hasarlı iadesi kullanım dışı listende. Amir yalnız kendi vardiyasının (1.) çalışanlarını görür: Volkan\'ın engelini depo yöneticisi görür.')),
        el('li', {}, el('b', {}, (__('Vardiya amiri:') + ' ')), __('Hasar siciline bak: T-07 son 60 günde üç kez hasarlı döndü (kişiye değil ekipmana bağlı).')),
        el('li', {}, el('b', {}, (__('Depo yöneticisi:') + ' ')), __('Panoda kullanım oranına ve hangi kapının en çok engellediğine bak.')))));
  }
};

function girisSayfasi(main) {
  const eposta = el('input', { type: 'email', autocomplete: 'username', required: true });
  const parola = el('input', { type: 'password', autocomplete: 'current-password', required: true });
  const hata = hataKutusu();
  const dugme = el('button', { class: D.oidc ? 'dugme ikincil' : 'dugme', type: 'submit' }, __('Giriş yap')); // kurum girişi açıksa asıl yol o
  main.append(el('form', { class: 'kart', onsubmit: (e) => { e.preventDefault(); islem(dugme, hata, async () => {
    await api('giris', { eposta: eposta.value, parola: parola.value }); await oturumYenile(); location.hash = ROL_ANASAYFA[D.oturum.rol]; yonlendir();
  }); } }, el('h1', {}, __('Amir ve yönetici girişi')), ...kurumGirisi(), el('label', {}, __('E-posta'), eposta), el('label', {}, __('Parola'), parola), el('div', { class: 'dugmeler' }, dugme), hata,
  el('p', { class: 'ipucu' }, __('Ekipman almak ya da iade etmek için giriş gerekmez: ekipmandaki QR kodu okutun, sicil ve PIN\'inizle devam edin.'))));
}

/** Kurum hesabıyla giriş (OIDC açıksa) ve dönüşteki hata iletisi. */
function kurumGirisi() {
  if (!D.oidc) return [];
  const kod = new URLSearchParams(location.hash.split('?')[1] || '').get('oidc');
  const ileti = { yetki: __('Kurum hesabınla giriş yapıldı ama Zimmet\'te amir ya da yönetici kaydın yok. Depo yöneticisinden seni eklemesini iste.'),
    hata: __('Kurum girişi tamamlanamadı. Yeniden dene; sürerse BT\'ye haber ver.') }[kod];
  return [ileti ? el('p', { class: 'form-hata', role: 'alert' }, ileti) : null,
    el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: 'api/giris/oidc' }, D.oidc.dugme)),
    el('p', { class: 'ipucu' }, __('ya da e-posta ve parola ile:'))];
}

/**
 * Okuyucunun yazdığından ekipman kodu. QR etiketinde adres vardır (…/#/e/T-01?k=…); el terminali ya da barkod okuyucu onu
 * olduğu gibi yazar. Yalnız çıplak kod beklenince uygulamanın kendi etiketi "tanınmadı" oluyordu (ZIM-01, 24 Aralık 2026).
 * Okuyucunun klavye dili farklıysa işaretler bozulur ("T-01" → "T*01"); bu yüzden harf ve rakam dışı ne varsa ayraç sayılır.
 * @returns {string} listedeki kod; bulunamazsa okunan metin
 */
function okunanKod(metin, kodlar) {
  const t = String(metin).trim().toLocaleUpperCase('tr').replace(/İ/g, 'I');
  if (kodlar.includes(t.replace(/\s+/g, ''))) return t.replace(/\s+/g, '');
  const sade = (x) => `-${x.replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '')}-`, s = sade(t);
  return [...kodlar].sort((a, b) => b.length - a.length).find((k) => s === sade(k) || s.includes(`-E${sade(k)}`)) ?? (/\/E\/([A-Z0-9-]+)/.exec(t)?.[1] ?? t.replace(/\s+/g, '').split('?')[0].slice(0, 60)); // adresteki kiosk kodu ekrana yazılmasın
}

/** Kiosk: ekipman ızgarası (QR okutmanın demo karşılığı; kurumda ortak tablette de açılır). */
SAYFALAR.kiosk = async (main) => {
  const { ekipmanlar } = await api(`kiosk${kq()}`);
  main.append(sayfaBasi(__('Ekipman al / iade et'), D.demo ? __('Gerçekte ekipmanın üstündeki QR okutulur. Demoda buradan seç.') : __('Ekipmanın kutusuna dokun ya da üstündeki QR\'ı okut.')));
  // Okuyucu alanı: odakta durur, okutulan etiketi açar. inputmode=none: ortak tablette ekran klavyesi açılmasın.
  const mesaj = el('p', { class: 'okut-mesaj', role: 'status' });
  const okut = el('input', { class: 'okut', 'data-odak': '1', type: 'text', inputmode: 'none', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': __('Etiketi okut'), placeholder: __('Okuyucuyla etiketi okut') });
  okut.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return;
    ev.preventDefault();
    const kod = okunanKod(okut.value, ekipmanlar.map((e) => e.kod));
    okut.value = '';
    if (!kod) return;
    if (ekipmanlar.some((e) => e.kod === kod)) location.hash = `#/e/${encodeURIComponent(kod)}${kq()}`;
    else mesaj.textContent = __('{0} tanınmadı: etiketi kontrol et ya da ekipmanın kutusuna dokun.', [kod]);
  });
  main.append(okut, mesaj);
  const kutular = el('div');
  const ciz = () => {
    kutular.replaceChildren();
    for (const t of D.katalog.turler) {
      const liste = ekipmanlar.filter((e) => e.tur === t.kod);
      if (!liste.length || (t.kalici && D.oturum?.rol === 'calisan')) continue;
      const gereken = [t.belge, ...(t.ekBelgeler || [])].filter(Boolean).map((k) => window.__d(D.katalog.belgeTurleri.find((b) => b.kod === k).ad));
      kutular.append(el('h2', { class: 'tur-baslik' }, `${t.ad}${gereken.length ? (' ' + __('· {0} gerekir', [gereken.join(' + ')])) : ''}`),
        el('div', { class: 'ekipman-izgara' }, liste.map((e) => {
          const sende = !!e.kimde && e.kimde.kisi === benimKod();
          const kapali = ['kullanim_disi', 'kayip', 'kontrol_gecti'].includes(e.gorunen);
          const sinif = kapali || e.kimde?.kayip ? 'kotu' : sende ? 'sende' : e.kimde ? 'dolu' : '';
          const alt = kapali ? e.gorunenAd : sende ? (e.kimde.listeBekliyor ? __('Sende · kontrol listesi bekliyor') : __('Sende · iade et')) : e.kimde ? (e.kimde.ad ? `${e.kimde.ad.split(' ')[0]} · ${saat(e.kimde.alis)}` : __('Zimmetli')) : __('Boşta');
          return el('a', { class: `ekipman-kutu ${sinif}`, href: `#/e/${e.kod}${kq()}` }, el('b', {}, e.kod), el('span', {}, alt));
        })));
    }
  };
  ciz();
  main.append(kutular);
};

/** Ekipmanın QR sayfası: teslim al ya da iade et. */
SAYFALAR.e = async (sayfa, [kod], q) => {
  const main = el('div');
  sayfa.append(main);
  const e = await api(`ekipman/${encodeURIComponent(kod)}${kq()}`);
  const kim = kimAlani();
  const basKart = (e) => el('section', { class: 'kart' }, el('div', { class: 'ekipman-bas' }, el('span', { class: 'kod' }, e.kod), el('div', {}, el('b', {}, e.ad), el('div', { class: 'soluk kucuk' }, `${e.turAd} · ${e.bolge}`)), durumRozet(e)),
    e.durum !== 'uygun' && e.durumNotu ? el('p', { class: 'oneri', translate: 'no' }, window.__d(e.durumNotu)) : null,
    e.kimde ? el('p', {}, e.kimde.ad ? __('{0} üzerinde, {1} itibarıyla ({2}).', [e.kimde.ad, tarihSaat(e.kimde.alis), sure(Date.now() - e.kimde.alis)]) : __('Zimmetli ({0}).', [tarihSaat(e.kimde.alis)])) : null,
    e.belgeler?.length ? el('p', { class: 'soluk kucuk' }, __('Teslim için {0} gerekir.', [e.belgeler.map((b) => window.__d(b.ad)).join(' + ')])) : null,
    e.kontrol.durum !== 'gerekmez' ? el('p', { class: 'kucuk' }, (__('Periyodik kontrol:') + ' '), kontrolRozet(e.kontrol), e.kontrol.sonraki ? (' ' + __('· sonraki {0}', [tarih(e.kontrol.sonraki)])) : '') : null,
    e.kontrol.durum !== 'gerekmez' ? raporSatiri(e) : null,
    el('p', { class: 'yazdirma-gizle' }, el('a', { href: '#/kiosk' + kq() }, __('← Bütün ekipman'))));
  main.append(basKart(e));
  // Denetim 2026-12-02: teslim ya da iadeden sonra baştaki kart da güncellenir (önce eski durumu gösteriyordu)
  main.tazele = async () => { try { const y = await api(`ekipman/${encodeURIComponent(kod)}${kq()}`); main.firstChild.replaceWith(basKart(y)); } catch { /* kart eski kalır, sonuç kartı doğru */ } };
  if (e.kimde?.listeBekliyor && q.get('adina') !== '1') listeFormu(main, e, kimAlani()); // ayrı kimlik alanı: aynı düğüm iade formuna taşınmasın
  if (e.kimde) iadeFormu(main, e, kim, q.get('adina') === '1', q.get('bulundu') === '1');
  else if (e.kalici) main.append(bolum(__('Bu ekipman vardiyalık değil'), null, el('p', {}, __('Tablet gibi kişiye verilen cihazlar kioskta alınmaz; depo yöneticisi tutanakla kalıcı zimmetler.'))));
  else teslimAkisi(main, e, kim);
};

function kapiListesi(sonuc) {
  return el('ol', { class: 'kapilar', 'aria-label': __('Teslim kapıları') }, [1, 2, 3, 4].map((n) => {
    const durum = sonuc.kapi === n ? 'kaldi' : sonuc.kapi == null || n < sonuc.kapi ? (n === 4 && sonuc.kapi == null && !sonuc.dorduncu ? '' : 'gecti') : '';
    const ad = { 1: __('Ekipman uygun'), 2: __('Belgen ve eğitimin tamam'), 3: __('Üzerinde aynı türden ya da başka araç yok'), 4: __('Vardiya başı kontrol') }[n];
    return el('li', { class: durum }, el('span', { class: 'im', 'aria-hidden': 'true' }, durum === 'gecti' ? '✓' : durum === 'kaldi' ? '✕' : n),
      el('div', {}, el('b', {}, ad), durum === 'kaldi' ? el('div', {}, sonuc.neden) : null, el('span', { class: 'gizli' }, durum === 'gecti' ? (' ' + __('geçti')) : durum === 'kaldi' ? (' ' + __('geçmedi')) : (' ' + __('sırada')))));
  }));
}
const NE_YAP = {
  1: __('Aynı türden boşta olan başka bir ekipman seç. Arızalıysa onarılınca yeniden açılır.'),
  2: __('Belgen yenilenene kadar bu ekipmanı alamazsın. Amirine haber ver; eğitim birimi yenileme tarihini girer.'),
  3: __('Önce üzerindekini iade et (Üzerimdekiler). Başkasının eşyası sende kaldıysa amirine söyle.'),
  4: __('Ekipman kullanım dışına alındı ve amirin listesine düştü. Aynı türden başka birini seç.'),
};

function teslimAkisi(main, e, kim) {
  const hata = hataKutusu();
  const kart = el('section', { class: 'kart' });
  const basla = el('button', { class: 'dugme', type: 'button' }, __('{0} teslim al', [e.kod]));
  kart.append(el('h2', {}, __('Teslim al')), kim.dugum, el('div', { class: 'dugmeler' }, basla), hata);
  main.append(kart);
  basla.addEventListener('click', () => islem(basla, hata, async () => {
    // Kimlik bu teslim akışı boyunca bellekte kalır (PIN bir kez girilir); akış bitince alan temizlenir.
    const kimlik = kim.kimlik();
    kim.temizle?.();
    const on = await api('teslim/on', { ...kimlik, ekipman: e.kod });
    if (!on.gecti) return sonucGoster(main, e, { tamam: false, kapi: on.kapi, neden: on.neden });
    // Kontrol listesi
    const cevap = {};
    const gonder = el('button', { class: 'dugme', type: 'submit', disabled: e.liste.length > 0 }, __('Teslim al'));
    const durumYaz = () => { gonder.disabled = e.liste.some((m) => typeof cevap[m] !== 'boolean'); uyar.classList.toggle('gizli', !Object.values(cevap).includes(false)); };
    const uyar = el('p', { class: 'form-hata gizli' }, __('"Hayır" dediğin madde bu ekipmanı kullanım dışına alır; kimse alamaz, amirin listesine düşer.'));
    const maddeler = e.liste.map((m) => {
      const ev = el('button', { type: 'button', class: 'evet', 'aria-pressed': 'false' }, __('Evet'));
      const ha = el('button', { type: 'button', class: 'hayir', 'aria-pressed': 'false' }, __('Hayır'));
      const sec = (v) => { cevap[m] = v; ev.setAttribute('aria-pressed', String(v)); ha.setAttribute('aria-pressed', String(!v)); durumYaz(); };
      ev.addEventListener('click', () => sec(true)); ha.addEventListener('click', () => sec(false));
      return el('div', { class: 'madde' }, el('span', {}, m), el('span', { class: 'evet-hayir', role: 'group', 'aria-label': m }, ev, ha));
    });
    const hata2 = hataKutusu();
    kart.replaceChildren(...dolu(el('h2', {}, __('{0}: {1} için son adım', [on.ad, e.kod])), kapiListesi({ kapi: null }), e.liste.length ? el('div', {}, el('p', { class: 'soluk kucuk' }, __('Ekipmana bakarak her maddeyi cevapla. Hepsi evet olmalı.')), maddeler) : null, uyar,
      el('form', { onsubmit: (ev) => { ev.preventDefault(); islem(gonder, hata2, async () => {
        const r = await api('teslim', { ...kimlik, ekipman: e.kod, cevaplar: cevap });
        if (!r.tamam && r.kapi === 4 && !r.hayirlar.length) throw new Error(r.neden); // eksik cevap: formda kal
        sonucGoster(main, e, r);
      }); } }, el('div', { class: 'dugmeler' }, gonder)), hata2));
  }));
}

function sonucGoster(main, e, r) {
  const bas = main.firstChild;
  if (r.tamam) {
    main.replaceChildren(bas, el('section', { class: 'kart buyuk-sonuc iyi', role: 'status' }, el('span', { class: 'im', 'aria-hidden': 'true' }, '✓'),
      el('h2', {}, __('{0} artık {1} üzerinde.', [e.kod, r.ad])),
      el('p', {}, __('Bu vardiyanın sonunda ({0}) iade et. İade ederken durumunu söyle: sağlam, hasarlı ya da eksik parça.', [saat(r.vardiyaBitis)])),
      ...(r.uyarilar || (r.uyari ? [r.uyari] : [])).map((u) => el('p', { class: 'oneri belge-uyari' }, u)),
      el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: `#/kiosk${kq()}` }, __('Başka ekipman')), el('a', { class: 'dugme ikincil', href: '#/benim' }, __('Üzerimdekiler')))));
  } else {
    main.replaceChildren(bas, el('section', { class: 'kart buyuk-sonuc kotu', role: 'alert' }, el('span', { class: 'im', 'aria-hidden': 'true' }, '✕'),
      el('h2', {}, __('{0} teslim edilmedi', [e.kod])), kapiListesi({ kapi: r.kapi, neden: r.neden }), el('p', { class: 'ne-yap' }, el('b', {}, (__('Ne yapmalıyım?') + ' ')), NE_YAP[r.kapi]),
      el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: `#/kiosk${kq()}` }, __('Başka ekipman seç')))));
  }
  main.tazele?.();
  window.scrollTo(0, 0);
}

/**
 * Vardiya değişti, araç hâlâ üzerinde: vardiya başı kontrol listesi yeniden doldurulmadan araç kullanılmaz (18 Aralık 2026
 * kararı). Yalnız aracı alan kişi doldurur (sicil + PIN; sunucu da denetler). "Hayır" ekipmanı kullanım dışına alır.
 */
function listeFormu(main, e, kim) {
  const hata = hataKutusu();
  const cevap = {};
  const gonder = el('button', { class: 'dugme', type: 'submit', disabled: true }, __('Kontrolü kaydet'));
  const uyar = el('p', { class: 'form-hata gizli' }, __('"Hayır" dediğin madde bu ekipmanı kullanım dışına alır; kullanma, hasarlı olarak iade et.'));
  const durumYaz = () => { gonder.disabled = e.liste.some((m) => typeof cevap[m] !== 'boolean'); uyar.classList.toggle('gizli', !Object.values(cevap).includes(false)); };
  const maddeler = e.liste.map((m) => {
    const ev = el('button', { type: 'button', class: 'evet', 'aria-pressed': 'false' }, __('Evet'));
    const ha = el('button', { type: 'button', class: 'hayir', 'aria-pressed': 'false' }, __('Hayır'));
    const sec = (v) => { cevap[m] = v; ev.setAttribute('aria-pressed', String(v)); ha.setAttribute('aria-pressed', String(!v)); durumYaz(); };
    ev.addEventListener('click', () => sec(true)); ha.addEventListener('click', () => sec(false));
    return el('div', { class: 'madde' }, el('span', {}, m), el('span', { class: 'evet-hayir', role: 'group', 'aria-label': m }, ev, ha));
  });
  const kart = el('form', { class: 'kart liste-yenile', onsubmit: (ev) => { ev.preventDefault(); islem(gonder, hata, async () => {
    const r = await api('liste', { ...kim.kimlik(), ekipman: e.kod, cevaplar: cevap });
    kim.temizle?.();
    kart.replaceWith(el('section', { class: `kart buyuk-sonuc ${r.tamam ? 'iyi' : 'kotu'}`, role: r.tamam ? 'status' : 'alert' }, el('span', { class: 'im', 'aria-hidden': 'true' }, r.tamam ? '✓' : '✕'),
      el('h2', {}, r.tamam ? __('{0}: bu vardiyanın kontrolü tamam.', [e.kod]) : __('{0} kullanım dışına alındı', [e.kod])),
      el('p', {}, r.tamam ? __('Vardiya sonunda ({0}) iade et.', [saat(r.vardiyaBitis)]) : r.neden)));
    main.tazele?.();
  }); } },
  el('h2', {}, __('Vardiya değişti: kontrol listesini yeniden doldur')),
  el('p', { class: 'oneri' }, __('{0} önceki vardiyadan beri üzerinde. Yeni vardiyada kullanmaya devam etmeden önce vardiya başı kontrolü yeniden yap; kontrolü yalnız aracı alan kişi doldurur.', [e.kod])),
  kim.dugum, el('p', { class: 'soluk kucuk' }, __('Ekipmana bakarak her maddeyi cevapla. Hepsi evet olmalı.')), el('div', {}, maddeler), uyar, el('div', { class: 'dugmeler' }, gonder), hata);
  main.append(kart);
}

/**
 * İade. adina: amir başkasının üzerindekini alıyor. bulundu: vardiya ekranındaki kayıp şüphesinden gelindi; aynı sorular
 * sorulur (önce tek tıkla, sormadan "sağlam" yazılıyordu), kararı giriş yapan amir verir.
 */
function iadeFormu(main, e, kim, adina, bulundu) {
  const yetkili = ['amir', 'yonetici'].includes(D.oturum?.rol);
  bulundu = bulundu && yetkili;
  const s = { durum: bulundu ? '' : 'saglam' }; // bulunan ekipmanda durum önceden seçili gelmez
  const hata = hataKutusu();
  const not = el('textarea', { maxlength: 400, placeholder: __('Ne oldu? Örnek: Ekran köşesinden çatlak, dokunmatik çalışıyor.') });
  const notKutu = el('div', { class: 'gizli' }, el('label', {}, __('Hasarı ya da eksik parçayı kısaca yaz'), not));
  // Başkası adına hasarlı/eksik iadede fotoğraf zorunlu (karar 19 Aralık 2026); sunucu da reddeder.
  const sahibiDegil = yetkili && !!e.kimde.kisi && e.kimde.kisi !== benimKod();
  const adinaIade = adina || sahibiDegil || bulundu;
  const foto = fotoSecici({ etiket: adinaIade ? __('Fotoğraf (zorunlu: kişi kendi adına yazılan hasarı görecek)') : __('Fotoğraf (önerilir)'), tur: e.tur });
  const fotoKutu = el('div', { class: 'gizli' }, foto.dugum);
  const cipler = el('div', { class: 'cipler', role: 'group', 'aria-label': __('İade durumu') }, Object.entries(D.katalog.iadeDurumlari).map(([k, a]) => el('button', {
    type: 'button', class: 'cip', 'aria-pressed': String(k === s.durum), 'data-k': k, onclick: (ev) => {
      s.durum = k; for (const b of cipler.children) b.setAttribute('aria-pressed', String(b.dataset.k === k));
      notKutu.classList.toggle('gizli', k === 'saglam'); fotoKutu.classList.toggle('gizli', k === 'saglam');
      uyari.classList.toggle('gizli', k === 'saglam');
    },
  }, a)));
  const uyari = el('p', { class: 'oneri gizli' }, __('Hasarlı ya da eksik iade ekipmanı kullanım dışına alır; onarımdan sonra aracı İSG uzmanı, öteki ekipmanı amir geri açar. Dürüst söylemek seni suçlamaz: sicil ekipmana yazılır.'));
  const dugme = el('button', { class: 'dugme', type: 'submit' }, __('{0} iade et', [e.kod]));
  // Çalışana: başkasının üzerindekini iade edemez; sunucu da sicile bakıp reddeder.
  const baskasinda = el('p', { class: 'oneri' }, __('İadeyi ekipmanı alan kişi kendisi yapar. O yoksa amir, Vardiya ekranından onun adına iade alır.'));
  main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => {
    if (!s.durum) throw new Error(__('Önce ekipmanın durumunu seç: sağlam, hasarlı ya da eksik parça.'));
    const g = { durum: s.durum, not: not.value, fotolar: s.durum === 'saglam' ? [] : await foto.al() };
    if (adinaIade && s.durum !== 'saglam' && !g.fotolar.length) throw new Error(__('Başkası adına hasarlı ya da eksik iadede en az bir fotoğraf ekle.'));
    const r = bulundu ? await api(`zimmet/${e.kimde.zimmet}/kayip`, { karar: 'bulundu', ...g }) : await api('iade', { ...kim.kimlik(), ekipman: e.kod, zimmet: e.kimde.zimmet, ...g });
    main.replaceChildren(main.firstChild, el('section', { class: `kart buyuk-sonuc ${r.kullanimDisi ? 'kotu' : 'iyi'}`, role: 'status' }, el('span', { class: 'im', 'aria-hidden': 'true' }, r.kullanimDisi ? '!' : '✓'),
      el('h2', {}, __('{0} iade alındı · {1}', [e.kod, r.durumAd])),
      el('p', {}, r.kullanimDisi ? __('Ekipman kullanım dışına alındı ve amirin listesine düştü. Teşekkürler, bir sonraki kişi arızalı ekipmanla çıkmayacak.') : r.sahibi ? __('{0} üzerinde {1} kaldı.', [r.sahibi, sure(r.sure)]) : __('{0} senin üzerindeydi. Teşekkürler.', [sure(r.sure)])),
      el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: `#/kiosk${kq()}` }, __('Kioska dön')))));
    main.tazele?.();
  }); } },
  el('h2', {}, __('İade et')),
  e.kimde.kalici ? el('p', { class: 'oneri' }, __('Kalıcı zimmet: iadeyi depo yöneticisi tutanakla alır.')) : null,
  adina || sahibiDegil ? el('p', { class: 'oneri' }, __('{0} adına iade alıyorsun (amir yetkisi).', [e.kimde.ad])) : !yetkili ? baskasinda : null,
  bulundu ? null : kim.dugum, el('label', {}, __('Ekipman nasıl?')), cipler, uyari, notKutu, fotoKutu, el('div', { class: 'dugmeler' }, dugme), hata));
}

/** Çalışanın kendi ekranı. Sicil + PIN ile açılır: kimse başkasının listesine bakamaz. */
SAYFALAR.benim = async (sayfa) => {
  const main = el('div');
  sayfa.append(main);
  const kim = kimAlani();
  const icerik = el('div');
  const hata = hataKutusu();
  const goster = async () => {
    const b = await api('benim', kim.kimlik());
    icerik.replaceChildren(
      ...dolu(bolum(__('Üzerindekiler · {0}', [b.kisi.ad]), b.acik.length ? __('Vardiya {0} {1}\'de bitiyor.', [b.vardiya.no, saat(b.vardiya.bit)]) : null,
        b.acik.length ? el('ul', { class: 'liste' }, b.acik.map((z) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.turAd),
          z.kalici ? el('span', { class: 'rozet ana' }, __('Kalıcı · {0}', [z.tutanak])) : z.kayip ? el('span', { class: 'rozet kotu' }, __('Kayıp şüphesi')) : z.listeBekliyor ? el('span', { class: 'rozet uyari' }, __('Vardiya başı kontrol bekliyor')) : null,
          z.kalici ? null : el('a', { class: 'dugme kucuk sag', href: `#/e/${z.ekipman}${kq()}` }, z.listeBekliyor ? __('Kontrolü yap') : __('İade et'))),
        el('div', { class: 'soluk kucuk' }, __('{0}\'den beri ({1})', [tarihSaat(z.alis), sure(Date.now() - z.alis)]))))) : el('p', { class: 'bos' }, __('Üzerinde ekipman yok.'))),
      b.adinaKapanan?.length ? bolum(__('Senin adına alınan iadeler'), __('Son 30 gün. Katılmıyorsan amirinle ya da depo yöneticisiyle konuş.'),
        el('ul', { class: 'liste' }, b.adinaKapanan.map((z) => el('li', { class: 'adina-kapanan' }, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', { class: 'rozet kotu' }, z.durumAd), el('span', { class: 'soluk kucuk sag' }, tarihSaat(z.tarih))),
          el('div', {}, z.durum === 'kayip' ? __('Senin adına kayıp olarak kapatıldı ({0}).', [z.kim]) : z.durum === 'eksik' ? __('Senin adına eksik parçalı iade alındı ({0}).', [z.kim]) : __('Senin adına hasarlı iade alındı ({0}).', [z.kim]), ' ', el('span', { class: 'soluk kucuk' }, __('{0} fotoğraf', [z.foto]))),
          z.not ? el('div', { class: 'kucuk', translate: 'no' }, window.__d(z.not)) : null)))) : null,
      bolum(__('Belgelerin'), __('Belgesi dolan kişiye o ekipman verilmez. Bitişe 30 gün kala sarı görünür.'),
        el('table', {}, el('tbody', {}, b.belgeler.map((x) => el('tr', { class: 'belge-satir' }, el('td', {}, x.ad),
          el('td', {}, belgeRozet(x), x.bitis ? el('span', { class: 'bitis soluk kucuk' }, tarih(x.bitis)) : null)))))),
      bolum(__('Son hareketlerin'), __('Yalnız sen ve amirin görür.'), b.son.length ? el('div', { class: 'tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, [__('Ekipman'), __('Alış'), __('İade'), __('Durum')].map((h) => el('th', {}, h)))),
        el('tbody', {}, b.son.map((z) => el('tr', {}, el('td', {}, z.ekipman), el('td', {}, tarihSaat(z.alis)), el('td', {}, z.iade_durumu === 'kayip' ? '–' : tarihSaat(z.iade)), el('td', {}, z.iade_durumu === 'kayip' ? `${z.durumAd} · ${tarihSaat(z.iade)}` : z.durumAd || '')))))) : el('p', { class: 'bos' }, __('Henüz hareket yok.')))));
  };
  main.append(sayfaBasi(__('Üzerimdekiler'), __('Şu an üzerinde ne var, belgelerin ne zaman doluyor.')));
  const dugme = el('button', { class: 'dugme', type: 'submit' }, __('Göster'));
  main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await goster(); kim.temizle?.(); }); } }, kim.dugum, el('div', { class: 'dugmeler' }, dugme), hata), icerik);
};

/** Açık zimmet satırındaki işaretler: vardiya başı kontrol bekliyor, kişinin vardiyası dışında alındı (fazla mesai olabilir). */
const zimmetIsaretleri = (z) => [
  z.listeBekliyor ? el('span', { class: 'rozet uyari' }, __('Kontrol listesi bekliyor')) : null,
  z.vardiyaDisi ? el('span', { class: 'rozet ana', title: __('Kişi kendi vardiyası dışında aldı; fazla mesai olabilir.') }, __('Vardiyası dışında aldı')) : null,
  z.saglikGecis ? el('span', { class: 'rozet uyari', title: __('Geçiş süresi bitince teslim durur.') }, z.saglikGecis.durum === 'doldu' ? __('Sağlık raporu süresi dolmuş (geçiş: {0} gün kaldı)', [z.saglikGecis.kalanGun]) : __('Sağlık raporu eksik (geçiş: {0} gün kaldı)', [z.saglikGecis.kalanGun])) : null,
];
/** Sağlık raporu geçiş süresi notu (kurum; SAGLIK_GECIS_GUN). Demoda geçiş yoktur, not çıkmaz. */
const gecisNotu = (g) => (!g || !g.gun ? null : el('p', { class: g.aktif ? 'oneri kucuk gecis-notu' : 'soluk kucuk gecis-notu' }, g.aktif
  ? __('Sağlık raporu geçiş süresi: {0} gün kaldı (bitiş {1}). Bu sürede raporu eksik ya da süresi dolmuş operatöre forklift ve reach truck verilir, uyarı çıkar; süre bitince verilmez. Süre SAGLIK_GECIS_GUN ayarıyla ({2} gün) değişir.', [g.kalanGun, tarih(g.bitis), g.gun])
  : __('Sağlık raporu geçiş süresi {0} tarihinde bitti; raporu eksik ya da süresi dolmuş operatöre forklift ve reach truck verilmez.', [tarih(g.bitis)])));
/** Kişi satırlarının kapsamı: amir yalnız kendi vardiyasının çalışanlarını görür, yönetici hepsini. */
const kapsamNotu = (k) => (k && !k.tumu ? el('p', { class: 'soluk kucuk kapsam-notu' }, k.vardiya ? __('Yalnız {0}. vardiyanın çalışanları; diğer vardiyaları depo yöneticisi görür.', [k.vardiya]) : __('Hesabında vardiya tanımlı değil; kişi satırları görünmez. Depo yöneticisine vardiyanı tanımlatın.')) : null);

/** Vardiya amirinin ekranı. */
SAYFALAR.vardiya = async (main) => {
  const v = await api('vardiya');
  const o = v.ozet;
  const cumle = [
    o.kayip ? __('{0} ekipman 12 saati geçti, iade edilmedi (kayıp şüphesi)', [o.kayip]) : null,
    o.onceki ? __('{0} ekipman önceki vardiyadan kaldı', [o.onceki]) : null,
    o.listeBekliyor ? __('{0} araçta vardiya başı kontrol yeniden bekleniyor', [o.listeBekliyor]) : null,
    o.engel ? __('son 24 saatte {0} teslim engellendi', [o.engel]) : null,
    o.kullanimDisi ? __('{0} ekipman kullanım dışı', [o.kullanimDisi]) : null,
    o.kayipEkipman ? __('{0} ekipman kayıp', [o.kayipEkipman]) : null,
    o.pinKilit ? __('{0} kişinin PIN\'i kilitli', [o.pinKilit]) : null,
  ].filter(Boolean);
  main.append(sayfaBasi(__('Vardiya {0} · {1}–{2}', [v.vardiya.no, saat(v.vardiya.bas), saat(v.vardiya.bit)]), __('Şu an sahada ne var, ne eksik, kim neden alamadı.'), el('a', { class: 'dugme ikincil', href: '#/sayim' }, __('Dolap sayımı')), el('a', { class: 'dugme ikincil', href: '#/kiosk' }, __('Kiosku aç'))),
    el('p', { class: 'ozet-cumle' }, cumle.length ? `${cumle.join('; ')}.`.replace(/^./, (c) => c.toUpperCase()) : __('Her şey yerinde: kayıp şüphesi, engel ya da kullanım dışı ekipman yok.')),
    el('div', { class: 'sayilar' },
      [[__('Bu vardiyada sahada'), o.bu, ''], [__('Önceki vardiyadan kalan'), o.onceki, o.onceki ? 'uyari' : ''], [__('Kayıp şüphesi'), o.kayip, o.kayip ? 'kotu' : ''], [__('Engel (24 saat)'), o.engel, o.engel ? 'uyari' : ''], [__('Kullanım dışı'), o.kullanimDisi, o.kullanimDisi ? 'kotu' : ''], [__('Kayıp'), o.kayipEkipman, o.kayipEkipman ? 'kotu' : '']]
        .map(([a, n, s]) => el('div', { class: `sayi ${s}` }, el('b', {}, n), el('span', {}, a)))));

  if (v.pinKilitleri?.length) {
    main.append(bolum(__('PIN kilidi'), __('Çok sayıda yanlış PIN girilen sicil {0} dakika kilitlenir. Kişiyle konuşup kimliğini doğruladıysan kilidi aç; açılış denetime yazılır. Amir bir kişinin kilidini günde en çok {1} kez açar, sonrakini depo yöneticisi açar.', [D.katalog.ayarlar.pinKilitDk ?? 15, D.katalog.ayarlar.pinAmirGunluk ?? 2]), kapsamNotu(v.kapsam),
      el('ul', { class: 'liste' }, v.pinKilitleri.map((k) => {
        const hata = hataKutusu();
        const ac = el('button', { class: 'dugme kucuk sag', type: 'button' }, __('Kilidi aç'));
        ac.addEventListener('click', () => islem(ac, hata, async () => { await api(`pin-kilidi/${encodeURIComponent(k.kisi)}/ac`, {}); toast(__('{0}: PIN kilidi açıldı.', [k.ad])); yonlendir(); }));
        // Amir bir kişinin kilidini günde en çok 2 kez açar (ek karar 19 Aralık 2026); hak dolunca düğme yerine not.
        const hakYok = k.amirAcabilir === false;
        return el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, k.ad), el('span', { class: 'rozet kotu' }, __('PIN kilidi')), el('span', { class: 'soluk kucuk' }, __('{0} dk kaldı', [k.kalanDk])), hakYok ? null : ac),
          k.bugunAcilan ? el('p', { class: 'soluk kucuk' }, hakYok ? __('Bugün {0} kez açıldı; üçüncüsünü depo yöneticisi açar.', [k.bugunAcilan]) : __('Bugün {0} kez açıldı (amir günde en çok {1} kez açar).', [k.bugunAcilan, D.katalog.ayarlar.pinAmirGunluk ?? 2])) : null, hata);
      }))));
  }
  const kayip = v.acik.filter((z) => z.grup === 'kayip');
  if (kayip.length) {
    main.append(bolum(__('Kayıp şüphesi'), __('İade edilmeden {0} saat geçti. Sahada ara; bulunursa iade al, bulunamazsa kayıp olarak işaretle (ekipman listeden düşer).', [D.katalog.ayarlar.kayipSaat]),
      el('ul', { class: 'liste' }, kayip.map((z) => kayipSatiri(z)))));
  }
  const onceki = v.acik.filter((z) => z.grup === 'onceki');
  main.append(el('div', { class: 'izgara-2' },
    el('div', {},
      bolum(__('Önceki vardiyadan iade edilmeyen'), __('Vardiyası bitti ama iade edilmedi. Kişi çıktıysa ekipmanı bulup adına iade al.'),
        onceki.length ? el('ul', { class: 'liste' }, onceki.map((z) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.ad), el('span', { class: 'soluk kucuk' }, `${tarihSaat(z.alis)} · ${sure(Date.now() - z.alis)}`), ...zimmetIsaretleri(z),
          el('a', { class: 'dugme kucuk ikincil sag', href: `#/e/${z.ekipman}?adina=1` }, __('Adına iade al')))))) : el('p', { class: 'bos' }, __('Yok.'))),
      bolum(__('Son 24 saatte engellenen teslimler'), __('Kim, neyi, hangi kapıda alamadı. Belge kapısı tekrar ediyorsa eğitim birimine haber ver.'), kapsamNotu(v.kapsam),
        v.engeller.length ? el('ul', { class: 'liste' }, v.engeller.map((g) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, g.ekipman), el('span', {}, g.ad), el('span', { class: 'rozet uyari' }, __('{0}. kapı · {1}', [g.kapi, D.katalog.kapilar[g.kapi]])), el('span', { class: 'soluk kucuk sag' }, tarihSaat(g.tarih))),
          el('div', { class: 'kucuk' }, g.neden)))) : el('p', { class: 'bos' }, __('Engel yok.'))),
      bolum(__('Bu vardiyada sahada ({0})', [o.bu]), null, v.acik.filter((z) => z.grup === 'bu').length ? el('div', { class: 'tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, [__('Ekipman'), __('Kimde'), __('Alış'), __('İade')].map((h) => el('th', {}, h)))),
        el('tbody', {}, v.acik.filter((z) => z.grup === 'bu').map((z) => el('tr', {}, el('td', {}, el('a', { href: `#/ekipman/${z.ekipman}` }, z.ekipman), ' ', el('span', { class: 'soluk kucuk' }, z.turAd)), el('td', {}, z.ad, ...zimmetIsaretleri(z)), el('td', {}, saat(z.alis)), el('td', {}, el('a', { href: `#/e/${z.ekipman}?adina=1`, 'aria-label': __('{0}: adına iade al', [z.ekipman]) }, __('Adına al'))))))))
        : el('p', { class: 'bos' }, __('Bu vardiyada henüz teslim yok.')))),
    el('div', {},
      bolum(__('Kullanım dışı ve kayıp'), __('Onarım bitince ekipmanı açıp gerekçeyle geri aç. Araçları İSG uzmanı açar.'), v.kullanimDisi.length ? el('ul', { class: 'liste' }, v.kullanimDisi.map((e) => el('li', {}, el('div', { class: 'satir-bas' }, el('a', { href: `#/ekipman/${e.kod}` }, el('b', {}, e.kod)), el('span', { class: 'rozet kotu' }, e.durumAd), e.isgBekliyor ? el('span', { class: 'rozet uyari' }, __('İSG onayı bekliyor')) : null, e.sayimda ? el('span', { class: 'rozet uyari' }, __('Sayımda yerinde bulundu')) : null, el('span', { class: 'soluk kucuk sag' }, e.tarih ? once(e.tarih) : '')),
        el('div', { class: 'kucuk', translate: 'no' }, window.__d(e.not || ''))))) : el('p', { class: 'bos' }, __('Yok.'))),
      bolum(__('Belgesi dolan ya da yaklaşan'), __('Belgesi dolan kişiye o ekipman verilmez; önceden planla.'), kapsamNotu(v.kapsam), gecisNotu(v.saglikGecisi), v.belgeUyari.length ? el('ul', { class: 'liste' }, v.belgeUyari.map((b) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, b.ad), belgeRozet(b)), el('div', { class: 'soluk kucuk' }, b.bitis ? __('{0} · {1}. vardiya · bitiş {2}', [b.belgeAd, b.vardiya, tarih(b.bitis)]) : __('{0} · {1}. vardiya · kayıt yok', [b.belgeAd, b.vardiya]))))) : el('p', { class: 'bos' }, __('Yok.'))),
      bolum(__('Periyodik kontrol'), __('Süresi geçen ya da uygunsuz çıkan ekipman teslim edilmez (1. kapı).'), v.kontrolUyari.length ? el('ul', { class: 'liste' }, v.kontrolUyari.map((k) => el('li', {}, el('div', { class: 'satir-bas' }, el('a', { href: `#/ekipman/${k.kod}` }, el('b', {}, k.kod)), kontrolRozet(k))))) : el('p', { class: 'bos' }, __('Hepsi zamanında.'))))));
};

function kayipSatiri(z) {
  const hata = hataKutusu();
  const not = el('input', { type: 'text', maxlength: 300, placeholder: __('Ör. Rampa arandı, amire söylendi.') });
  const bul = el('a', { class: 'dugme kucuk', href: `#/e/${z.ekipman}?adina=1&bulundu=1` }, __('Bulundu, iade al'));
  const kayb = el('button', { class: 'dugme kucuk tehlike', type: 'button' }, __('Kayıp olarak işaretle'));
  const foto = fotoSecici({ etiket: __('Arandığı yerin fotoğrafı (zorunlu)'), enCok: 2, sahne: 'bos-dolap' });
  const li = el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.turAd), el('span', {}, z.ad), el('span', { class: 'rozet kotu' }, sure(Date.now() - z.alis)), el('span', { class: 'soluk kucuk' }, __('alış {0}', [tarihSaat(z.alis)]))),
    el('div', { class: 'dugmeler' }, bul),
    el('label', {}, __('Bulunamadıysa: nerede arandı, kime haber verildi?'), not), foto.dugum, el('div', { class: 'dugmeler' }, kayb), hata);
  kayb.addEventListener('click', () => islem(kayb, hata, async () => {
    const fotolar = await foto.al();
    if (!fotolar.length) throw new Error(__('Arandığı yerin fotoğrafı zorunlu: kayıp, kişinin adına kapanır.'));
    await api(`zimmet/${z.id}/kayip`, { karar: 'kayip', not: not.value, fotolar });
    toast(__('{0} kayıp olarak işaretlendi.', [z.ekipman]));
    yonlendir();
  }));
  return li;
}

/**
 * Dolap sayımı, kör sayım (20 Aralık 2026 kararı): liste gösterilmez, her ekipman okutulur ya da kodu elle yazılır.
 * Eskiden dolaptaki ekipman listesi onay kutularıyla geliyordu: 13 kutuyu bakmadan işaretlemek mümkündü, sayım
 * göstermelik kalabiliyordu. Şimdi her ekipman için bir okutma (el terminalinin okuyucusu kodu yazıp Enter'a basar)
 * ya da elle bir kod: kişi ekipmanı görmeden sayıma giremez. Beklenen sayı da kayıttan önce gösterilmez.
 * Sayım kimseyi suçlamaz: eksik "aranacak", fazla "iade alınmamış" demektir. Snipe-IT "audit" karşılığı (docs/KIYAS.md).
 */
SAYFALAR.sayim = async (main) => {
  const { bolgeler } = await api('sayim');
  let secili = bolgeler[0]?.bolge;
  // Yarım kalan sayım: bölge ya da ekran değişince okutulanlar durur. Yalnız o kişinindir (kurumda oturum süresi dolup
  // başkası girse de); arada teslim edilen ya da durumu değişen ekipmanın okutması düşer ve ekranda söylenir.
  if (D.sayimTaslak?.kisi !== D.oturum.kisi) D.sayimTaslak = { kisi: D.oturum.kisi, bolge: {} };
  const iz = (e) => `${e.durum}|${e.kimde?.alis ?? ''}`;
  const dusen = {};
  for (const b of bolgeler) {
    const t = (D.sayimTaslak.bolge[b.bolge] ||= { isaret: new Map(), zaman: null });
    dusen[b.bolge] = b.ekipmanlar.filter((e) => t.isaret.has(e.kod) && t.isaret.get(e.kod) !== iz(e)).map((e) => e.kod);
    for (const kod of dusen[b.bolge]) t.isaret.delete(kod);
  }
  const alan = el('div');
  const ciz = () => {
    const b = bolgeler.find((x) => x.bolge === secili);
    const taslak = D.sayimTaslak.bolge[b.bolge], okutulan = taslak.isaret; // kaydedince boşalır
    const taslakNotu = [okutulan.size ? __('Yarım sayım: {0} ekipman okutulmuş, son okutma {1}.', [okutulan.size, saat(taslak.zaman)]) : '',
      dusen[b.bolge].length ? __('Okutması düştü, arada durumu değişti: {0}.', [dusen[b.bolge].join(', ')]) : ''].filter(Boolean);
    const sayilmaz = (e) => e.durum === 'kullanim_disi' && !e.kimde;
    const not = (e) => e.kimde ? el('span', { class: 'rozet uyari' }, __('{0} üzerinde görünüyor: iade alınmamış çıkar', [e.kimde.ad]))
      : e.durum === 'kayip' ? el('span', { class: 'rozet kotu' }, __('Kayıp işaretliydi: yerinde bulundu diye yazılır')) : null;
    const liste = el('ul', { class: 'liste sayim', 'aria-live': 'polite' });
    const sayac = el('p', { class: 'kucuk soluk' });
    const yaz = () => {
      // Son okutulan üstte: okuyucuyla çalışırken ekrana bakmadan son okutma görülür
      liste.replaceChildren(...[...okutulan.keys()].reverse().map((kod) => { const e = b.ekipmanlar.find((x) => x.kod === kod);
        return el('li', { 'data-kod': kod }, el('div', { class: 'satir-bas' }, el('b', {}, kod), el('span', { class: 'soluk kucuk' }, e.turAd), not(e),
          el('button', { type: 'button', class: 'dugme kucuk ikincil sag', 'aria-label': __('{0} okutmasını geri al', [kod]), onclick: () => { okutulan.delete(kod); taslak.zaman = Date.now(); yaz(); } }, __('Geri al')))); }));
      sayac.textContent = __('{0} ekipman okutuldu.', [okutulan.size]);
    };
    const mesaj = el('p', { class: 'okut-mesaj', role: 'status' });
    const okut = el('input', { class: 'okut', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'done',
      'aria-label': __('Ekipman kodu: okut ya da yaz'), placeholder: __('Okut ya da kodu yaz, ör. FL-03') });
    okut.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      const kod = okunanKod(okut.value, bolgeler.flatMap((x) => x.ekipmanlar.map((y) => y.kod)));
      okut.value = '';
      if (!kod) return;
      const e = b.ekipmanlar.find((x) => x.kod === kod);
      const baska = !e && bolgeler.find((x) => x.ekipmanlar.some((y) => y.kod === kod));
      if (!e) return void (mesaj.textContent = baska ? __('{0} bu bölgenin değil ({1}); o bölgenin sayımında okut.', [kod, window.__d(baska.bolge)]) : __('{0} tanınmadı: etiketi kontrol et ya da kodu yeniden yaz.', [kod]));
      if (sayilmaz(e)) return void (mesaj.textContent = __('{0} kullanım dışı (onarımda olabilir): sayıma girmez.', [kod]));
      if (okutulan.has(kod)) return void (mesaj.textContent = __('{0} zaten okutuldu.', [kod]));
      okutulan.set(kod, iz(e)); taslak.zaman = Date.now();
      mesaj.textContent = __('{0} okutuldu.', [kod]);
      yaz();
    });
    const hata = hataKutusu(), sonuc = el('div');
    const kaydet = el('button', { class: 'dugme', type: 'button', onclick: () => islem(kaydet, hata, async () => {
      const r = await api('sayim', { bolge: b.bolge, bulunan: [...okutulan.keys()] });
      okutulan.clear(); yaz();
      sonuc.replaceChildren(el('div', { class: `kart ${r.tamam ? '' : 'uyari-kenar'}` },
        el('h3', {}, r.tamam ? __('{0}: her şey yerinde', [r.id]) : __('{0}: {1} eksik, {2} iade alınmamış', [r.id, r.eksik.length, r.fazla.length])),
        el('p', { class: 'kucuk' }, __('{0} ekipman beklendi, {1} yerinde bulundu.', [r.beklenen, r.bulunan])),
        r.kayipBulunan.length ? el('div', {}, el('b', {}, __('Kayıp işaretliydi, yerinde bulundu')), el('ul', { class: 'liste' }, r.kayipBulunan.map((kod) => el('li', {}, el('b', {}, kod), ' ', el('a', { class: 'dugme kucuk ikincil sag', href: `#/ekipman/${kod}` }, __('Aç ve geri al')))))) : null,
        r.eksik.length ? el('div', {}, el('b', {}, __('Yerinde değil (aranacak)')), el('ul', { class: 'liste' }, r.eksik.map((x) => el('li', {}, el('a', { href: `#/ekipman/${x.kod}` }, el('b', {}, x.kod)), ' ',
          el('span', { class: 'soluk kucuk' }, x.sonKimde ? __('son iade eden {0}, {1}', [x.sonKimde, tarihSaat(x.sonIade)]) : __('iade kaydı yok')))))) : null,
        r.fazla.length ? el('div', {}, el('b', {}, __('Yerinde ama sistemde birinin üzerinde')), el('ul', { class: 'liste' }, r.fazla.map((x) => el('li', {}, el('b', {}, x.kod), ' ',
          el('span', { class: 'soluk kucuk' }, `${x.kimde} · ${tarihSaat(x.alis)}`), el('a', { class: 'dugme kucuk ikincil sag', href: `#/e/${x.kod}?adina=1` }, __('Adına iade al')))))) : null));
      toast(r.tamam ? __('Sayım kaydedildi: her şey yerinde.') : __('Sayım kaydedildi.'));
    }) }, __('Sayımı kaydet'));
    const son = b.sonSayim;
    alan.replaceChildren(
      bolum(window.__d(b.bolge), son ? __('Son sayım {0} saat önce, {1}{2}.', [son.saatOnce, son.kim, son.eksik.length ? (' ' + __('· {0} eksik: {1}', [son.eksik.length, son.eksik.join(', ')])) : (' ' + __('· eksik yoktu'))]) : __('Bu bölge henüz sayılmadı.'),
        taslakNotu.length ? el('p', { class: 'oneri sayim-taslak' }, taslakNotu.map((x) => el('span', {}, x, ' '))) : null,
        el('label', { class: 'alan' }, el('span', {}, __('Ekipman kodu')), okut), mesaj, sayac, liste,
        el('div', { class: 'dugmeler' }, kaydet), hata),
      sonuc);
    yaz();
    okut.focus();
  };
  const cipler = el('div', { class: 'cipler', role: 'group', 'aria-label': __('Bölge') }, bolgeler.map((b) => el('button', { type: 'button', class: 'cip', 'aria-pressed': String(b.bolge === secili), 'data-b': b.bolge, onclick: () => {
    secili = b.bolge; for (const c of cipler.children) c.setAttribute('aria-pressed', String(c.dataset.b === secili)); ciz();
  } }, b.bolge)));
  main.append(sayfaBasi(__('Dolap sayımı'), __('Kör sayım: her ekipmanı okut ya da kodunu yaz; liste gösterilmez. Kayıttan sonra sistemdekiyle karşılaştırılır: kimsenin üzerinde görünmeyen ama okutulmayan ekipman "aranacak", birinin üzerinde görünüp okutulan ekipman "iade alınmamış" çıkar.'), el('a', { class: 'dugme ikincil', href: '#/vardiya' }, __('Vardiya ekranı'))),
    el('div', { class: 'kart' }, cipler), alan);
  ciz();
};

/** İSG uzmanının ekranı: kullanım dışına düşmüş, onayını bekleyen araçlar. */
SAYFALAR.onay = async (main) => {
  const bekleyen = (await api('envanter')).ekipmanlar.filter((e) => e.isgBekliyor);
  main.append(sayfaBasi(__('Araç onayı'), __('Kullanım dışındaki aracı onarımdan sonra kontrol et; uygunsa yeniden kullanıma aç. Senin onayın olmadan kimse alamaz.')),
    bolum(__('Onayını bekleyen araçlar ({0})', [bekleyen.length]), null, bekleyen.length ? el('ul', { class: 'liste' }, bekleyen.map((e) => el('li', {}, el('div', { class: 'satir-bas' }, el('a', { href: `#/ekipman/${e.kod}` }, el('b', {}, e.kod)), el('span', { class: 'soluk kucuk' }, e.turAd), kontrolRozet(e.kontrol)),
      el('div', { class: 'kucuk', translate: 'no' }, window.__d(e.durumNotu || ''))))) : el('p', { class: 'bos' }, __('Onay bekleyen araç yok.'))));
};
SAYFALAR.envanter = async (main) => {
  const { ekipmanlar } = await api('envanter');
  const s = { tur: '', sorun: false };
  const tablo = el('div', { class: 'kart tablo-sar' });
  const ciz = () => {
    const liste = ekipmanlar.filter((e) => (!s.tur || e.tur === s.tur) && (!s.sorun || e.durum !== 'uygun' || e.kimde?.kayip || ['gecti', 'yok', 'uygunsuz', 'yaklasiyor'].includes(e.kontrol.durum)));
    tablo.replaceChildren(kartTablo([__('Kod'), __('Tür'), __('Durum'), __('Kimde'), __('Periyodik kontrol'), __('Hasar (60 gün)')],
      liste.map((e) => el('tr', {}, el('td', {}, el('a', { href: `#/ekipman/${e.kod}` }, el('b', {}, e.kod))), el('td', {}, e.turAd), el('td', {}, durumRozet(e)),
        el('td', {}, e.kimde ? `${e.kimde.ad} · ${tarihSaat(e.kimde.alis)}` : el('span', { class: 'soluk' }, '–')), el('td', {}, kontrolRozet(e.kontrol)), el('td', { class: 'sayi-h' }, e.hasar60 || '')))), el('p', { class: 'soluk kucuk' }, __('{0} ekipman', [liste.length])));
  };
  const cipler = el('div', { class: 'cipler', role: 'group', 'aria-label': __('Tür') }, [['', __('Hepsi')], ...D.katalog.turler.map((t) => [t.kod, t.ad])].map(([k, a]) => el('button', { type: 'button', class: 'cip', 'aria-pressed': String(k === ''), 'data-k': k, onclick: () => {
    s.tur = k; for (const b of cipler.children) b.setAttribute('aria-pressed', String(b.dataset.k === k)); ciz();
  } }, a)));
  const sorun = el('label', { class: 'satir' }, el('input', { type: 'checkbox', onchange: (e) => { s.sorun = e.target.checked; ciz(); } }), __('Yalnız sorunlular (kullanım dışı, kayıp şüphesi, kontrolü yaklaşan ya da geçen)'));
  main.append(sayfaBasi(__('Envanter'), __('{0} paylaşımlı ekipman: durumu, kimde olduğu, kontrolü.', [ekipmanlar.length]), el('a', { class: 'dugme ikincil', href: '#/etiketler' }, __('QR etiketlerini yazdır')), disaAktar('api/disa/envanter.csv')), el('div', { class: 'kart' }, cipler, sorun), tablo);
  ciz();
};

SAYFALAR.ekipman = async (sayfa, [kod]) => {
  const main = el('div');
  sayfa.append(main);
  const yukle = async () => {
    const e = await api(`ekipman/${encodeURIComponent(kod)}/gecmis`);
    const yetkili = ['amir', 'isg', 'yonetici'].includes(D.oturum.rol);
    const OLAY = { hasar: __('Hasarlı iade'), eksik: __('Eksik parça'), kullanim_disi: __('Kullanım dışı'), geri_acildi: __('Geri açıldı'), kayip: __('Kayıp'), bulundu: __('Bulundu'), kontrol: __('Periyodik kontrol'), sayim_eksik: __('Sayımda yoktu'), sayim_fazla: __('Sayımda yerindeydi, iade alınmamış'), sayim_kayip: __('Sayımda yerinde bulundu') };
    main.replaceChildren(...[
      el('section', { class: 'kart' }, el('div', { class: 'ekipman-bas' }, el('span', { class: 'kod' }, e.kod), el('div', {}, el('b', {}, e.ad), el('div', { class: 'soluk kucuk' }, `${e.turAd} · ${e.bolge}`)), durumRozet(e)),
        e.durumNotu ? el('p', { class: 'oneri', translate: 'no' }, window.__d(e.durumNotu)) : null,
        e.kimde ? el('p', {}, __('Şu an {0} üzerinde ({1}).', [e.kimde.ad, tarihSaat(e.kimde.alis)])) : null,
        el('div', { class: 'sayilar' }, el('div', { class: 'sayi' }, el('b', {}, e.kullanim.teslim30), el('span', {}, __('teslim (30 gün)'))), el('div', { class: 'sayi' }, el('b', {}, yuzdeIsareti(e.kullanim.oran)), el('span', {}, __('zamanın bu kadarında birinin üzerinde'))),
          el('div', { class: `sayi ${e.olaylar.filter((o) => ['hasar', 'eksik'].includes(o.tur)).length ? 'uyari' : ''}` }, el('b', {}, e.olaylar.filter((o) => ['hasar', 'eksik'].includes(o.tur)).length), el('span', {}, __('hasar/eksik (tüm geçmiş)')))),
        e.kontrol.durum !== 'gerekmez' ? el('p', {}, (__('Periyodik kontrol:') + ' '), kontrolRozet(e.kontrol), e.kontrol.durum === 'uygunsuz' ? (' ' + __('· {0} · yeni bir uygun kontrol girilmeden açılmaz', [tarih(e.kontrol.tarih)])) : (' ' + __('· son {0}{1}', [tarih(e.sonKontrol), e.kontrol.sonraki ? (' ' + __('· sonraki {0}', [tarih(e.kontrol.sonraki)])) : '']))) : null,
        e.kontrol.durum !== 'gerekmez' ? raporSatiri(e) : null,
        el('div', { class: 'dugmeler' }, el('a', { class: 'dugme ikincil kucuk', href: `#/e/${e.kod}` }, __('Kiosk sayfası')), el('a', { class: 'dugme ikincil kucuk', href: `#/etiketler?kod=${e.kod}` }, __('QR etiketi')))),
      yetkili ? durumFormu(e, yukle) : null,
      ['amir', 'yonetici'].includes(D.oturum.rol) && e.durum !== 'kayip' ? hasarFormu(e, yukle) : null,
      yetkili && e.kontrol.durum !== 'gerekmez' ? kontrolFormu(e, yukle) : null,
      bolum(__('Olaylar'), __('Hasar, kullanım dışı, geri açma, kayıp ve periyodik kontrol. Sicil ekipmana bağlıdır.'), e.olaylar.length ? el('ul', { class: 'zaman' }, e.olaylar.map((o) => el('li', {},
        el('div', {}, el('b', {}, o.sonradan ? __('Sonradan bulunan hasar') : OLAY[o.tur] || o.tur), ' · ', tarihSaat(o.tarih), ' · ', el('span', { class: 'soluk' }, o.kimAd)), o.not ? el('div', { class: 'kucuk', translate: 'no' }, window.__d(o.not)) : null, fotoSira(o.fotolar)))) : el('p', { class: 'bos' }, __('Olay yok.'))),
      bolum(__('Son hareketler'), __('En yeni 10 hareket; daha eskiler aşağıda açılır.'), hareketTablosu(e.hareketler.slice(0, 10)),
        e.hareketler.length > 10 ? el('details', {}, el('summary', {}, __('Önceki {0} hareket', [e.hareketler.length - 10])), hareketTablosu(e.hareketler.slice(10))) : null),
    ].filter(Boolean));
  };
  await yukle();
};

function hareketTablosu(liste) {
  // Kayıp kararıyla kapanan zimmet iade edilmemiştir: iade ve süre boş kalır, karar günü durumda yazar
  const kayip = (z) => z.durum === 'kayip';
  return el('div', { class: 'tablo-sar' }, kartTablo([__('Kim'), __('Alış'), __('İade'), __('Süre'), __('Durum')], liste.map((z) => el('tr', {},
    el('td', {}, z.ad, z.kalici ? el('span', { class: 'rozet ana' }, z.tutanak) : null), el('td', {}, tarihSaat(z.alis)),
    el('td', {}, kayip(z) ? '–' : z.iade ? tarihSaat(z.iade) : el('span', { class: 'rozet ana' }, __('Açık'))),
    el('td', {}, kayip(z) ? '–' : sure((z.iade || Date.now()) - z.alis)),
    el('td', {}, z.durumAd ? el('span', { class: `rozet ${z.durum === 'saglam' ? 'iyi' : 'kotu'}` }, kayip(z) ? `${window.__d(z.durumAd)} · ${tarihSaat(z.iade)}` : z.durumAd) : '',
      z.teslimNotu ? el('div', { class: 'kucuk' }, (__('Teslim notu:') + ' '), el('span', { translate: 'no' }, z.teslimNotu)) : null,
      z.not ? el('div', { class: 'kucuk', translate: 'no' }, window.__d(z.not)) : null,
      z.iadeEden ? el('div', { class: 'soluk kucuk' }, kayip(z) ? __('Kararı veren: {0}', [z.iadeEden]) : __('İadeyi alan: {0}', [z.iadeEden])) : null, fotoSira(z.fotolar))))));
}

function durumFormu(e, yenile) {
  // Kullanım dışı aracı yalnız İSG uzmanı açar (sunucu da reddeder): öteki roller form yerine kimi beklediğini görür
  if (e.isgBekliyor && D.oturum.rol !== 'isg') return el('section', { class: 'kart' }, el('h2', {}, __('İSG onayı bekliyor')), el('p', {}, __('Onarımdan sonra aracı İSG uzmanı kontrol eder ve yeniden kullanıma açar.')));
  const hedef = e.durum === 'uygun' ? 'kullanim_disi' : 'uygun';
  const not = el('input', { type: 'text', maxlength: 300, placeholder: hedef === 'uygun' ? __('Ne yapıldı? Ör. Ekran değişti, servis kontrol etti.') : __('Neden? Ör. Fren sesi geliyor, servise gidecek.') });
  const hata = hataKutusu();
  const muayeneGerek = hedef === 'uygun' && e.tur === 'kemer' && e.durum === 'kullanim_disi';
  const muayene = el('input', { type: 'checkbox' });
  // Hasarı bildiren kişi geri açamaz (sunucu da reddeder): düğme kapalı, kimin açacağı yazar
  const kendiHasari = hedef === 'uygun' && !!e.hasarBildiren?.sen;
  const dugme = el('button', { class: `dugme ${hedef === 'uygun' ? '' : 'tehlike'}`, type: 'submit', disabled: kendiHasari }, hedef === 'uygun' ? (e.durum === 'kayip' ? __('Bulundu, geri aç') : __('Onarıldı, geri aç')) : __('Kullanım dışına al'));
  return el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api(`ekipman/${e.kod}/durum`, { durum: hedef, not: not.value, ...(muayeneGerek ? { yetkiliMuayene: muayene.checked } : {}) }); toast(__('Kaydedildi.')); await yenile(); }); } },
    el('h2', {}, hedef === 'uygun' ? __('Geri aç') : __('Kullanım dışına al')), el('p', { class: 'soluk kucuk' }, hedef === 'uygun' ? __('Gerekçe olay geçmişine yazılır.') : __('Kullanım dışı ekipman kioskta alınamaz (1. kapı).')),
    kendiHasari ? el('p', { class: 'oneri' }, __('Hasarı sen bildirdin; bu ekipmanı başka bir amir ya da depo yöneticisi geri açar.')) : null,
    el('label', {}, __('Gerekçe'), not),
    muayeneGerek ? el('label', { class: 'satir' }, muayene, __('Yetkili kişi kemeri muayene etti ve yazılı onay verdi (EN 365)')) : null,
    el('div', { class: 'dugmeler' }, dugme), hata);
}
/** Ekipman el değiştirdikten sonra görülen hasar: kişiye bağlanmadan ekipmanın siciline yazılır (sunucu: hasarEkle). */
function hasarFormu(e, yenile) {
  const not = el('textarea', { rows: 2, maxlength: 400, placeholder: __('Ör. Ekranın köşesi çatlak.') });
  const foto = fotoSecici({ tur: e.tur });
  const hata = hataKutusu();
  const dugme = el('button', { class: 'dugme tehlike', type: 'submit' }, __('Hasarı sicile yaz'));
  return el('details', { class: 'kart' }, el('summary', {}, __('Sonradan bulunan hasarı yaz')),
    el('form', { onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api(`ekipman/${e.kod}/hasar`, { not: not.value, fotolar: await foto.al() }); toast(__('Hasar ekipmanın siciline yazıldı.')); await yenile(); }); } },
      el('p', { class: 'soluk kucuk' }, __('İade kapandıktan sonra görülen hasar ekipmanın geçmişine yazılır; önceki kullanan gösterilmez, kaydı girenin adı yazar.'),
        e.durum === 'uygun' ? ' ' + __('Kaydedince ekipman kullanım dışına geçer.') : null, e.kimde ? ' ' + __('Ekipman şu an {0} üzerinde: kullanmasın, iadesini al.', [e.kimde.ad]) : null),
      el('label', {}, __('Hasar'), not), foto.dugum, el('div', { class: 'dugmeler' }, dugme), hata));
}
/** Son periyodik kontrol raporu: işletme dışında kullanılan ekipmanla birlikte son raporun bulunması gerekir (QR ekranında görünür). */
function raporSatiri(e) {
  const r = e.sonRapor;
  if (r?.uygunsuz) return el('p', { class: 'kucuk' }, __('Uygunsuz rapor: {0} · {1}', [r.no || __('numarasız'), tarih(e.sonKontrol)]));
  if (!r) return e.sonKontrol ? el('p', { class: 'soluk kucuk' }, __('Son rapor: ayrıntısı girilmemiş (rapor no, imza türü).')) : null;
  return el('p', { class: 'kucuk' }, __('Son rapor: {0} · {1} · {2}{3}', [r.no || __('numarasız'), tarih(e.sonKontrol), r.imzaAd || '', r.katip ? (' ' + __('· İSG-KATİP sözleşmeli')) : '']));
}

function kontrolFormu(e, yenile) {
  const t = el('input', { type: 'date', value: isoGun(), max: isoGun() });
  const uygun = el('select', {}, el('option', { value: 'evet' }, __('Uygun')), el('option', { value: 'hayir' }, __('Uygunsuz (kullanım dışına al)')));
  const raporNo = el('input', { type: 'text', maxlength: 40, placeholder: __('Ör. PK-2026-114') });
  const imza = el('select', {}, el('option', { value: '' }, __('Seç')), Object.entries(D.katalog.imzaTurleri).map(([k, v]) => el('option', { value: k }, v)));
  const katip = el('input', { type: 'checkbox' });
  const not = el('input', { type: 'text', maxlength: 300, placeholder: __('Uygunsuzluk ya da kısa not') });
  const imzaAlani = el('label', {}, __('İmza türü'), imza);
  const raporAlanlari = el('div', {}, el('label', { class: 'satir' }, katip, __('Raporu düzenleyen kişinin İSG-KATİP\'te bu iş yeriyle sözleşmesi var')),
    el('p', { class: 'soluk kucuk' }, __('Sözleşmesiz düzenlenen periyodik kontrol raporu geçersizdir (23 Aralık 2025 yönetmelik değişikliği). Güvenli e-imzalı rapor geçerlidir. Uygulamadan önce kurumunuzun İSG uzmanına danışın.')));
  uygun.addEventListener('change', () => { raporAlanlari.hidden = imzaAlani.hidden = uygun.value !== 'evet'; }); // uygunsuz raporun da numarası tutulur
  const hata = hataKutusu();
  const dugme = el('button', { class: 'dugme', type: 'submit' }, __('Kontrolü kaydet'));
  return el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { const r = await api(`ekipman/${e.kod}/kontrol`, { tarih: t.value, uygun: uygun.value === 'evet', not: not.value, raporNo: raporNo.value, imza: imza.value, katip: katip.checked }); toast(r.yalnizGecmis ? __('Geçmişe yazıldı. Daha yeni tarihli kontrol geçerli kaldı.') : __('Kontrol kaydedildi.')); await yenile(); }); } },
    el('h2', {}, __('Periyodik kontrol gir')), el('p', { class: 'soluk kucuk' }, __('{0} için {1} ayda bir. Kontrolü yetkili kişi yapar; burada sonucu, tarihini ve raporu kaydedersin.', [e.turAd, D.katalog.turler.find((x) => x.kod === e.tur).periyotAy])),
    el('div', { class: 'ucluk' }, el('label', {}, __('Tarih'), t), el('label', {}, __('Sonuç'), uygun), el('label', {}, __('Not'), not)), el('div', { class: 'ucluk' }, el('label', {}, __('Rapor no'), raporNo), imzaAlani), raporAlanlari, el('div', { class: 'dugmeler' }, dugme), hata);
}

SAYFALAR.hasar = async (main) => {
  const h = await api('hasar');
  main.append(sayfaBasi(__('Hasar sicili'), __('Son {0} günde hasarlı ya da eksik parçayla dönen ya da sonradan hasarı bulunan ekipman. Teslim alırken kontrolde bulunan kusur burada sayılmaz; ekipmanın olaylarında durur.', [h.gun]), disaAktar('api/disa/hasar.csv')),
    el('p', { class: 'ozet-cumle' }, h.satirlar.length ? __('{0} öne çıkıyor: {1} teslimde {2} hasar. Tekrar eden hasar çoğu zaman ekipmanın yenilenme zamanının geldiğini söyler.', [h.satirlar[0].kod, h.satirlar[0].teslim, h.satirlar[0].hasar]) : __('Son 60 günde hasar kaydı yok.')),
    el('div', { class: 'kart tablo-sar' }, kartTablo([__('Ekipman'), __('Tür'), __('Hasar'), __('Teslim'), __('Oran'), __('Son not'), __('Şu an')],
      h.satirlar.map((r) => el('tr', {}, el('td', {}, el('a', { href: `#/ekipman/${r.kod}` }, el('b', {}, r.kod))), el('td', {}, r.turAd), el('td', { class: 'sayi-h' }, r.hasar), el('td', { class: 'sayi-h' }, r.teslim),
        el('td', { class: 'sayi-h' }, r.oran == null ? '–' : yuzdeIsareti(sayi(r.oran))), el('td', { class: 'kucuk' }, el('span', { translate: 'no' }, window.__d(r.sonNot || '')), el('div', { class: 'soluk' }, once(r.sonTarih))), el('td', {}, el('span', { class: `rozet ${DURUM_SINIF[r.gorunen]}` }, r.durumAd), r.onarim ? el('div', { class: 'soluk kucuk' }, __('Onarılıp açıldı: {0}', [tarih(r.onarim)])) : null))))),
    el('details', { class: 'kart' }, el('summary', {}, __('Neden kişiye göre sıralama yok?')),
      el('p', {}, __('Zimmet bir izleme aracı değil. Hasarı çoğu zaman ekipmanın yaşı, kullanım yoğunluğu ya da hangi işte kullanıldığı açıklar; kişiye göre sıralama insanları hasarı saklamaya iter ve sicil boşalır. Kimin hangi ekipmanı aldığı ekipmanın kendi geçmişinde durur: bir olay incelemesi gerektiğinde oradan bakılır.'))));
};

/** Kişi adına kayıt açan formda kişi önceden seçili gelmez: dokunulmadan gönderilen form listedeki ilk kişiye kayıt yazmasın. */
const kisiSecimi = (kisiler) => el('select', { required: true }, el('option', { value: '' }, __('Seç')), kisiler.map(([kod, ad]) => el('option', { value: kod }, ad)));

SAYFALAR.belgeler = async (main) => {
  const b = await api('belgeler');
  const yonetici = D.oturum.rol === 'yonetici';
  // main.append yerel DOM işlevidir: null'ı "null" metni olarak ekler (el() gibi atlamaz); boş notlar süzülür.
  main.append(...[sayfaBasi(__('Yetki belgeleri'), __('Kişi × belge. Belgesi dolan kişiye o ekipman verilmez (2. kapı).')), kapsamNotu(b.kapsam), gecisNotu(b.saglikGecisi),
    b.turler.some((t) => t.kurumBelirler) ? el('p', { class: 'soluk kucuk' }, b.turler.filter((t) => t.kurumBelirler).map((t) => __('{0}: yenileme süresini kurum (işyeri hekimi) belirler; önerilen {1} ay.', [window.__d(t.ad), t.gecerlilikAy])).join(' ')) : null,
    el('div', { class: 'kart tablo-sar' }, kartTablo([__('Kişi'), __('Vardiya'), ...b.turler.map((t) => t.ad)],
      b.kisiler.map((k) => el('tr', {}, el('td', {}, k.ad, el('div', { class: 'soluk kucuk' }, k.sicil)), el('td', {}, k.vardiya), b.turler.map((t) => el('td', {}, belgeRozet(k.belgeler[t.kod]), k.belgeler[t.kod].bitis ? el('div', { class: 'soluk kucuk' }, tarih(k.belgeler[t.kod].bitis)) : null)))), { class: 'belge-tablo' }))].filter(Boolean));
  if (yonetici) {
    const kisi = kisiSecimi(b.kisiler.map((k) => [k.kod, k.ad]));
    const tur = el('select', {}, b.turler.map((t) => el('option', { value: t.kod }, t.ad)));
    const bitis = el('input', { type: 'date', min: isoGun() });
    const no = el('input', { type: 'text', maxlength: 40, placeholder: __('İsteğe bağlı') });
    const oner = () => { const t = b.turler.find((x) => x.kod === tur.value); bitis.value = isoGun(Date.now() + t.gecerlilikAy * 30.44 * 86_400_000); };
    tur.addEventListener('change', oner); oner();
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme', type: 'submit' }, __('Belgeyi kaydet'));
    main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api('belgeler', { kisi: kisi.value, tur: tur.value, bitis: bitis.value, belgeNo: no.value }); toast(__('Belge kaydedildi.')); yonlendir(); }); } },
      el('h2', {}, __('Belge gir ya da yenile')), el('p', { class: 'soluk kucuk' }, __('Bitiş tarihi türün kurum kuralına göre önerilir; belgedeki tarihi gir. Eski kayıt silinmez, son girilen geçerlidir.')),
      el('div', { class: 'ucluk' }, el('label', {}, __('Kişi'), kisi), el('label', {}, __('Belge'), tur), el('label', {}, __('Bitiş'), bitis)), el('label', {}, __('Belge numarası'), no), el('div', { class: 'dugmeler' }, dugme), hata));
    // Yanlış girilen ya da geri alınan belge (ZIM-02): gerekçeyle iptal; kişi o ekipmanı yeni belge girilene kadar alamaz.
    const iKisi = kisiSecimi(b.kisiler.map((k) => [k.kod, k.ad]));
    const iTur = el('select', {}, b.turler.map((t) => el('option', { value: t.kod }, t.ad)));
    const iNeden = el('input', { type: 'text', maxlength: 200, placeholder: __('Ör. Bitiş yılı yanlış girildi') });
    const iHata = hataKutusu();
    const iDugme = el('button', { class: 'dugme ikincil', type: 'submit' }, __('Belgeyi iptal et'));
    main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(iDugme, iHata, async () => {
      const r = await api('belgeler/iptal', { kisi: iKisi.value, tur: iTur.value, gerekce: iNeden.value });
      toast(r.uzerinde.length ? __('Belge iptal edildi. {0} hâlâ {1} üzerinde: iade almayı unutma.', [r.ad, r.uzerinde.join(', ')]) : __('Belge iptal edildi.')); yonlendir(); }); } },
    el('h2', {}, __('Belge iptali')), el('p', { class: 'soluk kucuk' }, __('Yanlış girilen ya da geri alınan belge için. Kayıt silinmez; kişi yeni belge girilene kadar o belgeyi isteyen ekipmanı alamaz.')),
    el('div', { class: 'ucluk' }, el('label', {}, __('Kişi'), iKisi), el('label', {}, __('Belge'), iTur), el('label', {}, __('Gerekçe'), iNeden)), el('div', { class: 'dugmeler' }, iDugme), iHata));
  }
  main.append(egitimSartlariBolumu(b, yonetici));
};

/** İşe dönüş eğitimi şartları: açıkken o kişiye belge isteyen ekipman verilmez (2. kapı). */
function egitimSartlariBolumu(b, yonetici) {
  const acik = b.egitimSartlari.filter((s) => s.egitim == null);
  const kapali = b.egitimSartlari.filter((s) => s.egitim != null);
  const satir = (s) => el('li', {}, el('b', {}, s.ad), (' ' + __('· {0} · dönüş {1} ·', [s.sebepAd, tarih(s.baslangic)]) + ' '),
    s.egitim == null ? el('span', { class: 'rozet kotu' }, __('{0} bekleniyor', [s.egitimAd])) : el('span', { class: 'rozet iyi' }, __('{0} verildi {1}', [s.egitimAd, tarih(s.egitim)])),
    yonetici && s.egitim == null ? egitimVerildiFormu(s) : null);
  const kart = el('section', { class: 'kart' }, el('h2', {}, __('İşe dönüş eğitimi')),
    el('p', { class: 'soluk kucuk' }, __('6 aydan uzun ayrılıktan dönen çalışana bilgi yenileme, iş kazası ya da meslek hastalığı sonrası işe dönen çalışana ilave eğitim verilir (2 Nisan 2026 eğitim yönetmeliği). Şart açıkken belge isteyen ekipman (forklift, reach truck, transpalet, emniyet kemeri) verilmez. Hangi ekipman için şart sayılacağını kurumunuzun İSG uzmanıyla belirleyin.')),
    acik.length || kapali.length ? el('ul', { class: 'liste' }, [...acik, ...kapali].map(satir)) : el('p', { class: 'soluk' }, __('Açık şart yok.')));
  if (yonetici) {
    const kisi = kisiSecimi(b.kisiler.map((k) => [k.kod, k.ad]));
    const sebep = el('select', {}, Object.entries(D.katalog.egitimSebepleri).map(([k, v]) => el('option', { value: k }, v.ad)));
    const bas = el('input', { type: 'date', value: isoGun() });
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme ikincil', type: 'submit' }, __('Şart koy'));
    kart.append(el('form', { onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api('egitim-sarti', { kisi: kisi.value, sebep: sebep.value, baslangic: bas.value }); toast(__('Şart kaydedildi.')); yonlendir(); }); } },
      el('h3', {}, __('Şart koy')), el('div', { class: 'ucluk' }, el('label', {}, __('Kişi'), kisi), el('label', {}, __('Sebep'), sebep), el('label', {}, __('İşe dönüş'), bas)), el('div', { class: 'dugmeler' }, dugme), hata));
  }
  return kart;
}

function egitimVerildiFormu(s) {
  const t = el('input', { type: 'date', value: isoGun(), max: isoGun(), 'aria-label': __('Eğitim tarihi') });
  const hata = hataKutusu();
  const dugme = el('button', { class: 'dugme metin', type: 'submit' }, __('Eğitim verildi'));
  return el('form', { class: 'satir-ici', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api(`egitim-sarti/${s.id}/verildi`, { tarih: t.value }); toast(__('Eğitim kaydedildi; teslim kapısı açıldı.')); yonlendir(); }); } }, ' ', t, ' ', dugme, hata);
}

SAYFALAR.kalici = async (main) => {
  const k = await api('kalici');
  const yonetici = D.oturum.rol === 'yonetici';
  main.append(sayfaBasi(__('Kalıcı zimmet'), __('Tablet gibi kişiye uzun süreli verilen cihazlar. Teslim ve iade tutanakla yapılır.')),
    ...(k.saltOkunur ? [el('p', { class: 'soluk kucuk' }, __('Salt okunur: kalıcı zimmeti depo yöneticisi verir ve iadesini alır.'))] : []),
    bolum(__('Zimmetli'), null, k.acik.length ? el('ul', { class: 'liste' }, k.acik.map((z) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.ad), el('span', { class: 'rozet ana' }, z.tutanak), el('span', { class: 'soluk kucuk' }, tarih(z.alis)),
      el('span', { class: 'sag dugmeler' }, el('a', { class: 'dugme kucuk ikincil', href: `#/tutanak/${z.id}` }, __('Tutanak')), yonetici ? el('a', { class: 'dugme kucuk ikincil', href: `#/e/${z.ekipman}?adina=1` }, __('İade al')) : null))))) : el('p', { class: 'bos' }, __('Kalıcı zimmet yok.'))));
  if (yonetici) {
    const ekip = el('select', {}, k.bosta.filter((e) => e.durum === 'uygun').map((e) => el('option', { value: e.kod }, `${e.kod} · ${e.ad}`)));
    const kisi = kisiSecimi(k.kisiler.map((x) => [x.kod, `${x.ad} (${window.__d(D.katalog.roller[x.rol])})`]));
    const not = el('input', { type: 'text', maxlength: 300, placeholder: __('Aksesuar, seri no… (tutanağa yazılır)') });
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme', type: 'submit', disabled: !ekip.options.length }, __('Zimmetle ve tutanağı aç'));
    main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { const r = await api('kalici', { ekipman: ekip.value, kisi: kisi.value, not: not.value }); location.hash = `#/tutanak/${r.id}`; }); } },
      el('h2', {}, __('Yeni kalıcı zimmet')), ekip.options.length ? null : el('p', { class: 'bos' }, __('Boşta tablet yok.')),
      el('div', { class: 'ucluk' }, el('label', {}, __('Ekipman'), ekip), el('label', {}, __('Kime'), kisi), el('label', {}, __('Not'), not)), el('div', { class: 'dugmeler' }, dugme), hata));
  }
};

SAYFALAR.tutanak = async (main, [id]) => {
  const t = await api(`tutanak/${encodeURIComponent(id)}`);
  main.append(el('div', { class: 'dugmeler yazdirma-gizle' }, el('button', { class: 'dugme', type: 'button', onclick: () => window.print() }, __('Yazdır')), el('a', { class: 'dugme ikincil', href: '#/kalici' }, __('Geri'))),
    el('article', { class: 'kart tutanak' }, el('h1', {}, t.iade ? __('Zimmet İade Tutanağı') : __('Zimmet Teslim Tutanağı')), el('p', { class: 'soluk' }, __('Tutanak no: {0} · Yıldız Ev & Yaşam{1}', [t.tutanak, D.demo ? ` ${__('(kurgusal)')}` : ''])),
      el('table', {}, el('tbody', {},
        [[__('Ekipman'), [t.ekipman.kod, t.ekipman.ad, t.ekipman.tur].map((x) => window.__d(x)).join(' · ')], [__('Teslim alan'), __('{0} · sicil {1} · {2}', [t.kisi.ad, t.kisi.sicil, t.kisi.rolAd])], [__('Teslim tarihi'), tarihSaatYil(t.alis)], [__('Teslim eden'), t.veren || '–'],
          [__('Teslim notu'), el('span', { translate: 'no' }, t.teslimNotu || '–')], ...(t.iade ? [[__('İade tarihi'), tarihSaatYil(t.iade)], [__('İade durumu'), D.katalog.iadeDurumlari[t.iadeDurumu] || t.iadeDurumu], [__('İade notu'), el('span', { translate: 'no' }, t.iadeNotu || '–')], [__('İadeyi alan'), t.iadeAlan || '–']] : [])]
          .map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, b))))),
      el('p', { class: 'kucuk' }, t.iade ? __('İade eden, ekipmanı yukarıda yazan durum ve notla geri verdiğini; iadeyi alan, bu durumda teslim aldığını kabul eder. Bu tutanak iki nüsha düzenlenir.') : __('Teslim alan, ekipmanı sağlam ve çalışır halde aldığını; iş amacı dışında kullanmayacağını, kaybolması ya da hasar görmesi durumunda derhal bildireceğini kabul eder. Bu tutanak iki nüsha düzenlenir.')),
      el('div', { class: 'imzalar' }, (t.iade ? [[__('İade eden'), t.kisi.ad], [__('İadeyi alan'), t.iadeAlan]] : [[__('Teslim eden'), t.veren], [__('Teslim alan'), t.kisi.ad]]).map(([a, b]) => el('div', {}, a, el('br'), b || ''))),
      el('p', { class: 'soluk kucuk' }, __('Islak imzalı nüsha kişinin dosyasında saklanır. Sistem kaydı denetim kaydında durur. Tutanak metni örnektir; kullanmadan önce İK ve hukuk biriminize onaylatın.'))));
};

SAYFALAR.etiketler = async (main, _p, q) => {
  const { ekipmanlar } = await api('envanter');
  const liste = q.get('kod') ? ekipmanlar.filter((e) => e.kod === q.get('kod')) : ekipmanlar;
  main.append(...dolu(sayfaBasi(__('QR etiketleri'), __('Etiketi ekipmanın görünür yerine yapıştır. Okutunca o ekipmanın teslim/iade sayfası açılır.'), el('button', { class: 'dugme', type: 'button', onclick: async () => { await Promise.all([...document.querySelectorAll('.etiket img')].map((i) => i.decode().catch(() => {}))); window.print(); } }, __('Yazdır'))),
    D.demo ? el('p', { class: 'oneri yazdirma-gizle' }, __('Demoda etiket demo adresini açar. Kurumda bağlantıya kiosk kodu da girer; etiketi okutan sicil ve PIN\'iyle devam eder.')) : null,
    el('div', { class: 'etiketler' }, liste.map((e) => el('div', { class: 'etiket' }, el('img', { src: `api/qr/${e.kod}.svg`, alt: __('{0} için QR kod', [e.kod]) }), el('b', {}, e.kod), el('span', {}, e.turAd))))));
};

SAYFALAR.pano = async (main) => {
  const p = await api('pano');
  const s = p.simdi;
  const enCokKapi = Object.entries(p.engelKapi).sort((a, b) => b[1] - a[1])[0];
  main.append(sayfaBasi(__('Pano'), __('Son 30 gün ve şu an. Kişi sıralaması yok: amaç ekipman ve süreç kararıdır.')),
    el('p', { class: 'ozet-cumle' }, __('Son 30 günde {0} teslim, {1} engel{2}, {3} hasar kaydı, {4} kayıp kaydı. Şu an {5} ekipman kullanım dışı, {7} kayıp; {6} çalışanın belgesi dolmuş ya da 30 gün içinde doluyor.', [sayi(p.teslim), p.engel, p.engel ? (' ' + __('(en çok {0}. kapı: {1})', [enCokKapi[0], window.__d(D.katalog.kapilar[enCokKapi[0]]).toLowerCase()])) : '', p.hasar, p.kayip, s.kullanimDisi, s.belgeDoldu + s.belgeYaklasiyor, s.kayipEkipman])),
    el('div', { class: 'sayilar' },
      [[__('Şu an sahada ({0} bu vardiyada)', [s.bu]), s.acik, '#/vardiya', ''], [__('Kayıp şüphesi'), s.kayip, '#/vardiya', s.kayip ? 'kotu' : ''], [__('Kullanım dışı'), s.kullanimDisi, '#/envanter', s.kullanimDisi ? 'kotu' : ''], [__('Kayıp'), s.kayipEkipman, '#/envanter', s.kayipEkipman ? 'kotu' : ''],
        [__('Belgesi dolan'), s.belgeDoldu, '#/belgeler', s.belgeDoldu ? 'kotu' : ''], [__('Belgesi yaklaşan'), s.belgeYaklasiyor, '#/belgeler', s.belgeYaklasiyor ? 'uyari' : ''], [__('Kontrolü geçen'), s.kontrolGecti, '#/envanter', s.kontrolGecti ? 'kotu' : '']]
        .map(([a, n, h, c]) => el('a', { class: `sayi ${c}`, href: h }, el('b', {}, n), el('span', {}, a)))),
    el('div', { class: 'izgara-2' },
      bolum(__('Kullanım oranı (30 gün)'), __('Türün ekipman saatlerinin ne kadarında biri üzerindeydi. Çok düşükse fazla ekipman, %70 üstüyse sıra bekleme olabilir.'),
        el('ul', { class: 'cubuk-liste' }, p.kullanim.map((k) => { const c = el('i'); c.style.width = `${Math.min(100, k.oran)}%`; return el('li', {}, el('span', {}, k.ad, el('span', { class: 'soluk kucuk' }, (' ' + __('· {0} adet{1}', [k.adet, (k.kullanimDisi ? __(', {0} kullanım dışı', [k.kullanimDisi]) : '') + (k.kayip ? __(', {0} kayıp', [k.kayip]) : '')])))), el('span', { class: 'cubuk', role: 'img', 'aria-label': yuzdeIsareti(k.oran) }, c), el('b', { class: 'sayi-h' }, yuzdeIsareti(k.oran))); }))),
      bolum(__('Engeller kapıya göre (30 gün)'), __('Hangi kural en çok devreye girdi?'), el('table', {}, el('tbody', {}, Object.entries(p.engelKapi).map(([k, n]) => el('tr', {}, el('td', {}, `${k}. ${D.katalog.kapilar[k]}`), el('td', { class: 'sayi-h' }, n))))),
        el('p', { class: 'soluk kucuk' }, __('{0} teslim {1} saatten geç iade edildi.', [p.gecIade, D.katalog.ayarlar.kayipSaat])))),
    bolum(__('Haftalık eğilim'), __('Son 8 hafta. Açık renkli son çubuk bugünü de kapsar; gün bitmediği için düşük görünebilir.'), haftaGrafik(p.hafta)),
    el('p', {}, el('a', { href: '#/hasar' }, __('Hasar siciline git →'))));
};

function haftaGrafik(hafta) {
  const W = 640, H = 200, sol = 44, alt = 26, ust = 10;
  const en = Math.max(1, ...hafta.map((h) => h.teslim));
  const adim = Math.max(1, Math.ceil(en / 4 / 10) * 10);
  const tepe = adim * 4;
  const y = (v) => ust + (H - ust - alt) * (1 - v / tepe);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafik', role: 'img', 'aria-label': __('Son 8 haftada haftalık teslim sayısı') });
  for (let v = 0; v <= tepe; v += adim) g.append(svg('line', { x1: sol, x2: W, y1: y(v), y2: y(v), class: 'eksen' }), svg('text', { x: sol - 6, y: y(v) + 4, 'text-anchor': 'end' }, v));
  const gen = (W - sol) / hafta.length, w = gen * 0.5;
  hafta.forEach((h, i) => {
    const x = sol + i * gen + (gen - w) / 2, hh = y(0) - y(h.teslim);
    const r = svg('path', { d: hh > 4 ? `M${x} ${y(0)} V${y(h.teslim) + 4} q0 -4 4 -4 H${x + w - 4} q4 0 4 4 V${y(0)} Z` : `M${x} ${y(0)} V${y(h.teslim)} H${x + w} V${y(0)} Z`, class: i === hafta.length - 1 ? 's1 suren' : 's1' });
    r.append(svg('title', {}, __('{0} haftası: {1} teslim, {2} engel, {3} hasar', [tarih(h.bas), h.teslim, h.engel, h.hasar])));
    g.append(r, svg('text', { x: x + w / 2, y: H - 8, 'text-anchor': 'middle' }, new Date(h.bas).toLocaleDateString('tr-TR', { timeZone: OrtakSaat.saatDilimi(), day: '2-digit', month: AY_BICIM })));
  });
  return el('div', {}, g, el('details', {}, el('summary', {}, __('Tablo olarak gör (engel ve hasar dahil)')),
    el('div', { class: 'tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, [__('Hafta'), __('Teslim'), __('Engel'), __('Hasar')].map((x) => el('th', {}, x)))),
      el('tbody', {}, hafta.map((h) => el('tr', {}, el('td', {}, tarih(h.bas)), el('td', { class: 'sayi-h' }, h.teslim), el('td', { class: 'sayi-h' }, h.engel), el('td', { class: 'sayi-h' }, h.hasar))))))));
}

SAYFALAR.denetim = async (main) => {
  const { kayitlar } = await api('denetim?limit=150');
  const EYLEM = { teslim: __('Teslim'), iade: __('İade'), adina_iade: __('Adına iade'), hasar_eklendi: __('Sonradan bulunan hasar'), kullanim_disi: __('Kullanım dışı (kontrol listesi)'), durum_degisti: __('Durum değişti'), kontrol_girildi: __('Periyodik kontrol'), kayip: __('Kayıp'), sayim: __('Dolap sayımı'),
    egitim_sarti: __('Eğitim şartı kondu'), egitim_verildi: __('Eğitim verildi'), belge_eklendi: __('Belge girildi'), belge_iptal: __('Belge iptal edildi'), hesap_kilitlendi: __('Hesap kilitlendi (çok yanlış parola)'), kalici_zimmet: __('Kalıcı zimmet'), sentetik_veri: __('Sentetik veri üretildi'), giris: __('Giriş'), pin_kilit: __('PIN kilidi'), pin_kilit_acildi: __('PIN kilidi açıldı'), kisi_eklendi: __('Kişi eklendi'), kisi_pasif: __('Kişi pasif'), pin_degisti: __('PIN değişti') };
  const AYRINTI = { zimmet: __('zimmet'), engel: __('engellenen teslim'), belge: __('belge'), durum: __('durum'), kalanGun: __('kalan gün'), sahibi: __('sahibi'), neden: __('neden'), maddeler: __('maddeler'), not: __('not'),
    onceki: __('önceki'), yeni: __('yeni'), sonuc: __('sonuç'), rapor: __('rapor'), uygun: __('uygun'), bolge: __('bölge'), beklenen: __('beklenen'), eksik: __('eksik'), fazla: __('fazla'), kayipBulunan: __('bulunan kayıp'),
    kisi: __('kişi'), konu: __('konu'), sebep: __('sebep'), tarih: __('tarih'), tur: __('tür'), tutanak: __('tutanak'), baslangic: __('başlangıç'), bitis: __('bitiş'), bugun: __('bugün'), deneme: __('deneme') };
  main.append(sayfaBasi(__('Denetim kaydı'), __('Kim, ne zaman, ne yaptı. Yalnız eklenir; düzenlenemez, silinemez. Son 150 kayıt.')),
    el('div', { class: 'kart tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, [__('Zaman'), __('Kim'), __('Eylem'), __('Kayıt'), __('Ayrıntı')].map((b) => el('th', {}, b)))),
      el('tbody', {}, kayitlar.map((k) => el('tr', {}, el('td', {}, tarihSaat(k.tarih)), el('td', {}, k.kimAd), el('td', {}, EYLEM[k.eylem] || k.eylem),
        el('td', {}, k.ekipmanMi ? el('a', { href: `#/ekipman/${k.nesne}` }, k.nesne) : k.nesne || ''),
        el('td', { class: 'kucuk soluk' }, k.ayrinti ? Object.entries(k.ayrinti).filter(([, v]) => v != null).map(([a, v]) => `${AYRINTI[a] || a}: ${window.__d(String(v))}`).join(' · ') : '')))))));
};

// --- Yönlendirme ------------------------------------------------------------------------
async function rolSec(rol) {
  await api('rol', { rol });
  D.sayimTaslak = null; // yarım sayım kişiye aittir
  await oturumYenile();
}

async function oturumYenile() {
  const o = await api('oturum', undefined, { sessiz: true });
  D.demo = o.demo; D.alan = o.alan; D.oturum = o.oturum; D.oidc = o.oidc;
  hesapUyarisi(false);
  if ((D.alan || !D.demo) && !D.katalog) { try { D.katalog = await api('katalog', undefined, { sessiz: true }); } catch { /* alan yoksa sonra */ } }
  ustBar();
}

// Telefonda dil ve geri bildirim küçük menüdedir: üst bölüm her işlemde kaydırma istiyordu (ZIM-07, 24 Aralık 2026). Geniş
// ekranda düğme görünmez, ikisi çubuktadır (style.css). Dışarı dokununca ve Esc'te kapanır.
function ustMenu(acik) {
  $('ust-menu').classList.toggle('acik', acik);
  $('menu-dugme').setAttribute('aria-expanded', String(acik));
}
document.addEventListener('click', (e) => { if (e.target.closest('#menu-dugme')) ustMenu(!$('ust-menu').classList.contains('acik')); else if (!e.target.closest('#ust-menu')) ustMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('ust-menu').classList.contains('acik')) { ustMenu(false); $('menu-dugme').focus(); } });

function ustBar() {
  const menu = $('menu'), kutu = $('rol-kutu');
  menu.replaceChildren(); kutu.replaceChildren();
  $('demo-serit').classList.toggle('gizli', !(D.demo && D.alan));
  if (!D.oturum) return;
  for (const [href, ad] of MENU[D.oturum.rol]) menu.append(el('a', { href }, ad));
  if (D.demo) {
    // Bağlantı yokken rol değişmez: seçim geri alınır ve neden söylenir (hoyrat, 18 Aralık 2026: yakalanmayan hata, sessiz kalan seçim).
    const sec = el('select', { 'aria-label': __('Rol'), onchange: async () => {
      try { await rolSec(sec.value); location.hash = ROL_ANASAYFA[sec.value]; } catch (e) { sec.value = D.oturum.rol; toast(e.message); }
    } },
      Object.entries(D.katalog?.roller || {}).map(([k, a]) => el('option', { value: k, selected: k === D.oturum.rol }, a)));
    kutu.append(el('span', {}, __('Rol:')), sec);
  } else {
    kutu.append(el('span', {}, D.oturum.ad), el('button', { type: 'button', onclick: async () => { try { await api('cikis', {}); D.sayimTaslak = null; await oturumYenile(); location.hash = '#/'; } catch (e) { toast(e.message); } } }, __('Çıkış')));
  }
  isaretle();
}
function isaretle() {
  const h = location.hash.split('?')[0];
  const esle = { '#/e/': '#/kiosk', '#/ekipman/': '#/envanter', '#/tutanak/': '#/kalici', '#/etiketler': '#/envanter', '#/sayim': '#/vardiya' };
  for (const a of $('menu').querySelectorAll('a')) {
    const hedef = a.getAttribute('href');
    const ust = Object.entries(esle).find(([o]) => h.startsWith(o))?.[1];
    if (h === hedef || ust === hedef) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}

// Kurumda giriş yapmadan açılan sayfalar: başlangıç (giriş), ekipman QR sayfası, kiosk ve "üzerimdekiler" (sicil + PIN ile).
const ACIK_SAYFALAR = ['', 'e', 'kiosk', 'benim'];
let sira = 0;
const ANA_BASLIK = document.title;
// Boş yere dokununca okuyucu alanı odağı kaybeder; okuyucunun ilk karakteri yine ona yazılsın.
document.addEventListener('keydown', (e) => { if (!document.activeElement?.matches('input, textarea, select, button, a') && e.key.length === 1 && !e.ctrlKey && !e.metaKey) document.querySelector('[data-odak]')?.focus({ preventScroll: true }); });

async function yonlendir() {
  const benim = ++sira;
  const [yol, sorgu] = location.hash.replace(/^#\/?/, '').split('?');
  const [ad, ...param] = yol.split('/');
  const q = new URLSearchParams(sorgu || '');
  if (q.get('k')) D.k = q.get('k'); // QR'daki kiosk kodu bu sekme açık kaldıkça bellekte durur
  const main = $('icerik');
  if (D.demo && !D.alan && ad) { location.hash = '#/'; return; }
  if (!D.demo && !D.oturum && !ACIK_SAYFALAR.includes(ad)) { location.hash = '#/'; return; }
  const sayfa = SAYFALAR[ad] || SAYFALAR[''];
  const yeni = el('div');
  try {
    if (!D.katalog && (D.alan || !D.demo)) D.katalog = await api('katalog');
    await sayfa(yeni, param, q);
  } catch (e) {
    if (benim !== sira) return;
    yeni.replaceChildren(el('div', { class: 'kart' }, el('h1', {}, e.durum === 403 ? (e.kod === 'kiosk_kodu' ? __('QR kodu okutun') : __('Bu sayfa bu rol için değil')) : e.durum === 404 ? __('Bulunamadı') : __('Bir sorun oldu')), el('p', {}, e.message),
      el('a', { class: 'dugme', href: D.oturum ? ROL_ANASAYFA[D.oturum.rol] : '#/' }, __('Başlangıca dön'))));
  }
  if (benim !== sira) return;
  main.replaceChildren(...yeni.childNodes);
  // Sekme adı sayfayı söyler: birden çok sekmede ve ekran okuyucuda nerede olunduğu anlaşılsın (ZIM-10, 24 Aralık 2026)
  const bas = main.querySelector('h1') ?? main.querySelector('.kod');
  document.title = bas && ad ? [bas.textContent, 'Zimmet'].join(' · ') : ANA_BASLIK;
  // Yana kayan tablolar klavyeyle de kaydırılabilsin (WCAG: odaklanabilir kaydırma alanı)
  for (const t of main.querySelectorAll('.tablo-sar:not([tabindex])')) {
    t.tabIndex = 0; t.setAttribute('role', 'region');
    t.setAttribute('aria-label', t.closest('section')?.querySelector('h2')?.textContent || __('Tablo'));
  }
  isaretle();
  main.querySelector('[data-odak]')?.focus({ preventScroll: true }); // sayfa bağlanmadan verilen odak kaybolur
  if (location.hostname === 'zimmet.ysfdurak.com') window.olcumKuyruk.push(['ekran', ad || 'baslangic']);
  window.scrollTo(0, 0);
}

// "İçeriğe geç" adresi değiştirmez: değiştirseydi yönlendirme ekranı yeniden çizer, yarım form giderdi (31 Aralık 2026).
document.querySelector('.atla')?.addEventListener('click', (e) => { e.preventDefault(); $('icerik').focus(); });
window.addEventListener('hashchange', yonlendir);
(async () => {
  try { await oturumYenile(); } catch (e) { $('icerik').replaceChildren(el('p', { class: 'form-hata' }, e.ag ? e.message : __('Sunucuya ulaşılamadı: {0}', [e.message]))); return; }
  if (!location.hash && D.oturum && (D.alan || !D.demo)) location.hash = '#/';
  yonlendir();
})();

// Gizlilik bağlantısı (Aralık 2026): yalnız canlı demoda (*.ysfdurak.com) görünür; ölçüm de yalnız orada yapılır.
// Kurum kurulumunda görünmez: kurumun çalışanı ölçülmez, aydınlatmayı kurum kendisi yapar.
(() => { const g = document.getElementById('gizlilik-baglanti'); if (g && /(^|\.)ysfdurak\.com$/.test(location.hostname)) g.hidden = false; })();

OrtakArayuz.sayiAlaniKoru();   // sayfayı kaydırmak odaktaki sayı alanını değiştirmesin
