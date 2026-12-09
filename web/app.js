// Anonim kullanım ölçümü ve geri bildirim düğmesi (ortak servis: olcum.ysfdurak.com; kaynak: ysfdurak.com → sunucu/olcum).
// Yalnız resmî demo adresinde yüklenir: kurum kurulumları dışarıya hiç istek atmaz.
// Gönderilenler: ekran adı ("kiosk", "vardiya"…), aktif süre, cihaz türü, dil. Ekipman kodu, kişi ya da not gönderilmez; çerez yok; DNT/GPC'ye uyar.
if (location.hostname === 'zimmet.ysfdurak.com') {
  window.olcumKuyruk ||= [];
  const s = document.createElement('script');
  s.src = 'https://olcum.ysfdurak.com/olcum.js';
  s.defer = true;
  s.dataset.proje = 'zimmet';
  document.head.appendChild(s);
}

// Zimmet arayüzü: tek sayfa, adres çubuğundaki # ile gezinir (#/kiosk, #/e/FL-03, #/vardiya…).
// Güvenlik: sayfaya giden her metin textContent ile yazılır; innerHTML kullanılmaz. Stil yalnız style.css ve CSSOM.
'use strict';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';

/** el('li', { class: 'x', onclick: f }, 'metin', çocuk) */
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
function ekle(e, cocuklar) {
  for (const c of cocuklar.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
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
const tarih = (t) => (t ? new Date(t).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
const tarihSaat = (t) => (t ? new Date(t).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '–');
const sayi = (x) => (x == null ? '–' : Number(x).toLocaleString('tr-TR', { maximumFractionDigits: 1 }));
function once(t) {
  const g = Math.floor((Date.now() - t) / GUN);
  if (g <= 0) return 'bugün';
  if (g === 1) return 'dün';
  if (g < 30) return `${g} gün önce`;
  if (g < 365) return `${Math.round(g / 30)} ay önce`;
  return `${Math.round(g / 365)} yıl önce`;
}
const isoGun = (t = Date.now()) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10);

const saat = (t) => (t ? new Date(t).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' }) : '–');
function sure(ms) {
  const dk = Math.round(ms / 60_000);
  if (dk < 60) return `${dk} dk`;
  const s = Math.floor(dk / 60);
  return s < 48 ? `${s} sa ${dk % 60 ? `${dk % 60} dk` : ''}`.trim() : `${Math.round(s / 24)} gün`;
}

// --- Durum ---------------------------------------------------------------------------
// kioskKisi: demoda "kimsin?" seçimi (bellekte; sayfa yenilenince role göre baştan). k: kurumda QR'daki kiosk kodu.
const D = { oturum: null, demo: true, alan: false, katalog: null, kioskKisi: null, k: null };
// Dil düğmesi (ceviri.js + ceviri-en.js): İngilizcedeyken Türkçeye, Türkçedeyken İngilizceye geçer
const dilDugmesi = document.getElementById('dil');
if (dilDugmesi) {
  dilDugmesi.textContent = window.DIL === 'en' ? 'Türkçe' : 'English';
  dilDugmesi.lang = window.DIL === 'en' ? 'tr' : 'en';
  dilDugmesi.addEventListener('click', () => window.dilDegistir(window.DIL === 'en' ? 'tr' : 'en'));
}

const ROL_ANASAYFA = { calisan: '#/kiosk', amir: '#/vardiya', yonetici: '#/pano' };
const DEMO_KISI = { calisan: 'K-O04', amir: 'K-AKOC', yonetici: 'K-NBOZKURT' };
const MENU = {
  calisan: [['#/kiosk', 'Ekipman al / iade et'], ['#/benim', 'Üzerimdekiler']],
  amir: [['#/vardiya', 'Vardiya'], ['#/kiosk', 'Kiosk'], ['#/envanter', 'Envanter'], ['#/hasar', 'Hasar sicili'], ['#/belgeler', 'Belgeler']],
  yonetici: [['#/pano', 'Pano'], ['#/vardiya', 'Vardiya'], ['#/envanter', 'Envanter'], ['#/belgeler', 'Belgeler'], ['#/kalici', 'Kalıcı zimmet'], ['#/denetim', 'Denetim']],
};

class ApiHatasi extends Error {
  constructor(mesaj, durum, veri) { super(mesaj); this.durum = durum; this.kod = veri?.kod; this.veri = veri; }
}
// fetch yalnız ağ düzeyinde (bağlantı yok, DNS, sunucu kapalı) düşer ve tarayıcının ham İngilizce iletisini taşır ("Failed to
// fetch" Chrome'da, "Load failed" Safari'de). Kullanıcı ne olduğunu ve ne yapacağını Türkçe görsün. Hata durum 0 ve ag=true ile
// işaretlenir: bağlantısız kuyruk ve ekranlar onu ağ hatası olarak tanımaya devam eder.
// (Kullanıcı gibi deneyen ajan, ortak gece yük testi, Aralık 2026.)
const BAGLANTI_OKU = 'Sunucuya ulaşılamıyor. İnternet bağlantını kontrol et; bağlantı gelince sayfayı yenile.';
const BAGLANTI_YAZ = 'Bağlantı yok, kaydedilmedi. Bağlantı gelince tekrar dene; yazdıkların silinmedi.';
function baglantiHatasi(kayit, sebep) {
  const m = kayit ? BAGLANTI_YAZ : BAGLANTI_OKU;
  const h = new ApiHatasi(m, 0, { kod: 'ag' }); h.ag = true; h.cause = sebep; return h;
}
async function api(yol, govde, secenek = {}) {
  const istek = { method: govde === undefined ? 'GET' : 'POST', headers: {}, credentials: 'same-origin' };
  if (govde !== undefined) {
    if (govde instanceof Blob) { istek.body = govde; istek.headers['Content-Type'] = govde.type || 'application/octet-stream'; }
    else { istek.body = JSON.stringify(govde); istek.headers['Content-Type'] = 'application/json'; }
  }
  let r;
  try { r = await fetch(`api/${yol}`, istek); } catch (e) { throw baglantiHatasi(istek.method !== 'GET', e); }
  const veri = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (veri.kod === 'alan_yok' && !secenek.sessiz) { D.alan = false; location.hash = '#/'; }
    throw new ApiHatasi(veri.hata || 'İstek başarısız oldu.', r.status, veri);
  }
  return veri;
}
const kq = () => (D.k ? `?k=${encodeURIComponent(D.k)}` : '');

let toastZaman;
function toast(m) {
  const t = $('toast');
  t.textContent = m;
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
  return el('a', { class: 'dugme ikincil', href: yol, download: '' }, 'Excel\'e aktar (CSV)');
}

function sayfaBasi(baslik, aciklama, ...sag) {
  return el('div', { class: 'sayfa-bas' }, el('div', {}, el('h1', {}, baslik), aciklama ? el('p', {}, aciklama) : null), sag.length ? el('div', { class: 'dugmeler yazdirma-gizle' }, sag) : null);
}
const turAd = (kod) => D.katalog.turler.find((t) => t.kod === kod)?.ad || kod;
const DURUM_SINIF = { uygun: 'iyi', kullanim_disi: 'kotu', kayip: 'kotu' };
function durumRozet(e) {
  if (e.durum !== 'uygun') return el('span', { class: `rozet ${DURUM_SINIF[e.durum]}` }, e.durumAd);
  if (['gecti', 'yok'].includes(e.kontrol?.durum)) return el('span', { class: 'rozet kotu' }, 'Periyodik kontrol geçti');
  if (e.kimde) return el('span', { class: `rozet ${e.kimde.kayip ? 'kotu' : 'ana'}` }, e.kimde.kayip ? 'Kayıp şüphesi' : e.kimde.kalici ? 'Kalıcı zimmetli' : 'Zimmetli');
  return el('span', { class: 'rozet iyi' }, 'Boşta');
}
const KONTROL = { zamaninda: ['iyi', 'Zamanında'], yaklasiyor: ['uyari', 'Yaklaşıyor'], gecti: ['kotu', 'Süresi geçti'], yok: ['kotu', 'Kayıt yok'] };
function kontrolRozet(k) {
  if (!k || k.durum === 'gerekmez') return el('span', { class: 'soluk kucuk' }, '–');
  const [s, a] = KONTROL[k.durum];
  return el('span', { class: `rozet ${s}` }, `${a}${k.durum === 'yaklasiyor' ? ` · ${k.kalanGun} gün` : k.durum === 'gecti' ? ` · ${-k.kalanGun} gün` : ''}`);
}
const BELGE = { gecerli: ['iyi', 'Geçerli'], yaklasiyor: ['uyari', 'Yaklaşıyor'], doldu: ['kotu', 'Doldu'], yok: ['gri', 'Yok'] };
function belgeRozet(b) {
  const [s, a] = BELGE[b.durum];
  return el('span', { class: `rozet ${s}`, title: b.bitis ? `Bitiş: ${tarih(b.bitis)}` : undefined }, `${a}${b.durum === 'yaklasiyor' ? ` · ${b.kalanGun} gün` : b.durum === 'doldu' ? ` · ${-b.kalanGun} gün önce` : ''}`);
}
function fotoSira(fotolar) {
  if (!fotolar?.length) return null;
  return el('div', { class: 'foto-sira' }, fotolar.map((f) => f.silindi ? el('span', { class: 'soluk kucuk' }, 'Fotoğraf vardı, saklama süresi dolunca silindi.') : el('figure', {},
    el('img', { src: f.url, alt: f.sahne ? (D.katalog.sahneler.find((s) => s.kod === f.sahne)?.ad || 'Sahne görseli') : 'Hasar fotoğrafı', loading: 'lazy' }),
    el('figcaption', {}, tarih(f.tarih)))));
}

/**
 * Fotoğraf seçici. Demoda hazır sahne görselleri (gerçek fotoğraf yüklenmez); kurumda kameradan ya da dosyadan.
 * Döner: { dugum, al: async () => [kimlik/sahne kodu] }
 */
function fotoSecici({ etiket = 'Fotoğraf (isteğe bağlı)', enCok = 3, tur = null } = {}) {
  if (D.demo) {
    const secili = new Set();
    const izgara = el('div', { class: 'sahne-sec', role: 'group', 'aria-label': etiket });
    for (const s of D.katalog.sahneler.filter((x) => !tur || !x.turler || x.turler.includes(tur))) {
      const b = el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
        if (secili.has(s.kod)) secili.delete(s.kod); else if (secili.size < enCok) secili.add(s.kod);
        b.setAttribute('aria-pressed', String(secili.has(s.kod)));
      } }, el('img', { src: `sahne/${s.kod}.svg`, alt: '' }), el('span', {}, s.ad));
      izgara.append(b);
    }
    return {
      dugum: el('div', {}, el('label', {}, etiket), el('p', { class: 'ipucu' }, 'Demoda gerçek fotoğraf yüklenmez. Hasara en yakın görseli seç.'), izgara),
      al: async () => [...secili],
    };
  }
  const girdi = el('input', { type: 'file', accept: 'image/jpeg,image/png', capture: 'environment', multiple: true });
  return {
    dugum: el('div', {}, el('label', {}, etiket, girdi), el('p', { class: 'ipucu' }, 'JPEG ya da PNG, en çok 3 MB. Konum ve cihaz bilgisi sunucuda silinir. Yalnız ekipmanı çek.')),
    al: async () => {
      const idler = [];
      for (const f of [...girdi.files].slice(0, enCok)) {
        if (f.size > 3 * 1024 * 1024) throw new Error(`${f.name} 3 MB'tan büyük.`);
        const r = await api(`fotograf${kq()}`, f);
        idler.push(r.id);
      }
      return idler;
    },
  };
}

/**
 * "Kim?" alanı. Demo: kişi listesi (seçim bellekte kalır). Kurum: sicil + 6 haneli PIN, her işlemde yeniden
 * (ortak tablette bir önceki kişinin oturumu açık kalmasın). Giriş yapmış amir kendisi için sicilsiz geçebilir.
 * Döner: { dugum, kimlik: () => {kisi} | {sicil, pin, k} }
 */
function kimAlani({ baslik = 'Kim?' } = {}) {
  if (D.demo) {
    D.kioskKisi ||= DEMO_KISI[D.oturum?.rol || 'calisan'];
    const sec = el('select', { 'aria-label': 'Kim olduğunu seç', onchange: () => { D.kioskKisi = sec.value; } },
      ['calisan', 'amir', 'yonetici'].map((rol) => el('optgroup', { label: D.katalog.roller[rol] },
        D.katalog.kisiler.filter((k) => k.rol === rol).map((k) => el('option', { value: k.kod, selected: k.kod === D.kioskKisi }, `${k.ad} · ${k.sicil}${k.vardiya ? ` · ${k.vardiya}. vardiya` : ''}`)))));
    return {
      dugum: el('div', { class: 'kim-serit' }, el('b', {}, baslik), sec, el('span', { class: 'ipucu' }, 'Demoda listeden seçilir. Kurumda sicil numarası ve 6 haneli PIN istenir.')),
      kimlik: () => ({ kisi: sec.value }),
    };
  }
  const sicil = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 10, placeholder: 'Sicil no' });
  const pin = el('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 6, class: 'pin', placeholder: '6 haneli PIN' });
  const kendim = D.oturum ? el('p', { class: 'ipucu' }, `Boş bırakırsan işlem ${D.oturum.ad} adına yapılır.`) : null;
  return {
    dugum: el('div', {}, el('label', {}, baslik), el('div', { class: 'pin-satir' }, sicil, pin), kendim),
    kimlik: () => (D.oturum && !sicil.value ? {} : { sicil: sicil.value.trim(), pin: pin.value, k: D.k || undefined }),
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
      await api('demo', {}); D.alan = true; await oturumYenile(); location.hash = '#/'; yonlendir();
    }) }, 'Deneme alanını aç');
    main.append(
      el('section', { class: 'kart' },
        el('h1', {}, 'Telsiz kimde, forklift anahtarı sağlam mı?'),
        el('p', {}, 'Zimmet, vardiyada elden ele geçen ekipmanı (el terminali, telsiz, forklift ve reach truck, akülü transpalet, emniyet kemeri) teslim ve iadesiyle izler. Çalışan ekipmandaki QR\'ı okutur, sicil ve PIN\'iyle alır; vardiya sonunda durumunu söyleyerek iade eder.'),
        el('ul', {},
          el('li', {}, 'Teslimden önce dört kapı: ekipman uygun mu, belgen geçerli mi, üzerinde aynı türden var mı, vardiya başı kontrolde her şey evet mi.'),
          el('li', {}, 'Belgesi dolmuş operatöre forklift verilmez; kontrolde "fren tutmuyor" diyen ekipmanı kimse alamaz, amire düşer.'),
          el('li', {}, '12 saattir iade edilmeyen telsiz "kayıp şüphesi" olur. Hasar ekipmanın siciline yazılır, kişiye değil.')),
        el('p', { class: 'soluk kucuk' }, 'Deneme alanı Yıldız Ev & Yaşam adlı kurgusal deponun son 60 gününün sentetik verisiyle açılır. Yalnız sana aittir, 24 saat sonra silinir.'),
        el('div', { class: 'dugmeler' }, dugme), hata));
    return;
  }
  if (!D.demo && !D.oturum) return girisSayfasi(main);
  main.append(sayfaBasi('Kimin gözünden bakmak istersin?', 'Rolü istediğin an üstten değiştirebilirsin. Aynı ekipmana üç farklı iş açısından bakılır.'));
  const ROL_ACIKLAMA = {
    calisan: ['Çalışan (kiosk)', 'Ekipmanı al, kontrol listesini cevapla, vardiya sonunda iade et. Kendi üzerindekileri ve belgelerini gör.'],
    amir: ['Vardiya amiri', 'Şu an sahada ne var, kim neden alamadı, ne iade edilmedi. Kullanım dışı ekipmanı onarınca geri aç.'],
    yonetici: ['Depo yöneticisi', 'Kullanım oranı, engeller ve hasar eğilimi. Belgeleri gir, tableti tutanakla kalıcı zimmetle.'],
  };
  main.append(el('div', { class: 'rol-kartlari' }, Object.entries(ROL_ACIKLAMA).map(([rol, [ad, ac]]) => el('button', {
    class: 'rol-karti', type: 'button', onclick: async () => { await rolSec(rol); location.hash = ROL_ANASAYFA[rol]; },
  }, el('b', {}, ad), el('span', { class: 'soluk' }, ac)))));
  if (D.demo) {
    main.append(bolum('3 dakikalık deneme', 'Projenin özü dört kapı ve ekipmana bağlı sicil.',
      el('ol', { class: 'adimlar' },
        el('li', {}, el('b', {}, 'Çalışan: '), 'Kioskta Volkan Şen olarak FL-03\'ü almayı dene: belgesi dolduğu için 2. kapıda durursun.'),
        el('li', {}, el('b', {}, 'Çalışan: '), 'Kemal Aksoy olarak aynı forkliftte kontrol listesini cevapla ve teslim al. Sonra hasarlı iade et.'),
        el('li', {}, el('b', {}, 'Çalışan → yönetici: '), 'Okan Güler olarak bir forklifti almayı dene: 7 aylık ayrılıktan döndüğü için bilgi yenileme eğitimi bekleniyor, 2. kapıda durursun. Yönetici Belgeler sayfasında "Eğitim verildi" deyince kapı açılır.'),
        el('li', {}, el('b', {}, 'Vardiya amiri: '), 'Dünden beri iade edilmeyen TS-03 için karar ver; az önceki engel ve hasar listende.'),
        el('li', {}, el('b', {}, 'Vardiya amiri: '), 'Hasar siciline bak: T-07 son 60 günde üç kez hasarlı döndü (kişiye değil ekipmana bağlı).'),
        el('li', {}, el('b', {}, 'Depo yöneticisi: '), 'Panoda kullanım oranına ve hangi kapının en çok engellediğine bak.'))));
  }
};

function girisSayfasi(main) {
  const eposta = el('input', { type: 'email', autocomplete: 'username', required: true });
  const parola = el('input', { type: 'password', autocomplete: 'current-password', required: true });
  const hata = hataKutusu();
  const dugme = el('button', { class: D.oidc ? 'dugme ikincil' : 'dugme', type: 'submit' }, 'Giriş yap'); // kurum girişi açıksa asıl yol o
  main.append(el('form', { class: 'kart', onsubmit: (e) => { e.preventDefault(); islem(dugme, hata, async () => {
    await api('giris', { eposta: eposta.value, parola: parola.value }); await oturumYenile(); location.hash = ROL_ANASAYFA[D.oturum.rol]; yonlendir();
  }); } }, el('h1', {}, 'Amir ve yönetici girişi'), ...kurumGirisi(), el('label', {}, 'E-posta', eposta), el('label', {}, 'Parola', parola), el('div', { class: 'dugmeler' }, dugme), hata,
  el('p', { class: 'ipucu' }, 'Ekipman almak ya da iade etmek için giriş gerekmez: ekipmandaki QR kodu okutun, sicil ve PIN\'inizle devam edin.')));
}

/** Kurum hesabıyla giriş (OIDC açıksa) ve dönüşteki hata iletisi. */
function kurumGirisi() {
  if (!D.oidc) return [];
  const kod = new URLSearchParams(location.hash.split('?')[1] || '').get('oidc');
  const ileti = { yetki: 'Kurum hesabınla giriş yapıldı ama Zimmet\'te amir ya da yönetici kaydın yok. Depo yöneticisinden seni eklemesini iste.',
    hata: 'Kurum girişi tamamlanamadı. Yeniden dene; sürerse BT\'ye haber ver.' }[kod];
  return [ileti ? el('p', { class: 'form-hata', role: 'alert' }, ileti) : null,
    el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: 'api/giris/oidc' }, D.oidc.dugme)),
    el('p', { class: 'ipucu' }, 'ya da e-posta ve parola ile:')];
}

/** Kiosk: ekipman ızgarası (QR okutmanın demo karşılığı; kurumda ortak tablette de açılır). */
SAYFALAR.kiosk = async (main) => {
  const { ekipmanlar } = await api(`kiosk${kq()}`);
  const kim = kimAlani({ baslik: 'Sen kimsin?' });
  main.append(sayfaBasi('Ekipman al / iade et', D.demo ? 'Gerçekte ekipmanın üstündeki QR okutulur. Demoda buradan seç.' : 'Ekipmanın kutusuna dokun ya da üstündeki QR\'ı okut.'));
  if (D.demo) main.append(kim.dugum);
  const kutular = el('div');
  const ciz = () => {
    kutular.replaceChildren();
    for (const t of D.katalog.turler) {
      const liste = ekipmanlar.filter((e) => e.tur === t.kod);
      if (!liste.length || (t.kalici && D.oturum?.rol === 'calisan')) continue;
      kutular.append(el('h2', { class: 'tur-baslik' }, `${t.ad}${t.belge ? ` · ${D.katalog.belgeTurleri.find((b) => b.kod === t.belge).ad} gerekir` : ''}`),
        el('div', { class: 'ekipman-izgara' }, liste.map((e) => {
          const sende = D.demo && e.kimde?.kisi === D.kioskKisi;
          const sinif = e.durum !== 'uygun' || ['gecti', 'yok'].includes(e.kontrol.durum) || e.kimde?.kayip ? 'kotu' : sende ? 'sende' : e.kimde ? 'dolu' : '';
          const alt = e.durum !== 'uygun' ? e.durumAd : ['gecti', 'yok'].includes(e.kontrol.durum) ? 'Kontrol süresi geçti' : sende ? 'Sende · iade et' : e.kimde ? (e.kimde.ad ? `${e.kimde.ad.split(' ')[0]} · ${saat(e.kimde.alis)}` : 'Zimmetli') : 'Boşta';
          return el('a', { class: `ekipman-kutu ${sinif}`, href: `#/e/${e.kod}${kq()}` }, el('b', {}, e.kod), el('span', {}, alt));
        })));
    }
  };
  ciz();
  if (D.demo) kim.dugum.querySelector('select').addEventListener('change', ciz);
  main.append(kutular);
};

/** Ekipmanın QR sayfası: teslim al ya da iade et. */
SAYFALAR.e = async (sayfa, [kod], q) => {
  const main = el('div');
  sayfa.append(main);
  const e = await api(`ekipman/${encodeURIComponent(kod)}${kq()}`);
  const kim = kimAlani();
  const basKart = (e) => el('section', { class: 'kart' }, el('div', { class: 'ekipman-bas' }, el('span', { class: 'kod' }, e.kod), el('div', {}, el('b', {}, e.ad), el('div', { class: 'soluk kucuk' }, `${e.turAd} · ${e.bolge}`)), durumRozet(e)),
    e.durum !== 'uygun' && e.durumNotu ? el('p', { class: 'oneri' }, e.durumNotu) : null,
    e.kimde ? el('p', {}, e.kimde.ad ? `${e.kimde.ad} üzerinde, ${tarihSaat(e.kimde.alis)} itibarıyla (${sure(Date.now() - e.kimde.alis)}).` : `Zimmetli (${tarihSaat(e.kimde.alis)}).`) : null,
    e.belge ? el('p', { class: 'soluk kucuk' }, `Teslim için ${e.belge.ad} gerekir.`) : null,
    e.kontrol.durum !== 'gerekmez' ? el('p', { class: 'kucuk' }, 'Periyodik kontrol: ', kontrolRozet(e.kontrol), e.kontrol.sonraki ? ` · sonraki ${tarih(e.kontrol.sonraki)}` : '') : null,
    e.kontrol.durum !== 'gerekmez' ? raporSatiri(e) : null,
    el('p', { class: 'yazdirma-gizle' }, el('a', { href: '#/kiosk' + kq() }, '← Bütün ekipman')));
  main.append(basKart(e));
  // Denetim 2026-12-02: teslim ya da iadeden sonra baştaki kart da güncellenir (önce eski durumu gösteriyordu)
  main.tazele = async () => { try { const y = await api(`ekipman/${encodeURIComponent(kod)}${kq()}`); main.firstChild.replaceWith(basKart(y)); } catch { /* kart eski kalır, sonuç kartı doğru */ } };
  if (e.kimde) iadeFormu(main, e, kim, q.get('adina') === '1');
  else if (e.kalici) main.append(bolum('Bu ekipman vardiyalık değil', null, el('p', {}, 'Tablet gibi kişiye verilen cihazlar kioskta alınmaz; depo yöneticisi tutanakla kalıcı zimmetler.')));
  else teslimAkisi(main, e, kim);
};

function kapiListesi(sonuc) {
  return el('ol', { class: 'kapilar', 'aria-label': 'Teslim kapıları' }, [1, 2, 3, 4].map((n) => {
    const durum = sonuc.kapi === n ? 'kaldi' : sonuc.kapi == null || n < sonuc.kapi ? (n === 4 && sonuc.kapi == null && !sonuc.dorduncu ? '' : 'gecti') : '';
    const ad = { 1: 'Ekipman uygun', 2: 'Belgen ve eğitimin tamam', 3: 'Üzerinde aynı türden yok', 4: 'Vardiya başı kontrol' }[n];
    return el('li', { class: durum }, el('span', { class: 'im', 'aria-hidden': 'true' }, durum === 'gecti' ? '✓' : durum === 'kaldi' ? '✕' : n),
      el('div', {}, el('b', {}, ad), durum === 'kaldi' ? el('div', {}, sonuc.neden) : null, el('span', { class: 'gizli' }, durum === 'gecti' ? ' geçti' : durum === 'kaldi' ? ' geçmedi' : ' sırada')));
  }));
}
const NE_YAP = {
  1: 'Aynı türden boşta olan başka bir ekipman seç. Arızalıysa amirin onarımdan sonra geri açar.',
  2: 'Belgen yenilenene kadar bu ekipmanı alamazsın. Amirine haber ver; eğitim birimi yenileme tarihini girer.',
  3: 'Önce üzerindekini iade et (Üzerimdekiler). Başkasının eşyası sende kaldıysa amirine söyle.',
  4: 'Ekipman kullanım dışına alındı ve amirin listesine düştü. Aynı türden başka birini seç.',
};

function teslimAkisi(main, e, kim) {
  const hata = hataKutusu();
  const kart = el('section', { class: 'kart' });
  const basla = el('button', { class: 'dugme', type: 'button' }, `${e.kod} teslim al`);
  kart.append(el('h2', {}, 'Teslim al'), kim.dugum, el('div', { class: 'dugmeler' }, basla), hata);
  main.append(kart);
  basla.addEventListener('click', () => islem(basla, hata, async () => {
    // Kimlik bu teslim akışı boyunca bellekte kalır (PIN bir kez girilir); akış bitince alan temizlenir.
    const kimlik = kim.kimlik();
    kim.temizle?.();
    const on = await api('teslim/on', { ...kimlik, ekipman: e.kod });
    if (!on.gecti) return sonucGoster(main, e, { tamam: false, kapi: on.kapi, neden: on.neden });
    // Kontrol listesi
    const cevap = {};
    const gonder = el('button', { class: 'dugme', type: 'submit', disabled: e.liste.length > 0 }, 'Teslim al');
    const durumYaz = () => { gonder.disabled = e.liste.some((m) => typeof cevap[m] !== 'boolean'); uyar.classList.toggle('gizli', !Object.values(cevap).includes(false)); };
    const uyar = el('p', { class: 'form-hata gizli' }, '"Hayır" dediğin madde bu ekipmanı kullanım dışına alır; kimse alamaz, amirin listesine düşer.');
    const maddeler = e.liste.map((m) => {
      const ev = el('button', { type: 'button', class: 'evet', 'aria-pressed': 'false' }, 'Evet');
      const ha = el('button', { type: 'button', class: 'hayir', 'aria-pressed': 'false' }, 'Hayır');
      const sec = (v) => { cevap[m] = v; ev.setAttribute('aria-pressed', String(v)); ha.setAttribute('aria-pressed', String(!v)); durumYaz(); };
      ev.addEventListener('click', () => sec(true)); ha.addEventListener('click', () => sec(false));
      return el('div', { class: 'madde' }, el('span', {}, m), el('span', { class: 'evet-hayir', role: 'group', 'aria-label': m }, ev, ha));
    });
    const hata2 = hataKutusu();
    kart.replaceChildren(el('h2', {}, `${on.ad}: ${e.kod} için son adım`), kapiListesi({ kapi: null }), e.liste.length ? el('div', {}, el('p', { class: 'soluk kucuk' }, 'Ekipmana bakarak her maddeyi cevapla. Hepsi evet olmalı.'), maddeler) : null, uyar,
      el('form', { onsubmit: (ev) => { ev.preventDefault(); islem(gonder, hata2, async () => {
        const r = await api('teslim', { ...kimlik, ekipman: e.kod, cevaplar: cevap });
        if (!r.tamam && r.kapi === 4 && !r.hayirlar.length) throw new Error(r.neden); // eksik cevap: formda kal
        sonucGoster(main, e, r);
      }); } }, el('div', { class: 'dugmeler' }, gonder)), hata2);
  }));
}

function sonucGoster(main, e, r) {
  const bas = main.firstChild;
  if (r.tamam) {
    main.replaceChildren(bas, el('section', { class: 'kart buyuk-sonuc iyi', role: 'status' }, el('span', { class: 'im', 'aria-hidden': 'true' }, '✓'),
      el('h2', {}, `${e.kod} artık ${r.ad} üzerinde.`),
      el('p', {}, `Vardiya sonunda (${saat(r.vardiyaBitis)}) iade et. İade ederken durumunu söyle: sağlam, hasarlı ya da eksik parça.`),
      el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: `#/kiosk${kq()}` }, 'Başka ekipman'), el('a', { class: 'dugme ikincil', href: '#/benim' }, 'Üzerimdekiler'))));
  } else {
    main.replaceChildren(bas, el('section', { class: 'kart buyuk-sonuc kotu', role: 'alert' }, el('span', { class: 'im', 'aria-hidden': 'true' }, '✕'),
      el('h2', {}, `${e.kod} teslim edilmedi`), kapiListesi({ kapi: r.kapi, neden: r.neden }), el('p', { class: 'ne-yap' }, el('b', {}, 'Ne yapmalıyım? '), NE_YAP[r.kapi]),
      el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: `#/kiosk${kq()}` }, 'Başka ekipman seç'))));
  }
  main.tazele?.();
  window.scrollTo(0, 0);
}

function iadeFormu(main, e, kim, adina) {
  const yetkili = ['amir', 'yonetici'].includes(D.oturum?.rol);
  const s = { durum: 'saglam' };
  const hata = hataKutusu();
  const not = el('textarea', { maxlength: 400, placeholder: 'Ne oldu? Örnek: Ekran köşesinden çatlak, dokunmatik çalışıyor.' });
  const notKutu = el('div', { class: 'gizli' }, el('label', {}, 'Hasarı ya da eksik parçayı kısaca yaz', not));
  const foto = fotoSecici({ etiket: 'Fotoğraf (önerilir)', tur: e.tur });
  const fotoKutu = el('div', { class: 'gizli' }, foto.dugum);
  const cipler = el('div', { class: 'cipler', role: 'group', 'aria-label': 'İade durumu' }, Object.entries(D.katalog.iadeDurumlari).map(([k, a]) => el('button', {
    type: 'button', class: 'cip', 'aria-pressed': String(k === 'saglam'), 'data-k': k, onclick: (ev) => {
      s.durum = k; for (const b of cipler.children) b.setAttribute('aria-pressed', String(b.dataset.k === k));
      notKutu.classList.toggle('gizli', k === 'saglam'); fotoKutu.classList.toggle('gizli', k === 'saglam');
      uyari.classList.toggle('gizli', k === 'saglam');
    },
  }, a)));
  const uyari = el('p', { class: 'oneri gizli' }, 'Hasarlı ya da eksik iade ekipmanı kullanım dışına alır; amir onarımdan sonra geri açar. Dürüst söylemek seni suçlamaz: sicil ekipmana yazılır.');
  const dugme = el('button', { class: 'dugme', type: 'submit' }, `${e.kod} iade et`);
  const sahibiDegil = D.demo && e.kimde.kisi !== D.kioskKisi;
  main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => {
    const r = await api('iade', { ...kim.kimlik(), ekipman: e.kod, durum: s.durum, not: not.value, fotolar: s.durum === 'saglam' ? [] : await foto.al() });
    main.replaceChildren(main.firstChild, el('section', { class: `kart buyuk-sonuc ${r.kullanimDisi ? 'kotu' : 'iyi'}`, role: 'status' }, el('span', { class: 'im', 'aria-hidden': 'true' }, r.kullanimDisi ? '!' : '✓'),
      el('h2', {}, `${e.kod} iade alındı · ${r.durumAd}`),
      el('p', {}, r.kullanimDisi ? 'Ekipman kullanım dışına alındı ve amirin listesine düştü. Teşekkürler, bir sonraki kişi arızalı ekipmanla çıkmayacak.' : `${sure(r.sure)} senin üzerindeydi. Teşekkürler.`),
      el('div', { class: 'dugmeler' }, el('a', { class: 'dugme', href: `#/kiosk${kq()}` }, 'Kioska dön'))));
    main.tazele?.();
  }); } },
  el('h2', {}, 'İade et'),
  e.kimde.kalici ? el('p', { class: 'oneri' }, 'Kalıcı zimmet: iadeyi depo yöneticisi tutanakla alır.') : null,
  adina || (yetkili && sahibiDegil) ? el('p', { class: 'oneri' }, `${e.kimde.ad} adına iade alıyorsun (amir yetkisi).`) : sahibiDegil ? el('p', { class: 'oneri' }, `Bu ekipman ${e.kimde.ad} üzerinde. İadeyi o ya da amir yapabilir; kim olduğunu değiştir.`) : null,
  kim.dugum, el('label', {}, 'Ekipman nasıl?'), cipler, uyari, notKutu, fotoKutu, el('div', { class: 'dugmeler' }, dugme), hata));
}

/** Çalışanın kendi ekranı. Demoda seçili kişi; kurumda sicil + PIN ile açılır. */
SAYFALAR.benim = async (sayfa) => {
  const main = el('div');
  sayfa.append(main);
  const kim = kimAlani({ baslik: 'Kimin listesi?' });
  const icerik = el('div');
  const hata = hataKutusu();
  const goster = async () => {
    const b = await api('benim', kim.kimlik());
    icerik.replaceChildren(
      bolum(`Üzerindekiler · ${b.kisi.ad}`, b.acik.length ? `Vardiya ${b.vardiya.no} ${saat(b.vardiya.bit)}'de bitiyor.` : null,
        b.acik.length ? el('ul', { class: 'liste' }, b.acik.map((z) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.turAd),
          z.kalici ? el('span', { class: 'rozet ana' }, `Kalıcı · ${z.tutanak}`) : z.kayip ? el('span', { class: 'rozet kotu' }, 'Kayıp şüphesi') : null,
          z.kalici ? null : el('a', { class: 'dugme kucuk sag', href: `#/e/${z.ekipman}${kq()}` }, 'İade et')),
        el('div', { class: 'soluk kucuk' }, `${tarihSaat(z.alis)}'den beri (${sure(Date.now() - z.alis)})`)))) : el('p', { class: 'bos' }, 'Üzerinde ekipman yok.')),
      bolum('Belgelerin', 'Belgesi dolan kişiye o ekipman verilmez. Bitişe 30 gün kala sarı görünür.',
        el('table', {}, el('tbody', {}, b.belgeler.map((x) => el('tr', { class: 'belge-satir' }, el('td', {}, x.ad),
          el('td', {}, belgeRozet(x), x.bitis ? el('span', { class: 'bitis soluk kucuk' }, tarih(x.bitis)) : null)))))),
      bolum('Son hareketlerin', 'Yalnız sen ve amirin görür.', b.son.length ? el('div', { class: 'tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, ['Ekipman', 'Alış', 'İade', 'Durum'].map((h) => el('th', {}, h)))),
        el('tbody', {}, b.son.map((z) => el('tr', {}, el('td', {}, z.ekipman), el('td', {}, tarihSaat(z.alis)), el('td', {}, tarihSaat(z.iade)), el('td', {}, D.katalog.iadeDurumlari[z.iade_durumu] || z.iade_durumu || '')))))) : el('p', { class: 'bos' }, 'Henüz hareket yok.')));
  };
  main.append(sayfaBasi('Üzerimdekiler', 'Şu an üzerinde ne var, belgelerin ne zaman doluyor.'));
  if (D.demo) {
    main.append(kim.dugum, icerik);
    kim.dugum.querySelector('select').addEventListener('change', () => goster().catch((e) => toast(e.message)));
    await goster();
  } else {
    const dugme = el('button', { class: 'dugme', type: 'submit' }, 'Göster');
    main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await goster(); kim.temizle?.(); }); } }, kim.dugum, el('div', { class: 'dugmeler' }, dugme), hata), icerik);
  }
};

/** Vardiya amirinin ekranı. */
SAYFALAR.vardiya = async (main) => {
  const v = await api('vardiya');
  const o = v.ozet;
  const cumle = [
    o.kayip ? `${o.kayip} ekipman 12 saati geçti, iade edilmedi (kayıp şüphesi)` : null,
    o.onceki ? `${o.onceki} ekipman önceki vardiyadan kaldı` : null,
    o.engel ? `son 24 saatte ${o.engel} teslim engellendi` : null,
    o.kullanimDisi ? `${o.kullanimDisi} ekipman kullanım dışı ya da kayıp` : null,
  ].filter(Boolean);
  main.append(sayfaBasi(`Vardiya ${v.vardiya.no} · ${saat(v.vardiya.bas)}–${saat(v.vardiya.bit)}`, 'Şu an sahada ne var, ne eksik, kim neden alamadı.', el('a', { class: 'dugme ikincil', href: '#/sayim' }, 'Dolap sayımı'), el('a', { class: 'dugme ikincil', href: '#/kiosk' }, 'Kiosku aç')),
    el('p', { class: 'ozet-cumle' }, cumle.length ? `${cumle.join('; ')}.`.replace(/^./, (c) => c.toUpperCase()) : 'Her şey yerinde: kayıp şüphesi, engel ya da kullanım dışı ekipman yok.'),
    el('div', { class: 'sayilar' },
      [['Bu vardiyada sahada', o.bu, ''], ['Önceki vardiyadan kalan', o.onceki, o.onceki ? 'uyari' : ''], ['Kayıp şüphesi', o.kayip, o.kayip ? 'kotu' : ''], ['Engel (24 saat)', o.engel, o.engel ? 'uyari' : ''], ['Kullanım dışı / kayıp', o.kullanimDisi, o.kullanimDisi ? 'kotu' : '']]
        .map(([a, n, s]) => el('div', { class: `sayi ${s}` }, el('b', {}, n), el('span', {}, a)))));

  const kayip = v.acik.filter((z) => z.grup === 'kayip');
  if (kayip.length) {
    main.append(bolum('Kayıp şüphesi', `İade edilmeden ${D.katalog.ayarlar.kayipSaat} saat geçti. Sahada ara; bulunursa iade al, bulunamazsa kayıp olarak işaretle (ekipman listeden düşer).`,
      el('ul', { class: 'liste' }, kayip.map((z) => kayipSatiri(z)))));
  }
  const onceki = v.acik.filter((z) => z.grup === 'onceki');
  main.append(el('div', { class: 'izgara-2' },
    el('div', {},
      bolum('Önceki vardiyadan iade edilmeyen', 'Vardiyası bitti ama iade edilmedi. Kişi çıktıysa ekipmanı bulup adına iade al.',
        onceki.length ? el('ul', { class: 'liste' }, onceki.map((z) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.ad), el('span', { class: 'soluk kucuk' }, `${tarihSaat(z.alis)} · ${sure(Date.now() - z.alis)}`),
          el('a', { class: 'dugme kucuk ikincil sag', href: `#/e/${z.ekipman}?adina=1` }, 'Adına iade al'))))) : el('p', { class: 'bos' }, 'Yok.')),
      bolum('Son 24 saatte engellenen teslimler', 'Kim, neyi, hangi kapıda alamadı. Belge kapısı tekrar ediyorsa eğitim birimine haber ver.',
        v.engeller.length ? el('ul', { class: 'liste' }, v.engeller.map((g) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, g.ekipman), el('span', {}, g.ad), el('span', { class: 'rozet uyari' }, `${g.kapi}. kapı · ${D.katalog.kapilar[g.kapi]}`), el('span', { class: 'soluk kucuk sag' }, tarihSaat(g.tarih))),
          el('div', { class: 'kucuk' }, g.neden)))) : el('p', { class: 'bos' }, 'Engel yok.')),
      bolum(`Bu vardiyada sahada (${o.bu})`, null, v.acik.filter((z) => z.grup === 'bu').length ? el('div', { class: 'tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, ['Ekipman', 'Kimde', 'Alış'].map((h) => el('th', {}, h)))),
        el('tbody', {}, v.acik.filter((z) => z.grup === 'bu').map((z) => el('tr', {}, el('td', {}, el('a', { href: `#/ekipman/${z.ekipman}` }, z.ekipman), ' ', el('span', { class: 'soluk kucuk' }, z.turAd)), el('td', {}, z.ad), el('td', {}, saat(z.alis)))))))
        : el('p', { class: 'bos' }, 'Bu vardiyada henüz teslim yok.'))),
    el('div', {},
      bolum('Kullanım dışı ve kayıp', 'Onarım bitince ekipmanı açıp gerekçeyle geri aç.', v.kullanimDisi.length ? el('ul', { class: 'liste' }, v.kullanimDisi.map((e) => el('li', {}, el('div', { class: 'satir-bas' }, el('a', { href: `#/ekipman/${e.kod}` }, el('b', {}, e.kod)), el('span', { class: 'rozet kotu' }, e.durumAd), el('span', { class: 'soluk kucuk sag' }, e.tarih ? once(e.tarih) : '')),
        el('div', { class: 'kucuk' }, e.not || '')))) : el('p', { class: 'bos' }, 'Yok.')),
      bolum('Belgesi dolan ya da yaklaşan', 'Belgesi dolan kişiye o ekipman verilmez; önceden planla.', v.belgeUyari.length ? el('ul', { class: 'liste' }, v.belgeUyari.map((b) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, b.ad), belgeRozet(b)), el('div', { class: 'soluk kucuk' }, `${b.belgeAd} · ${b.vardiya}. vardiya · bitiş ${tarih(b.bitis)}`)))) : el('p', { class: 'bos' }, 'Yok.')),
      bolum('Periyodik kontrol', 'Süresi geçen ekipman teslim edilmez (1. kapı).', v.kontrolUyari.length ? el('ul', { class: 'liste' }, v.kontrolUyari.map((k) => el('li', {}, el('div', { class: 'satir-bas' }, el('a', { href: `#/ekipman/${k.kod}` }, el('b', {}, k.kod)), kontrolRozet(k))))) : el('p', { class: 'bos' }, 'Hepsi zamanında.')))));
};

function kayipSatiri(z) {
  const hata = hataKutusu();
  const not = el('input', { type: 'text', maxlength: 300, placeholder: 'Nerede arandı, kime haber verildi? (kayıp için zorunlu)' });
  const bul = el('button', { class: 'dugme kucuk', type: 'button' }, 'Bulundu, iade al');
  const kayb = el('button', { class: 'dugme kucuk tehlike', type: 'button' }, 'Kayıp olarak işaretle');
  const li = el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.turAd), el('span', {}, z.ad), el('span', { class: 'rozet kotu' }, sure(Date.now() - z.alis)), el('span', { class: 'soluk kucuk' }, `alış ${tarihSaat(z.alis)}`)),
    not, el('div', { class: 'dugmeler' }, bul, kayb), hata);
  const karar = (dugme, k) => islem(dugme, hata, async () => {
    await api(`zimmet/${z.id}/kayip`, { karar: k, not: not.value });
    toast(k === 'bulundu' ? `${z.ekipman} iade alındı.` : `${z.ekipman} kayıp olarak işaretlendi.`);
    yonlendir();
  });
  bul.addEventListener('click', () => karar(bul, 'bulundu'));
  kayb.addEventListener('click', () => karar(kayb, 'kayip'));
  return li;
}

/**
 * Dolap sayımı: amir dolaptaki ekipmanı tek tek işaretler; sistemin "burada olmalı" dediğiyle karşılaştırılır.
 * Sayım kimseyi suçlamaz: eksik "aranacak", fazla "iade alınmamış" demektir. Snipe-IT "audit" karşılığı (docs/KIYAS.md).
 */
SAYFALAR.sayim = async (main) => {
  const { bolgeler } = await api('sayim');
  let secili = bolgeler[0]?.bolge;
  const alan = el('div');
  const ciz = () => {
    const b = bolgeler.find((x) => x.bolge === secili);
    const kutular = b.ekipmanlar.map((e) => el('input', { type: 'checkbox', value: e.kod, 'aria-label': `${e.kod} yerinde` }));
    const hata = hataKutusu(), sonuc = el('div');
    const kaydet = el('button', { class: 'dugme', type: 'button', onclick: () => islem(kaydet, hata, async () => {
      const r = await api('sayim', { bolge: b.bolge, bulunan: kutular.filter((k) => k.checked).map((k) => k.value) });
      sonuc.replaceChildren(el('div', { class: `kart ${r.tamam ? '' : 'uyari-kenar'}` },
        el('h3', {}, r.tamam ? `${r.id}: her şey yerinde` : `${r.id}: ${r.eksik.length} eksik, ${r.fazla.length} iade alınmamış`),
        el('p', { class: 'kucuk' }, `${r.beklenen} ekipman beklendi, ${r.bulunan} işaretlendi.`),
        r.eksik.length ? el('div', {}, el('b', {}, 'Yerinde değil (aranacak)'), el('ul', { class: 'liste' }, r.eksik.map((x) => el('li', {}, el('a', { href: `#/ekipman/${x.kod}` }, el('b', {}, x.kod)), ' ',
          el('span', { class: 'soluk kucuk' }, x.sonKimde ? `son iade eden ${x.sonKimde}, ${tarihSaat(x.sonIade)}` : 'iade kaydı yok'))))) : null,
        r.fazla.length ? el('div', {}, el('b', {}, 'Yerinde ama sistemde birinin üzerinde'), el('ul', { class: 'liste' }, r.fazla.map((x) => el('li', {}, el('b', {}, x.kod), ' ',
          el('span', { class: 'soluk kucuk' }, `${x.kimde} · ${tarihSaat(x.alis)}`), el('a', { class: 'dugme kucuk ikincil sag', href: `#/e/${x.kod}?adina=1` }, 'Adına iade al'))))) : null));
      toast(r.tamam ? 'Sayım kaydedildi: her şey yerinde.' : 'Sayım kaydedildi.');
    }) }, 'Sayımı kaydet');
    const son = b.sonSayim;
    alan.replaceChildren(
      bolum(`${b.bolge} (${b.ekipmanlar.length})`, son ? `Son sayım ${son.saatOnce} saat önce, ${son.kim}${son.eksik.length ? ` · ${son.eksik.length} eksik: ${son.eksik.join(', ')}` : ' · eksik yoktu'}.` : 'Bu bölge henüz sayılmadı.',
        el('ul', { class: 'liste sayim' }, b.ekipmanlar.map((e, i) => el('li', {}, el('label', { class: 'satir' }, kutular[i], el('b', {}, e.kod), el('span', { class: 'soluk kucuk' }, e.turAd),
          e.kimde ? el('span', { class: 'rozet uyari' }, `${e.kimde.ad} üzerinde`) : e.durum !== 'uygun' ? el('span', { class: 'rozet kotu', title: 'Onarımda olabilir; yerinde olmaması eksik sayılmaz' }, 'Kullanım dışı · sayılmaz') : null)))),
        el('div', { class: 'dugmeler' }, kaydet), hata),
      sonuc);
  };
  const cipler = el('div', { class: 'cipler', role: 'group', 'aria-label': 'Bölge' }, bolgeler.map((b) => el('button', { type: 'button', class: 'cip', 'aria-pressed': String(b.bolge === secili), 'data-b': b.bolge, onclick: () => {
    secili = b.bolge; for (const c of cipler.children) c.setAttribute('aria-pressed', String(c.dataset.b === secili)); ciz();
  } }, b.bolge)));
  main.append(sayfaBasi('Dolap sayımı', 'Yerinde olanı işaretle. Kimsenin üzerinde görünmeyen ama yerinde olmayan ekipman "aranacak", birinin üzerinde görünüp yerinde duran ekipman "iade alınmamış" çıkar.', el('a', { class: 'dugme ikincil', href: '#/vardiya' }, 'Vardiya ekranı')),
    el('div', { class: 'kart' }, cipler), alan);
  ciz();
};

SAYFALAR.envanter = async (main) => {
  const { ekipmanlar } = await api('envanter');
  const s = { tur: '', sorun: false };
  const tablo = el('div', { class: 'kart tablo-sar' });
  const ciz = () => {
    const liste = ekipmanlar.filter((e) => (!s.tur || e.tur === s.tur) && (!s.sorun || e.durum !== 'uygun' || e.kimde?.kayip || ['gecti', 'yok', 'yaklasiyor'].includes(e.kontrol.durum)));
    tablo.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ['Kod', 'Tür', 'Durum', 'Kimde', 'Periyodik kontrol', 'Hasar (60 gün)'].map((h) => el('th', {}, h)))),
      el('tbody', {}, liste.map((e) => el('tr', {}, el('td', {}, el('a', { href: `#/ekipman/${e.kod}` }, el('b', {}, e.kod))), el('td', {}, e.turAd), el('td', {}, durumRozet(e)),
        el('td', {}, e.kimde ? `${e.kimde.ad} · ${tarihSaat(e.kimde.alis)}` : el('span', { class: 'soluk' }, '–')), el('td', {}, kontrolRozet(e.kontrol)), el('td', { class: 'sayi-h' }, e.hasar60 || '')))),
    ), el('p', { class: 'soluk kucuk' }, `${liste.length} ekipman`));
  };
  const cipler = el('div', { class: 'cipler', role: 'group', 'aria-label': 'Tür' }, [['', 'Hepsi'], ...D.katalog.turler.map((t) => [t.kod, t.ad])].map(([k, a]) => el('button', { type: 'button', class: 'cip', 'aria-pressed': String(k === ''), 'data-k': k, onclick: () => {
    s.tur = k; for (const b of cipler.children) b.setAttribute('aria-pressed', String(b.dataset.k === k)); ciz();
  } }, a)));
  const sorun = el('label', { class: 'satir' }, el('input', { type: 'checkbox', onchange: (e) => { s.sorun = e.target.checked; ciz(); } }), 'Yalnız sorunlular (kullanım dışı, kayıp şüphesi, kontrolü yaklaşan ya da geçen)');
  main.append(sayfaBasi('Envanter', `${ekipmanlar.length} paylaşımlı ekipman: durumu, kimde olduğu, kontrolü.`, el('a', { class: 'dugme ikincil', href: '#/etiketler' }, 'QR etiketlerini yazdır'), disaAktar('api/disa/envanter.csv')), el('div', { class: 'kart' }, cipler, sorun), tablo);
  ciz();
};

SAYFALAR.ekipman = async (sayfa, [kod]) => {
  const main = el('div');
  sayfa.append(main);
  const yukle = async () => {
    const e = await api(`ekipman/${encodeURIComponent(kod)}/gecmis`);
    const yetkili = ['amir', 'yonetici'].includes(D.oturum.rol);
    const OLAY = { hasar: 'Hasarlı iade', eksik: 'Eksik parça', kullanim_disi: 'Kullanım dışı', geri_acildi: 'Geri açıldı', kayip: 'Kayıp', bulundu: 'Bulundu', kontrol: 'Periyodik kontrol', sayim_eksik: 'Sayımda yoktu', sayim_fazla: 'Sayımda yerindeydi, iade alınmamış' };
    main.replaceChildren(...[
      el('section', { class: 'kart' }, el('div', { class: 'ekipman-bas' }, el('span', { class: 'kod' }, e.kod), el('div', {}, el('b', {}, e.ad), el('div', { class: 'soluk kucuk' }, `${e.turAd} · ${e.bolge}`)), durumRozet(e)),
        e.durumNotu ? el('p', { class: 'oneri' }, e.durumNotu) : null,
        e.kimde ? el('p', {}, `Şu an ${e.kimde.ad} üzerinde (${tarihSaat(e.kimde.alis)}).`) : null,
        el('div', { class: 'sayilar' }, el('div', { class: 'sayi' }, el('b', {}, e.kullanim.teslim30), el('span', {}, 'teslim (30 gün)')), el('div', { class: 'sayi' }, el('b', {}, `%${e.kullanim.oran}`), el('span', {}, 'zamanın bu kadarında birinin üzerinde')),
          el('div', { class: `sayi ${e.olaylar.filter((o) => ['hasar', 'eksik'].includes(o.tur)).length ? 'uyari' : ''}` }, el('b', {}, e.olaylar.filter((o) => ['hasar', 'eksik'].includes(o.tur)).length), el('span', {}, 'hasar/eksik (tüm geçmiş)'))),
        e.kontrol.durum !== 'gerekmez' ? el('p', {}, 'Periyodik kontrol: ', kontrolRozet(e.kontrol), ` · son ${tarih(e.sonKontrol)}${e.kontrol.sonraki ? ` · sonraki ${tarih(e.kontrol.sonraki)}` : ''}`) : null,
        e.kontrol.durum !== 'gerekmez' ? raporSatiri(e) : null,
        el('div', { class: 'dugmeler' }, el('a', { class: 'dugme ikincil kucuk', href: `#/e/${e.kod}` }, 'Kiosk sayfası'), el('a', { class: 'dugme ikincil kucuk', href: `#/etiketler?kod=${e.kod}` }, 'QR etiketi'))),
      yetkili ? durumFormu(e, yukle) : null,
      yetkili && e.kontrol.durum !== 'gerekmez' ? kontrolFormu(e, yukle) : null,
      bolum('Olaylar', 'Hasar, kullanım dışı, geri açma, kayıp ve periyodik kontrol. Sicil ekipmana bağlıdır.', e.olaylar.length ? el('ul', { class: 'zaman' }, e.olaylar.map((o) => el('li', {},
        el('div', {}, el('b', {}, OLAY[o.tur] || o.tur), ' · ', tarihSaat(o.tarih), ' · ', el('span', { class: 'soluk' }, o.kimAd)), o.not ? el('div', { class: 'kucuk' }, o.not) : null))) : el('p', { class: 'bos' }, 'Olay yok.')),
      bolum('Son hareketler', 'En yeni 10 hareket; daha eskiler aşağıda açılır.', hareketTablosu(e.hareketler.slice(0, 10)),
        e.hareketler.length > 10 ? el('details', {}, el('summary', {}, `Önceki ${e.hareketler.length - 10} hareket`), hareketTablosu(e.hareketler.slice(10))) : null),
    ].filter(Boolean));
  };
  await yukle();
};

function hareketTablosu(liste) {
  return el('div', { class: 'tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, ['Kim', 'Alış', 'İade', 'Süre', 'Durum'].map((h) => el('th', {}, h)))),
        el('tbody', {}, liste.map((z) => el('tr', {}, el('td', {}, z.ad, z.kalici ? el('span', { class: 'rozet ana' }, z.tutanak) : null), el('td', {}, tarihSaat(z.alis)), el('td', {}, z.iade ? tarihSaat(z.iade) : el('span', { class: 'rozet ana' }, 'Açık')),
          el('td', {}, z.iade ? sure(z.iade - z.alis) : sure(Date.now() - z.alis)),
          el('td', {}, z.durumAd ? el('span', { class: `rozet ${z.durum === 'saglam' ? 'iyi' : 'kotu'}` }, z.durumAd) : '', z.not ? el('div', { class: 'kucuk' }, z.not) : null, z.iadeEden ? el('div', { class: 'soluk kucuk' }, `İadeyi alan: ${z.iadeEden}`) : null, fotoSira(z.fotolar)))))));
}

function durumFormu(e, yenile) {
  const hedef = e.durum === 'uygun' ? 'kullanim_disi' : 'uygun';
  const not = el('input', { type: 'text', maxlength: 300, placeholder: hedef === 'uygun' ? 'Ne yapıldı? Ör. Ekran değişti, servis kontrol etti.' : 'Neden? Ör. Fren sesi geliyor, servise gidecek.' });
  const hata = hataKutusu();
  const muayeneGerek = hedef === 'uygun' && e.tur === 'kemer' && e.durum === 'kullanim_disi';
  const muayene = el('input', { type: 'checkbox' });
  const dugme = el('button', { class: `dugme ${hedef === 'uygun' ? '' : 'tehlike'}`, type: 'submit' }, hedef === 'uygun' ? (e.durum === 'kayip' ? 'Bulundu, geri aç' : 'Onarıldı, geri aç') : 'Kullanım dışına al');
  return el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api(`ekipman/${e.kod}/durum`, { durum: hedef, not: not.value, ...(muayeneGerek ? { yetkiliMuayene: muayene.checked } : {}) }); toast('Kaydedildi.'); await yenile(); }); } },
    el('h2', {}, hedef === 'uygun' ? 'Geri aç' : 'Kullanım dışına al'), el('p', { class: 'soluk kucuk' }, hedef === 'uygun' ? 'Gerekçe olay geçmişine yazılır.' : 'Kullanım dışı ekipman kioskta alınamaz (1. kapı).'),
    el('label', {}, 'Gerekçe', not),
    muayeneGerek ? el('label', { class: 'satir' }, muayene, 'Yetkili kişi kemeri muayene etti ve yazılı onay verdi (EN 365)') : null,
    el('div', { class: 'dugmeler' }, dugme), hata);
}
/** Son periyodik kontrol raporu: işletme dışında kullanılan ekipmanla birlikte son raporun bulunması gerekir (QR ekranında görünür). */
function raporSatiri(e) {
  const r = e.sonRapor;
  if (!r) return e.sonKontrol ? el('p', { class: 'soluk kucuk' }, 'Son rapor: ayrıntısı girilmemiş (rapor no, imza türü).') : null;
  return el('p', { class: 'kucuk' }, `Son rapor: ${r.no || 'numarasız'} · ${tarih(e.sonKontrol)} · ${r.imzaAd || ''}${r.katip ? ' · İSG-KATİP sözleşmeli' : ''}`);
}

function kontrolFormu(e, yenile) {
  const t = el('input', { type: 'date', value: isoGun(), max: isoGun() });
  const uygun = el('select', {}, el('option', { value: 'evet' }, 'Uygun'), el('option', { value: 'hayir' }, 'Uygunsuz (kullanım dışına al)'));
  const raporNo = el('input', { type: 'text', maxlength: 40, placeholder: 'Ör. PK-2026-114' });
  const imza = el('select', {}, el('option', { value: '' }, 'Seç'), Object.entries(D.katalog.imzaTurleri).map(([k, v]) => el('option', { value: k }, v)));
  const katip = el('input', { type: 'checkbox' });
  const not = el('input', { type: 'text', maxlength: 300, placeholder: 'Uygunsuzluk ya da kısa not' });
  const raporAlanlari = el('div', {}, el('div', { class: 'ucluk' }, el('label', {}, 'Rapor no', raporNo), el('label', {}, 'İmza türü', imza)),
    el('label', { class: 'satir' }, katip, 'Raporu düzenleyen kişinin İSG-KATİP\'te bu iş yeriyle sözleşmesi var'),
    el('p', { class: 'soluk kucuk' }, 'Sözleşmesiz düzenlenen periyodik kontrol raporu geçersizdir (23 Aralık 2025 yönetmelik değişikliği). Güvenli e-imzalı rapor geçerlidir. [doğrulanacak: İSG uzmanıyla]'));
  uygun.addEventListener('change', () => { raporAlanlari.hidden = uygun.value !== 'evet'; });
  const hata = hataKutusu();
  const dugme = el('button', { class: 'dugme', type: 'submit' }, 'Kontrolü kaydet');
  return el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api(`ekipman/${e.kod}/kontrol`, { tarih: t.value, uygun: uygun.value === 'evet', not: not.value, raporNo: raporNo.value, imza: imza.value, katip: katip.checked }); toast('Kontrol kaydedildi.'); await yenile(); }); } },
    el('h2', {}, 'Periyodik kontrol gir'), el('p', { class: 'soluk kucuk' }, `${e.turAd} için ${D.katalog.turler.find((x) => x.kod === e.tur).periyotAy} ayda bir. Kontrolü yetkili kişi yapar; burada sonucu, tarihini ve raporu kaydedersin.`),
    el('div', { class: 'ucluk' }, el('label', {}, 'Tarih', t), el('label', {}, 'Sonuç', uygun), el('label', {}, 'Not', not)), raporAlanlari, el('div', { class: 'dugmeler' }, dugme), hata);
}

SAYFALAR.hasar = async (main) => {
  const h = await api('hasar');
  main.append(sayfaBasi('Hasar sicili', `Son ${h.gun} günde hasarlı ya da eksik parçayla dönen ekipman.`, disaAktar('api/disa/hasar.csv')),
    el('p', { class: 'ozet-cumle' }, h.satirlar.length ? `${h.satirlar[0].kod} öne çıkıyor: ${h.satirlar[0].teslim} teslimde ${h.satirlar[0].hasar} hasar. Tekrar eden hasar çoğu zaman ekipmanın yenilenme zamanının geldiğini söyler.` : 'Son 60 günde hasarlı iade yok.'),
    el('div', { class: 'kart tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, ['Ekipman', 'Tür', 'Hasar', 'Teslim', 'Oran', 'Son not', 'Şu an'].map((x) => el('th', {}, x)))),
      el('tbody', {}, h.satirlar.map((r) => el('tr', {}, el('td', {}, el('a', { href: `#/ekipman/${r.kod}` }, el('b', {}, r.kod))), el('td', {}, r.turAd), el('td', { class: 'sayi-h' }, r.hasar), el('td', { class: 'sayi-h' }, r.teslim),
        el('td', { class: 'sayi-h' }, r.oran == null ? '–' : `%${sayi(r.oran)}`), el('td', { class: 'kucuk' }, r.sonNot, el('div', { class: 'soluk' }, once(r.sonTarih))), el('td', {}, el('span', { class: `rozet ${DURUM_SINIF[r.durum]}` }, r.durumAd))))))),
    el('details', { class: 'kart' }, el('summary', {}, 'Neden kişiye göre sıralama yok?'),
      el('p', {}, 'Zimmet bir izleme aracı değil. Hasarı çoğu zaman ekipmanın yaşı, kullanım yoğunluğu ya da hangi işte kullanıldığı açıklar; kişiye göre sıralama insanları hasarı saklamaya iter ve sicil boşalır. Kimin hangi ekipmanı aldığı ekipmanın kendi geçmişinde durur: bir olay incelemesi gerektiğinde oradan bakılır.')));
};

SAYFALAR.belgeler = async (main) => {
  const b = await api('belgeler');
  const yonetici = D.oturum.rol === 'yonetici';
  main.append(sayfaBasi('Yetki belgeleri', 'Kişi × belge. Belgesi dolan kişiye o ekipman verilmez (2. kapı).'),
    el('div', { class: 'kart tablo-sar' }, el('table', { class: 'belge-tablo' }, el('thead', {}, el('tr', {}, el('th', {}, 'Kişi'), el('th', {}, 'Vardiya'), b.turler.map((t) => el('th', {}, t.ad)))),
      el('tbody', {}, b.kisiler.map((k) => el('tr', {}, el('td', {}, k.ad, el('div', { class: 'soluk kucuk' }, k.sicil)), el('td', {}, k.vardiya), b.turler.map((t) => el('td', {}, belgeRozet(k.belgeler[t.kod]), k.belgeler[t.kod].bitis ? el('div', { class: 'soluk kucuk' }, tarih(k.belgeler[t.kod].bitis)) : null))))))));
  if (yonetici) {
    const kisi = el('select', {}, b.kisiler.map((k) => el('option', { value: k.kod }, k.ad)));
    const tur = el('select', {}, b.turler.map((t) => el('option', { value: t.kod }, t.ad)));
    const bitis = el('input', { type: 'date', min: isoGun(Date.now() + 86_400_000) });
    const no = el('input', { type: 'text', maxlength: 40, placeholder: 'İsteğe bağlı' });
    const oner = () => { const t = b.turler.find((x) => x.kod === tur.value); bitis.value = isoGun(Date.now() + t.gecerlilikAy * 30.44 * 86_400_000); };
    tur.addEventListener('change', oner); oner();
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme', type: 'submit' }, 'Belgeyi kaydet');
    main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api('belgeler', { kisi: kisi.value, tur: tur.value, bitis: bitis.value, belgeNo: no.value }); toast('Belge kaydedildi.'); yonlendir(); }); } },
      el('h2', {}, 'Belge gir ya da yenile'), el('p', { class: 'soluk kucuk' }, 'Bitiş tarihi türün kurum kuralına göre önerilir; belgedeki tarihi gir. Eski kayıt silinmez, en yeni geçerlidir.'),
      el('div', { class: 'ucluk' }, el('label', {}, 'Kişi', kisi), el('label', {}, 'Belge', tur), el('label', {}, 'Bitiş', bitis)), el('label', {}, 'Belge numarası', no), el('div', { class: 'dugmeler' }, dugme), hata));
  }
  main.append(egitimSartlariBolumu(b, yonetici));
};

/** İşe dönüş eğitimi şartları: açıkken o kişiye belge isteyen ekipman verilmez (2. kapı). */
function egitimSartlariBolumu(b, yonetici) {
  const acik = b.egitimSartlari.filter((s) => s.egitim == null);
  const kapali = b.egitimSartlari.filter((s) => s.egitim != null);
  const satir = (s) => el('li', {}, el('b', {}, s.ad), ` · ${s.sebepAd} · dönüş ${tarih(s.baslangic)} · `,
    s.egitim == null ? el('span', { class: 'rozet kotu' }, `${s.egitimAd} bekleniyor`) : el('span', { class: 'rozet iyi' }, `${s.egitimAd} verildi ${tarih(s.egitim)}`),
    yonetici && s.egitim == null ? egitimVerildiFormu(s) : null);
  const kart = el('section', { class: 'kart' }, el('h2', {}, 'İşe dönüş eğitimi'),
    el('p', { class: 'soluk kucuk' }, '6 aydan uzun ayrılıktan dönen çalışana bilgi yenileme, iş kazasından dönen çalışana ilave eğitim verilir (2 Nisan 2026 eğitim yönetmeliği). Şart açıkken belge isteyen ekipman (forklift, reach truck, transpalet, emniyet kemeri) verilmez. [doğrulanacak: İSG uzmanıyla]'),
    acik.length || kapali.length ? el('ul', { class: 'liste' }, [...acik, ...kapali].map(satir)) : el('p', { class: 'soluk' }, 'Açık şart yok.'));
  if (yonetici) {
    const kisi = el('select', {}, b.kisiler.map((k) => el('option', { value: k.kod }, k.ad)));
    const sebep = el('select', {}, Object.entries(D.katalog.egitimSebepleri).map(([k, v]) => el('option', { value: k }, v.ad)));
    const bas = el('input', { type: 'date', value: isoGun() });
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme ikincil', type: 'submit' }, 'Şart koy');
    kart.append(el('form', { onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api('egitim-sarti', { kisi: kisi.value, sebep: sebep.value, baslangic: bas.value }); toast('Şart kaydedildi.'); yonlendir(); }); } },
      el('h3', {}, 'Şart koy'), el('div', { class: 'ucluk' }, el('label', {}, 'Kişi', kisi), el('label', {}, 'Sebep', sebep), el('label', {}, 'İşe dönüş', bas)), el('div', { class: 'dugmeler' }, dugme), hata));
  }
  return kart;
}

function egitimVerildiFormu(s) {
  const t = el('input', { type: 'date', value: isoGun(), max: isoGun(), 'aria-label': 'Eğitim tarihi' });
  const hata = hataKutusu();
  const dugme = el('button', { class: 'dugme metin', type: 'submit' }, 'Eğitim verildi');
  return el('form', { class: 'satir-ici', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { await api(`egitim-sarti/${s.id}/verildi`, { tarih: t.value }); toast('Eğitim kaydedildi; teslim kapısı açıldı.'); yonlendir(); }); } }, ' ', t, ' ', dugme, hata);
}

SAYFALAR.kalici = async (main) => {
  const k = await api('kalici');
  const yonetici = D.oturum.rol === 'yonetici';
  main.append(sayfaBasi('Kalıcı zimmet', 'Tablet gibi kişiye uzun süreli verilen cihazlar. Teslim ve iade tutanakla yapılır.'),
    bolum('Zimmetli', null, k.acik.length ? el('ul', { class: 'liste' }, k.acik.map((z) => el('li', {}, el('div', { class: 'satir-bas' }, el('b', {}, z.ekipman), el('span', {}, z.ad), el('span', { class: 'rozet ana' }, z.tutanak), el('span', { class: 'soluk kucuk' }, tarih(z.alis)),
      el('span', { class: 'sag dugmeler' }, el('a', { class: 'dugme kucuk ikincil', href: `#/tutanak/${z.id}` }, 'Tutanak'), yonetici ? el('a', { class: 'dugme kucuk ikincil', href: `#/e/${z.ekipman}?adina=1` }, 'İade al') : null))))) : el('p', { class: 'bos' }, 'Kalıcı zimmet yok.')));
  if (yonetici) {
    const ekip = el('select', {}, k.bosta.filter((e) => e.durum === 'uygun').map((e) => el('option', { value: e.kod }, `${e.kod} · ${e.ad}`)));
    const kisi = el('select', {}, k.kisiler.map((x) => el('option', { value: x.kod }, `${x.ad} (${D.katalog.roller[x.rol]})`)));
    const not = el('input', { type: 'text', maxlength: 300, placeholder: 'Aksesuar, seri no… (tutanağa yazılır)' });
    const hata = hataKutusu();
    const dugme = el('button', { class: 'dugme', type: 'submit', disabled: !ekip.options.length }, 'Zimmetle ve tutanağı aç');
    main.append(el('form', { class: 'kart', onsubmit: (ev) => { ev.preventDefault(); islem(dugme, hata, async () => { const r = await api('kalici', { ekipman: ekip.value, kisi: kisi.value, not: not.value }); location.hash = `#/tutanak/${r.id}`; }); } },
      el('h2', {}, 'Yeni kalıcı zimmet'), ekip.options.length ? null : el('p', { class: 'bos' }, 'Boşta tablet yok.'),
      el('div', { class: 'ucluk' }, el('label', {}, 'Ekipman', ekip), el('label', {}, 'Kime', kisi), el('label', {}, 'Not', not)), el('div', { class: 'dugmeler' }, dugme), hata));
  }
};

SAYFALAR.tutanak = async (main, [id]) => {
  const t = await api(`tutanak/${encodeURIComponent(id)}`);
  main.append(el('div', { class: 'dugmeler yazdirma-gizle' }, el('button', { class: 'dugme', type: 'button', onclick: () => window.print() }, 'Yazdır'), el('a', { class: 'dugme ikincil', href: '#/kalici' }, 'Geri')),
    el('article', { class: 'kart tutanak' }, el('h1', {}, t.iade ? 'Zimmet İade Tutanağı' : 'Zimmet Teslim Tutanağı'), el('p', { class: 'soluk' }, `Tutanak no: ${t.tutanak} · Yıldız Ev & Yaşam${D.demo ? ' (kurgusal)' : ''}`),
      el('table', {}, el('tbody', {},
        [['Ekipman', `${t.ekipman.kod} · ${t.ekipman.ad} (${t.ekipman.tur})`], ['Teslim alan', `${t.kisi.ad} · sicil ${t.kisi.sicil} · ${t.kisi.rolAd}`], ['Teslim tarihi', tarihSaat(t.alis)], ['Teslim eden', t.veren || '–'],
          ['Not', t.not || '–'], ...(t.iade ? [['İade tarihi', tarihSaat(t.iade)], ['İade durumu', D.katalog.iadeDurumlari[t.iadeDurumu] || t.iadeDurumu], ['İadeyi alan', t.iadeAlan || '–']] : [])]
          .map(([a, b]) => el('tr', {}, el('td', {}, a), el('td', {}, b))))),
      el('p', { class: 'kucuk' }, 'Teslim alan, ekipmanı sağlam ve çalışır halde aldığını; iş amacı dışında kullanmayacağını, kaybolması ya da hasar görmesi durumunda derhal bildireceğini kabul eder. Bu tutanak iki nüsha düzenlenir.'),
      el('div', { class: 'imzalar' }, el('div', {}, 'Teslim eden', el('br'), t.veren || ''), el('div', {}, 'Teslim alan', el('br'), t.kisi.ad)),
      el('p', { class: 'soluk kucuk' }, 'Islak imzalı nüsha kişinin dosyasında saklanır [doğrulanacak: kurumun İK ve hukuk birimiyle tutanak metni]. Sistem kaydı denetim kaydında durur.')));
};

SAYFALAR.etiketler = async (main, _p, q) => {
  const { ekipmanlar } = await api('envanter');
  const liste = q.get('kod') ? ekipmanlar.filter((e) => e.kod === q.get('kod')) : ekipmanlar;
  main.append(sayfaBasi('QR etiketleri', 'Etiketi ekipmanın görünür yerine yapıştır. Okutunca o ekipmanın teslim/iade sayfası açılır.', el('button', { class: 'dugme', type: 'button', onclick: () => window.print() }, 'Yazdır')),
    D.demo ? el('p', { class: 'oneri yazdirma-gizle' }, 'Demoda etiket demo adresini açar. Kurumda bağlantıya kiosk kodu da girer; etiketi okutan sicil ve PIN\'iyle devam eder.') : null,
    el('div', { class: 'etiketler' }, liste.map((e) => el('div', { class: 'etiket' }, el('img', { src: `api/qr/${e.kod}.svg`, alt: `${e.kod} için QR kod`, loading: 'lazy' }), el('b', {}, e.kod), el('span', {}, e.turAd)))));
};

SAYFALAR.pano = async (main) => {
  const p = await api('pano');
  const s = p.simdi;
  const enCokKapi = Object.entries(p.engelKapi).sort((a, b) => b[1] - a[1])[0];
  main.append(sayfaBasi('Pano', 'Son 30 gün ve şu an. Kişi sıralaması yok: amaç ekipman ve süreç kararıdır.'),
    el('p', { class: 'ozet-cumle' }, `Son 30 günde ${sayi(p.teslim)} teslim, ${p.engel} engel${p.engel ? ` (en çok ${enCokKapi[0]}. kapı: ${D.katalog.kapilar[enCokKapi[0]].toLowerCase()})` : ''}, ${p.hasar} hasarlı iade, ${p.kayip} kayıp. Şu an ${s.kullanimDisi} ekipman kullanım dışı, ${s.belgeDoldu + s.belgeYaklasiyor} çalışanın belgesi dolmuş ya da 30 gün içinde doluyor.`),
    el('div', { class: 'sayilar' },
      [['Şu an sahada', s.acik, '#/vardiya', ''], ['Kayıp şüphesi', s.kayip, '#/vardiya', s.kayip ? 'kotu' : ''], ['Kullanım dışı', s.kullanimDisi, '#/envanter', s.kullanimDisi ? 'kotu' : ''],
        ['Belgesi dolan', s.belgeDoldu, '#/belgeler', s.belgeDoldu ? 'kotu' : ''], ['Belgesi yaklaşan', s.belgeYaklasiyor, '#/belgeler', s.belgeYaklasiyor ? 'uyari' : ''], ['Kontrolü geçen', s.kontrolGecti, '#/envanter', s.kontrolGecti ? 'kotu' : '']]
        .map(([a, n, h, c]) => el('a', { class: `sayi ${c}`, href: h }, el('b', {}, n), el('span', {}, a)))),
    el('div', { class: 'izgara-2' },
      bolum('Kullanım oranı (30 gün)', 'Türün ekipman saatlerinin ne kadarında biri üzerindeydi. Çok düşükse fazla ekipman, %70 üstüyse sıra bekleme olabilir.',
        el('ul', { class: 'cubuk-liste' }, p.kullanim.map((k) => { const c = el('i'); c.style.width = `${Math.min(100, k.oran)}%`; return el('li', {}, el('span', {}, k.ad, el('span', { class: 'soluk kucuk' }, ` · ${k.adet} adet${k.kullanimDisi ? `, ${k.kullanimDisi} kullanım dışı` : ''}`)), el('span', { class: 'cubuk', role: 'img', 'aria-label': `%${k.oran}` }, c), el('b', { class: 'sayi-h' }, `%${k.oran}`)); }))),
      bolum('Engeller kapıya göre (30 gün)', 'Hangi kural en çok devreye girdi?', el('table', {}, el('tbody', {}, Object.entries(p.engelKapi).map(([k, n]) => el('tr', {}, el('td', {}, `${k}. ${D.katalog.kapilar[k]}`), el('td', { class: 'sayi-h' }, n))))),
        el('p', { class: 'soluk kucuk' }, `${p.gecIade} teslim ${D.katalog.ayarlar.kayipSaat} saatten geç iade edildi.`))),
    bolum('Haftalık eğilim', 'Son 8 hafta.', haftaGrafik(p.hafta)),
    el('p', {}, el('a', { href: '#/hasar' }, 'Hasar siciline git →')));
};

function haftaGrafik(hafta) {
  const W = 640, H = 200, sol = 36, alt = 26, ust = 10;
  const en = Math.max(1, ...hafta.map((h) => h.teslim));
  const adim = Math.max(1, Math.ceil(en / 4 / 10) * 10);
  const tepe = adim * 4;
  const y = (v) => ust + (H - ust - alt) * (1 - v / tepe);
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafik', role: 'img', 'aria-label': 'Son 8 haftada haftalık teslim sayısı' });
  for (let v = 0; v <= tepe; v += adim) g.append(svg('line', { x1: sol, x2: W, y1: y(v), y2: y(v), class: 'eksen' }), svg('text', { x: sol - 6, y: y(v) + 4, 'text-anchor': 'end' }, v));
  const gen = (W - sol) / hafta.length, w = gen * 0.5;
  hafta.forEach((h, i) => {
    const x = sol + i * gen + (gen - w) / 2, hh = y(0) - y(h.teslim);
    const r = svg('path', { d: hh > 4 ? `M${x} ${y(0)} V${y(h.teslim) + 4} q0 -4 4 -4 H${x + w - 4} q4 0 4 4 V${y(0)} Z` : `M${x} ${y(0)} V${y(h.teslim)} H${x + w} V${y(0)} Z`, class: 's1' });
    r.append(svg('title', {}, `${tarih(h.bas)} haftası: ${h.teslim} teslim, ${h.engel} engel, ${h.hasar} hasar`));
    g.append(r, svg('text', { x: x + w / 2, y: H - 8, 'text-anchor': 'middle' }, new Date(h.bas).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit' })));
  });
  return el('div', {}, g, el('details', {}, el('summary', {}, 'Tablo olarak gör (engel ve hasar dahil)'),
    el('table', {}, el('thead', {}, el('tr', {}, ['Hafta', 'Teslim', 'Engel', 'Hasar'].map((x) => el('th', {}, x)))),
      el('tbody', {}, hafta.map((h) => el('tr', {}, el('td', {}, tarih(h.bas)), el('td', { class: 'sayi-h' }, h.teslim), el('td', { class: 'sayi-h' }, h.engel), el('td', { class: 'sayi-h' }, h.hasar)))))));
}

SAYFALAR.denetim = async (main) => {
  const { kayitlar } = await api('denetim?limit=150');
  const EYLEM = { teslim: 'Teslim', iade: 'İade', adina_iade: 'Adına iade', kullanim_disi: 'Kullanım dışı (kontrol listesi)', durum_degisti: 'Durum değişti', kontrol_girildi: 'Periyodik kontrol', kayip: 'Kayıp', sayim: 'Dolap sayımı',
    egitim_sarti: 'Eğitim şartı kondu', egitim_verildi: 'Eğitim verildi', belge_eklendi: 'Belge girildi', kalici_zimmet: 'Kalıcı zimmet', sentetik_veri: 'Sentetik veri üretildi', giris: 'Giriş', pin_kilit: 'PIN kilidi', kisi_eklendi: 'Kişi eklendi', kisi_pasif: 'Kişi pasif', pin_degisti: 'PIN değişti' };
  main.append(sayfaBasi('Denetim kaydı', 'Kim, ne zaman, ne yaptı. Yalnız eklenir; düzenlenemez, silinemez. Son 150 kayıt.'),
    el('div', { class: 'kart tablo-sar' }, el('table', {}, el('thead', {}, el('tr', {}, ['Zaman', 'Kim', 'Eylem', 'Kayıt', 'Ayrıntı'].map((b) => el('th', {}, b)))),
      el('tbody', {}, kayitlar.map((k) => el('tr', {}, el('td', {}, tarihSaat(k.tarih)), el('td', {}, k.kimAd), el('td', {}, EYLEM[k.eylem] || k.eylem),
        el('td', {}, k.nesne && /^[A-Z]{1,2}-\d{2}$/.test(k.nesne) ? el('a', { href: `#/ekipman/${k.nesne}` }, k.nesne) : k.nesne || ''),
        el('td', { class: 'kucuk soluk' }, k.ayrinti ? Object.entries(k.ayrinti).filter(([, v]) => v != null).map(([a, v]) => `${a}: ${v}`).join(' · ') : '')))))));
};

// --- Yönlendirme ------------------------------------------------------------------------
async function rolSec(rol) {
  await api('rol', { rol });
  D.kioskKisi = DEMO_KISI[rol];
  await oturumYenile();
}

async function oturumYenile() {
  const o = await api('oturum', undefined, { sessiz: true });
  D.demo = o.demo; D.alan = o.alan; D.oturum = o.oturum; D.oidc = o.oidc;
  if ((D.alan || !D.demo) && !D.katalog) { try { D.katalog = await api('katalog', undefined, { sessiz: true }); } catch { /* alan yoksa sonra */ } }
  ustBar();
}

function ustBar() {
  const menu = $('menu'), kutu = $('rol-kutu');
  menu.replaceChildren(); kutu.replaceChildren();
  $('demo-serit').classList.toggle('gizli', !(D.demo && D.alan));
  if (!D.oturum) return;
  for (const [href, ad] of MENU[D.oturum.rol]) menu.append(el('a', { href }, ad));
  if (D.demo) {
    const sec = el('select', { 'aria-label': 'Rol', onchange: async () => { await rolSec(sec.value); location.hash = ROL_ANASAYFA[sec.value]; } },
      Object.entries(D.katalog?.roller || {}).map(([k, a]) => el('option', { value: k, selected: k === D.oturum.rol }, a)));
    kutu.append(el('span', {}, 'Rol:'), sec);
  } else {
    kutu.append(el('span', {}, D.oturum.ad), el('button', { type: 'button', onclick: async () => { await api('cikis', {}); await oturumYenile(); location.hash = '#/'; } }, 'Çıkış'));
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
async function yonlendir() {
  const benim = ++sira;
  const [yol, sorgu] = location.hash.replace(/^#\/?/, '').split('?');
  const [ad, ...param] = yol.split('/');
  const q = new URLSearchParams(sorgu || '');
  if (q.get('k')) D.k = q.get('k'); // QR'daki kiosk kodu bu sekme açık kaldıkça bellekte durur
  const main = $('icerik');
  if (D.demo && !D.alan && ad) { location.hash = '#/'; return; }
  if (!D.demo && !D.oturum && !ACIK_SAYFALAR.includes(ad)) { location.hash = '#/'; return; }
  if (D.demo && D.oturum && !D.kioskKisi) D.kioskKisi = DEMO_KISI[D.oturum.rol];
  const sayfa = SAYFALAR[ad] || SAYFALAR[''];
  const yeni = el('div');
  try {
    if (!D.katalog && (D.alan || !D.demo)) D.katalog = await api('katalog');
    await sayfa(yeni, param, q);
  } catch (e) {
    if (benim !== sira) return;
    yeni.replaceChildren(el('div', { class: 'kart' }, el('h1', {}, e.durum === 403 ? (e.kod === 'kiosk_kodu' ? 'QR kodu okutun' : 'Bu sayfa bu rol için değil') : e.durum === 404 ? 'Bulunamadı' : 'Bir sorun oldu'), el('p', {}, e.message),
      el('a', { class: 'dugme', href: D.oturum ? ROL_ANASAYFA[D.oturum.rol] : '#/' }, 'Başlangıca dön')));
  }
  if (benim !== sira) return;
  main.replaceChildren(...yeni.childNodes);
  // Yana kayan tablolar klavyeyle de kaydırılabilsin (WCAG: odaklanabilir kaydırma alanı)
  for (const t of main.querySelectorAll('.tablo-sar:not([tabindex])')) {
    t.tabIndex = 0; t.setAttribute('role', 'region');
    t.setAttribute('aria-label', t.closest('section')?.querySelector('h2')?.textContent || 'Tablo');
  }
  isaretle();
  if (location.hostname === 'zimmet.ysfdurak.com') window.olcumKuyruk.push(['ekran', ad || 'baslangic']);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', yonlendir);
(async () => {
  try { await oturumYenile(); } catch (e) { $('icerik').replaceChildren(el('p', { class: 'form-hata' }, e.ag ? e.message : `Sunucuya ulaşılamadı: ${e.message}`)); return; }
  if (!location.hash && D.oturum && (D.alan || !D.demo)) location.hash = '#/';
  yonlendir();
})();

// Gizlilik bağlantısı (Aralık 2026): yalnız canlı demoda (*.ysfdurak.com) görünür; ölçüm de yalnız orada yapılır.
// Kurum kurulumunda görünmez: kurumun çalışanı ölçülmez, aydınlatmayı kurum kendisi yapar.
(() => { const g = document.getElementById('gizlilik-baglanti'); if (g && /(^|\.)ysfdurak\.com$/.test(location.hostname)) g.hidden = false; })();
