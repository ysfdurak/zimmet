// HTTP katmanı: /api (arayüz), /mcp (Claude, anahtarla), arayüz dosyaları. Kural içermez: isteği servise iletir,
// hatayı HTTP'ye çevirir, oturumu ve kiosktaki kişiyi çözer, güvenlik başlıklarını ve sınırları uygular.
//
// Oturum:
//   Demo  : "zimmet_alan" çerezi ziyaretçinin kendi alanını, "zimmet_rol" çerezi seçtiği rolü taşır. Kioskta kişi listeden seçilir.
//   Kurum : amir ve yönetici e-posta + parolayla girer ("zimmet_oturum" çerezi; veritabanında yalnız özeti durur).
//           Kiosk (ortak tablet ya da ekipmandaki QR) oturum açmaz: her teslim ve iadede sicil + 6 haneli PIN istenir,
//           ayrıca QR bağlantısındaki KIOSK_KODU gerekir. 5 yanlış PIN'de o sicil 15 dakika kilitlenir.
import { VARSAYILAN, saatDilimi } from '../src/cekirdek/saat-dilimi.js';
import { dilleCalistir } from './i18n.js';
import { adCevirici, adlariSar } from './adlar-en.mjs';
import evrenAdlari from '../src/evren/evren.json' with { type: 'json' };
import { createHash, createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gercekIp, sinirAnahtari } from './gercek-ip.js';
import { KuralHatasi, servisOlustur } from './servis.js';
import { createMcpHandler } from './mcp.js';
import { alanYoneticisi } from './alanlar.js';
import { csv, csvGonder } from './csv.js';
import { OidcHatasi, STATE_CEREZI, adrestenState, oidcOlustur, rolBul } from './oidc.js';
import { kancaOlustur } from './kanca.js';
import { openStore } from './store.js';
import { FOTO_SINIRI, fotoTemizle, eskiFotolariTemizle } from './foto.js';
import { AYARLAR, KISILER, KOD_BICIMI, ROLLER, demoPin, vardiyaAyarla } from '../src/cekirdek/katalog.js';
import QRCode from 'qrcode';
import { anahtarBul, sunulanAnahtar } from './ortak-mcp.js';
import { statikSunucu } from './statik.js';
import { kurulumGunu } from '../src/cekirdek/saat-dilimi.js';

const TURLER = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const GOVDE_SINIRI = 16 * 1024;
// Tek dış adres ortak ölçüm servisi; betiği yalnız resmî demo adresinde yüklenir (web/app.js). Dış yazı tipi yok.
const CSP = "default-src 'self'; script-src 'self' https://olcum.ysfdurak.com; style-src 'self'; img-src 'self' blob:; connect-src 'self' https://olcum.ysfdurak.com; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
const DEMO_KISI = { calisan: 'K-O04', amir: 'K-AKOC', isg: 'K-ESAHIN', yonetici: 'K-NBOZKURT' };

/** Kimliği oturumdan ya da sicil + PIN'den alan uçlar (ortak tablet). */
const KIOSK_UCLARI = ['/api/teslim/on', '/api/teslim', '/api/iade', '/api/benim', '/api/liste'];

const SURUM = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

/** Ekipman adresleri: kod kuralı katalogdan gelir (KOD_BICIMI). */
const YOL = Object.fromEntries(Object.entries({ ekipman: '/api/ekipman/(KOD)', qr: '/api/qr/(KOD)\\.svg', gecmis: '/api/ekipman/(KOD)/gecmis', durum: '/api/ekipman/(KOD)/durum', hasar: '/api/ekipman/(KOD)/hasar', kontrol: '/api/ekipman/(KOD)/kontrol' })
  .map(([ad, y]) => [ad, new RegExp(`^${y.replace('KOD', KOD_BICIMI)}$`)]));

export function createApp({ config, log = () => {}, simdi = Date.now, fetchFn = globalThis.fetch }) {
  const BASLANGIC = simdi();
  const ozet = (v) => createHash('sha256').update(String(v)).digest();
  const mcpAnahtarlari = config.mcpAnahtarlari.map((a) => ({ kisi: a.kisi, ozet: ozet(a.anahtar) }));
  const appOrigin = new URL(config.appUrl).origin;
  const tuz = randomBytes(16).toString('hex'); // IP özeti için; yeniden başlatınca değişir (IP hiçbir yere yazılmaz)
  vardiyaAyarla(config.vardiyaBaslari ?? []);
  const alanlar = config.demo ? alanYoneticisi({ config, simdi, log }) : null;
  const kurumStore = config.demo ? null : openStore(join(config.dataDir, 'zimmet.db'));
  // Web kancası (KANCA_URL): ekipman kullanım dışına düşünce kurumun sistemine (bakım iş emri, Teams).
  const kanca = kancaOlustur({ ...config.kanca, proje: 'zimmet', surum: SURUM, depo: kurumStore?.db, fetchFn, gunluk: log }); // kalıcı kuyruk: kurum veritabanında
  const fotoDir = join(config.dataDir, 'foto');
  if (!config.demo) { mkdirSync(fotoDir, { recursive: true }); eskiFotolariTemizle(fotoDir, join(config.dataDir, '.foto-temizlik-2')); }
  const servisler = new WeakMap();
  const servisAl = (store) => {
    let s = servisler.get(store);
    if (!s) servisler.set(store, (s = servisOlustur({ store, simdi, demo: config.demo, saglikAy: config.saglikRaporuAy, saglikGecisGun: config.saglikGecisGun })));
    return s;
  };
  // Kurum: servis açılışta kurulur; sağlık raporu kuralının devreye girdiği gün (geçiş süresinin başlangıcı) ilk açılışta kaydedilir.
  if (kurumStore) servisAl(kurumStore);
  // MCP okuyucusu: anahtarın bağlı olduğu kişinin rolü ve kapsamı. Bağsız anahtar yalnız demoda (yönetici gözü).
  // Çalışan rolü MCP'den okuyamaz (web'de de pano yok); kişi silinir ya da pasifleşirse anahtar hemen işe yaramaz.
  const mcpOkuyucu = (kod) => {
    if (!kod) return config.demo ? { rol: 'yonetici', kisi: 'mcp', ad: 'MCP' } : null;
    const k = config.demo ? KISILER.find((x) => x.kod === kod) : kurumStore.get('SELECT kod, ad, rol FROM kisi WHERE kod = ? AND aktif = 1', kod);
    return k && k.rol !== 'calisan' && ROLLER[k.rol] ? { rol: k.rol, kisi: k.kod, ad: k.ad } : null;
  };
  const mcp = config.mcpEnabled ? createMcpHandler({ servis: () => servisAl(config.demo ? alanlar.vitrin() : kurumStore), demo: config.demo, log }) : null;

  // Arayüz dosyaları açılışta belleğe alınır (web/ ve bir alt klasör); yalnız bilinen türler (dizin gezme olmaz).
  const statikGonder = statikSunucu();
  const dosyalar = new Map();
  const yukle = (dizin, onek) => {
    for (const ad of readdirSync(dizin)) {
      const tam = join(dizin, ad);
      if (statSync(tam).isDirectory()) { if (!onek) yukle(tam, `/${ad}`); continue; }
      if (TURLER[extname(ad)]) dosyalar.set(`${onek}/${ad}`, { tur: TURLER[extname(ad)], icerik: readFileSync(tam) });
    }
  };
  yukle(config.webDir, '');
  // Kurum geri bildirimi (ysfdurak.com/sablonlar/geri-bildirim): index.html'deki <meta name="geri-bildirim"> etiketine
  // ZIMMET_GERI_BILDIRIM_ADRES (data-adres: GitHub ve geliştirici adresi gizlenir) ya da ZIMMET_GERI_BILDIRIM=kapali (data-kapali)
  // yazılır. Kurum hazır imajı kullandığı için ayar dosyadan değil ortamdan gelir.
  // Kurulumun saat dilimi her sayfanın <html> etiketine yazılır; tarayıcı tarih ve saati ona göre gösterir (web/saat-dilimi.js).
  if (saatDilimi() !== VARSAYILAN) for (const [yol, x] of dosyalar) if (yol.endsWith('.html')) x.icerik = Buffer.from(x.icerik.toString('utf8').replace('<html ', `<html data-saat-dilimi="${saatDilimi().replace(/[^A-Za-z0-9_+/-]/g, '')}" `));
  const anaSayfa = dosyalar.get('/index.html');
  if (anaSayfa) anaSayfa.icerik = Buffer.from(geriBildirimMeta(anaSayfa.icerik.toString('utf8'), config.geriBildirim));

  const ziyaretci = (req) => ozet(tuz + sinirAnahtari(gercekIp(req))).toString('base64url').slice(0, 22);
  // Geçici yük testi anahtarı (YUK_TESTI_ANAHTARI): yalnız tanımlıyken ve X-Yuk-Testi başlığı tutuyorsa istek
  // sınırlara girmez. Tek IP'den çok kullanıcıyı taklit eden test, korumayı değil kapasiteyi ölçebilsin diye.
  const yukOzet = config.yukTestiAnahtari ? ozet(config.yukTestiAnahtari) : null;
  const yukTestiMi = (req) => {
    const v = req.headers['x-yuk-testi'];
    return !!yukOzet && typeof v === 'string' && v.length > 0 && timingSafeEqual(ozet(v), yukOzet);
  };
  const testIstekleri = new WeakSet();
  const sayaclar = new Map();
  /** Basit pencere sayacı: anahtar başına pencerede en çok `sinir` istek. Yük testi isteği sayılmaz. */
  function sinirla(anahtar, sinir, pencere, req) {
    if (req && testIstekleri.has(req)) return true;
    const an = simdi();
    const k = sayaclar.get(anahtar);
    if (!k || an - k.bas > pencere) { sayaclar.set(anahtar, { bas: an, n: 1, pencere }); return true; }
    return ++k.n <= sinir;
  }

  /**
   * Fotoğraf sınırı (ZIM-06, 24 Aralık 2026; Kalkan'daki üç katlı sınırın aynısı). Bütün depo tek dış IP'den çıkar: ağ başına
   * saatte 30 fotoğraf, vardiya değişiminde ya da etiketteki kodu bilen biri doldurunca fotoğrafı zorunlu hasarlı iadeyi bütün
   * depoda durduruyordu. Girişli kişi yalnız kendi payından yer, ağ payına takılmaz. Girişsiz yükleme (kiosk) cihaz ve ağ
   * payından yer; tanınmayan cihaz (çerezsiz ya da çerezi bir saatten yeni) ağ payının en çok yarısını doldurabilir.
   * Yer gövde okunmadan ayrılır, yükleme tutmazsa geri verilir. Sayaç bellektedir; IP ve cihaz hiçbir kayda yazılmaz.
   */
  const SAAT_MS = 3_600_000;
  const sayac = (anahtar) => { const k = sayaclar.get(anahtar); return k && simdi() - k.bas <= SAAT_MS ? k.n : 0; };
  function fotoSiniri(req, oturum, kim) {
    const cihaz = cihazOku(cerezler(req).zimmet_cihaz);
    const paylar = oturum?.kisi ? [[`foto:k:${oturum.kisi}`, config.saatlikFoto]] : [[`foto:ag:${kim}`, config.saatlikFotoAg],
      ...(cihaz ? [[`foto:c:${cihaz.no}`, config.saatlikFoto]] : []),
      ...(cihaz?.tanidik ? [] : [[`foto:yeni:${kim}`, Math.max(1, Math.floor(config.saatlikFotoAg / 2))]])];
    return {
      dolu: !testIstekleri.has(req) && paylar.some(([a, s]) => sayac(a) >= s),
      say: () => { for (const [a, s] of paylar) sinirla(a, s, SAAT_MS, req); },
      geriVer: () => { for (const [a] of paylar) { const k = sayaclar.get(a); if (k?.n > 0 && !testIstekleri.has(req)) k.n--; } },
    };
  }
  // Cihaz çerezi (kurum): yalnız fotoğraf sınırı için, rastgele ve imzalı; hiçbir kayda yazılmaz.
  const cihazImza = (no) => createHmac('sha256', tuz).update(no).digest('base64url').slice(0, 22);
  const cihazYaz = () => { const no = `${randomBytes(12).toString('base64url')}-${simdi().toString(36)}`; return `${no}.${cihazImza(no)}`; };
  const cihazOku = (v) => {
    const [no, imza] = String(v || '').split('.');
    if (!/^[A-Za-z0-9_-]{16}-[0-9a-z]{6,10}$/.test(no) || imza !== cihazImza(no)) return null;
    return { no, tanidik: simdi() - parseInt(no.slice(17), 36) > SAAT_MS };
  };

  /**
   * Yalnız BAŞARISIZ denemeyi sayan IP sınırı (giriş, PIN). Kurumda bütün çalışanlar tek dış IP'den (NAT) ya da aynı
   * kiosk tabletinden gelebilir; başarılı girişleri de saymak vardiya başında herkesi kilitliyordu (30 PIN / 15 dk).
   * Kaba kuvvet koruması yanlış tahmin sayısıdır, bu yüzden doğru giriş sayılmaz. Yük testi isteği de sayılır:
   * tek IP'den gelen 1000 sanal kullanıcı tam olarak NAT arkasındaki bir şirketi taklit eder (4 Aralık 2026).
   */
  const hatalar = new Map();
  const PIN_AG_SINIRI = 300;
  const GIRIS_HESAP_SINIRI = 10, GIRIS_AG_SINIRI = 100;   // 15 dakikada yanlış parola (karar 19 Aralık 2026; burada 24 Aralık)
  const hataDolu = (anahtar, sinir, pencere) => {
    const k = hatalar.get(anahtar);
    return !!k && simdi() - k.bas <= pencere && k.n >= sinir;
  };
  const hataSay = (anahtar, pencere) => {
    const an = simdi(), k = hatalar.get(anahtar);
    if (!k || an - k.bas > pencere) hatalar.set(anahtar, { bas: an, n: 1, pencere });
    else k.n++;
  };

  function basliklar(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    // Kamera: kurumda telefondan fotoğraf çekmek için yalnız kendi alan adına izin.
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Content-Security-Policy', CSP);
    if (config.guvenli) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  function json(res, durum, veri) {
    res.statusCode = durum;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(veri));
  }
  const cerezler = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2 && p[0]).map(([k, v]) => [k, decodeURIComponent(v)]));
  function cerezYaz(res, ad, deger, saniye) {
    const parca = [`${ad}=${encodeURIComponent(deger)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${saniye}`];
    if (config.guvenli) parca.push('Secure');
    const onceki = res.getHeader('Set-Cookie');
    res.setHeader('Set-Cookie', [...(Array.isArray(onceki) ? onceki : onceki ? [onceki] : []), parca.join('; ')]);
  }

  function govdeOku(req, sinir) {
    return new Promise((resolve, reject) => {
      if (Number(req.headers['content-length'] || 0) > sinir) { req.resume(); return reject(new KuralHatasi(__('İstek çok büyük.'), { durum: 413 })); }
      let boyut = 0;
      const parcalar = [];
      req.on('data', (p) => {
        boyut += p.length;
        if (boyut > sinir) { reject(new KuralHatasi(__('İstek çok büyük.'), { durum: 413 })); req.destroy(); } else parcalar.push(p);
      });
      req.on('end', () => resolve(Buffer.concat(parcalar)));
      req.on('error', reject);
    });
  }
  async function readJson(req) {
    const metin = (await govdeOku(req, GOVDE_SINIRI)).toString('utf8');
    try {
      const veri = metin ? JSON.parse(req.adlarTr?.(metin) ?? metin) : {};
      if (!veri || typeof veri !== 'object' || Array.isArray(veri)) throw new Error(__('nesne değil'));
      return veri;
    } catch {
      throw new KuralHatasi(__('İstek gövdesi geçerli JSON nesnesi olmalı.'));
    }
  }

  // --- Parola (kurum) ------------------------------------------------------------------
  const parolaOzeti = (parola) => {
    const tuzP = randomBytes(16);
    return `scrypt$${tuzP.toString('base64url')}$${scryptSync(parola, tuzP, 64).toString('base64url')}`; // olay-dongusu-izinli: yalnız parola konurken (seyrek); doğrulama await scrypt
  };
  // Doğrulama arka iş parçacığında (crypto.scrypt): yük testinde (kurum kipi, 1000 kişi, her teslim ve iadede PIN)
  // eşzamanlı scryptSync olay döngüsünü kilitleyip işlemcinin %92'sini alıyordu; p95 30 sn'ye çıktı (Aralık 2026).
  const scryptAsync = (parola, tuz) => new Promise((ok, hata) => scrypt(parola, tuz, 64, (err, k) => (err ? hata(err) : ok(k))));
  const parolaDogru = async (parola, kayit) => {
    const [, t, h] = String(kayit).split('$');
    if (!t || !h) return false;
    const beklenen = Buffer.from(h, 'base64url');
    const gelen = await scryptAsync(String(parola), Buffer.from(t, 'base64url'));
    return beklenen.length === gelen.length && timingSafeEqual(beklenen, gelen);
  };
  // Doğrulanmış PIN önbelleği (yalnız bellekte): aynı vardiyada aynı kişinin teslim ve iadesi scrypt'i tekrarlamaz.
  // Anahtar süreç başına rastgele bir sırla HMAC'lenir (PIN'in kendisi tutulmaz); kayıtlı özet değişirse (PIN yenilendi)
  // ya da 12 saat geçerse geçersizdir.
  const pinSirri = randomBytes(32);
  const pinIzi = (sicil, pin) => createHmac('sha256', pinSirri).update(`${sicil}:${pin}`).digest();
  const pinOnbellek = new Map(); // sicil → { iz, kayit, zaman }
  async function pinDogru(sicil, pin, kayit) {
    const o = pinOnbellek.get(sicil);
    const iz = pinIzi(sicil, pin);
    if (o && o.kayit === kayit && simdi() - o.zaman < 12 * 3_600_000 && timingSafeEqual(o.iz, iz)) return true;
    const dogru = await parolaDogru(pin, kayit);
    if (dogru) {
      pinOnbellek.delete(sicil);
      pinOnbellek.set(sicil, { iz, kayit, zaman: simdi() });
      if (pinOnbellek.size > 5000) pinOnbellek.delete(pinOnbellek.keys().next().value);
    }
    return dogru;
  }

  const ROL_ANASAYFA = { amir: '/vardiya', isg: '/onay', yonetici: '/pano' }; // web/app.js ile aynı
  const oidc = config.oidc?.acik
    ? oidcOlustur({ issuer: config.oidc.issuer, istemci: config.oidc.istemci, sir: config.oidc.sir, grupAlani: config.oidc.grupAlani, donusUrl: `${config.appUrl}api/giris/oidc/donus`, fetchFn, simdi })
    : null;

  /** Kurum oturumu açar (parola ya da OIDC sonrası): çerez + denetim kaydı. */
  function oturumAc(res, k, yontem) {
    const token = randomBytes(32).toString('base64url');
    // Tek işlem: üç ayrı yazma, vardiya başında art arda girişte üç ayrı diske eşitleme (fsync) demekti; süresi geçmiş
    // oturum silme oturum_bitis dizininden (Kalkan gece yük testi, 19-20 Aralık 2026; tests/buyuk-veri.test.js).
    kurumStore.islem(() => {
      kurumStore.run('DELETE FROM oturum WHERE bitis < ?', simdi());
      kurumStore.run('INSERT INTO oturum (ozet, kisi, bitis) VALUES (?, ?, ?)', ozet(token).toString('hex'), k.kod, simdi() + config.oturumSaat * 3_600_000);
      kurumStore.denetim(k.kod, 'giris', null, yontem === 'oidc' ? { yontem } : null, simdi());
    });
    cerezYaz(res, 'zimmet_oturum', token, config.oturumSaat * 3600);
  }

  const SAHTE_OZET = parolaOzeti(randomBytes(12).toString('hex')); // olmayan kullanıcıda da bir scrypt harcanır

  /** İsteğin bağlamı: hangi alan (store) ve kim (oturum). */
  function baglam(req, res) {
    const c = cerezler(req);
    if (config.demo) {
      const store = alanlar.ac(c.zimmet_alan, res); // yanıt bitene kadar alan kapanmaz
      if (!store) return { store: null, oturum: null };
      const rol = Object.hasOwn(ROLLER, String(c.zimmet_rol)) ? c.zimmet_rol : 'amir';
      const kisi = KISILER.find((k) => k.kod === DEMO_KISI[rol]);
      return { store, oturum: { rol, kisi: kisi.kod, ad: kisi.ad, demo: true } };
    }
    const token = c.zimmet_oturum;
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
      const o = kurumStore.get('SELECT o.bitis, k.kod, k.ad, k.rol, k.eposta FROM oturum o JOIN kisi k ON k.kod = o.kisi WHERE o.ozet = ? AND k.aktif = 1', ozet(token).toString('hex'));
      if (o && o.bitis > simdi() && o.rol !== 'calisan') return { store: kurumStore, oturum: { rol: o.rol, kisi: o.kod, ad: o.ad, eposta: o.eposta } };
    }
    return { store: kurumStore, oturum: null };
  }

  /**
   * Kioskta işlemi yapan kişi: sicil + PIN, her işlemde. Giriş yapmış amir/yönetici kendi adına sicilsiz de işlem yapabilir.
   * Demo da aynı yoldan geçer (PIN'i açık örnek kimlikler): istekteki kişi kodu kimlik sayılmaz, kimse başkası adına alamaz.
   */
  async function kioskKisi(store, oturum, g, kim, req) {
    if (!g.sicil && oturum && oturum.rol !== 'calisan') return oturum.kisi;
    if (!oturum && String(g.k || '') !== config.kioskKodu) throw new KuralHatasi(__('Kiosk bağlantısı geçersiz. Ekipmandaki QR kodu okutun.'), { durum: 403, kod: 'kiosk_kodu' });
    // IP başına yanlış PIN sınırı (doğru PIN sayılmaz) + sicil başına kilit; ikisi de yük testinde geçerli. IP sınırı 300
    // (karar 19 Aralık 2026, B): 30 iken bir kişi 30 yanlış PIN'le bütün kioskları (tek dış IP) 15 dakika durduruyordu; 6 haneli
    // PIN'i sicil başına 5 denemeyle bulmak pratikte imkânsız, IP sınırı yalnız toplu taramaya karşı.
    // Son karar (19 Aralık 2026, genel "kişi başı kilit" tam, Kalkan'daki gibi): ağ sınırı dolunca da DOĞRU PIN geçer; yalnız
    // yanlış PIN 429 (`ag_kilitli`) alır ve sicilin sayacına yazılır. Yoksa bir kişinin 300 yanlışı bütün kioskları 15 dakika
    // durdururdu; sayaca yazılmasa da ağ kilidi altında "429 = yanlış, 200 = doğru" farkı sınırsız tahmine dönerdi.
    const sicil = String(g.sicil || '').trim(), pin = String(g.pin || '');
    if (!/^\d{3,10}$/.test(sicil) || !/^\d{6}$/.test(pin)) throw new KuralHatasi(__('Sicil numarası ve 6 haneli PIN gerekli.'), { durum: 400, kod: 'pin' });
    const an = simdi();
    const kilitDenetle = () => {
      const d = store.get('SELECT sayi, son FROM pin_deneme WHERE sicil = ?', sicil);
      if (d && d.sayi >= AYARLAR.pinDeneme && an - d.son < AYARLAR.pinKilitDk * 60_000) throw new KuralHatasi(__('Bu sicil çok sayıda yanlış PIN nedeniyle {0} dakika kilitli. Amirine haber ver.', [Math.ceil((AYARLAR.pinKilitDk * 60_000 - (an - d.son)) / 60_000)]), { durum: 429, kod: 'kilit' });
      return d;
    };
    kilitDenetle();
    const k = store.get('SELECT kod, pin FROM kisi WHERE sicil = ? AND aktif = 1', sicil);
    // Demo: örnek kimliklerin PIN'i açıktır (katalog.demoPin); kurumda özet arka planda hesaplanır (scrypt).
    const dogru = config.demo ? !!k && pin === demoPin(sicil) : k?.pin ? await pinDogru(sicil, pin, k.pin) : (await parolaDogru(pin, SAHTE_OZET), false);
    // Kilit doğrulamadan sonra BİR DAHA sorulur ve sayaç güncel değerinden artar. PIN özeti arka planda hesaplanır (scrypt);
    // önceden aynı anda gönderilen 99 yanlış PIN sayacı boş görüp tek deneme sayılıyor, 100. istekteki doğru PIN kabul
    // ediliyordu (güvenlik turu, 17 Aralık 2026). Beşinci yanlıştan sonra doğru PIN de sonucunu söylemez.
    const d = kilitDenetle();
    if (!dogru) {
      const agKilitli = hataDolu(`pin:${kim}`, PIN_AG_SINIRI, 15 * 60_000);
      hataSay(`pin:${kim}`, 15 * 60_000);
      const sayi = d && an - d.son < AYARLAR.pinKilitDk * 60_000 ? d.sayi + 1 : 1;
      store.run('INSERT INTO pin_deneme (sicil, sayi, son) VALUES (?, ?, ?) ON CONFLICT(sicil) DO UPDATE SET sayi = excluded.sayi, son = excluded.son', sicil, sayi, an);
      if (sayi >= AYARLAR.pinDeneme && k) store.denetim(k.kod, 'pin_kilit', null, null, an);
      if (sayi >= AYARLAR.pinDeneme) throw new KuralHatasi(__('Sicil {0} dakika kilitlendi.', [AYARLAR.pinKilitDk]), { durum: 401, kod: 'pin' });
      if (agKilitli) throw new KuralHatasi(__('Bu cihazdan çok fazla yanlış PIN girildi. Doğru PIN\'le işlem yapabilirsin; yanlış denemeler 15 dakika sayılır.'), { durum: 429, kod: 'ag_kilitli' });
      throw new KuralHatasi(__('Sicil ya da PIN hatalı.'), { durum: 401, kod: 'pin' });
    }
    if (d) store.run('DELETE FROM pin_deneme WHERE sicil = ?', sicil);
    return k.kod;
  }

  /** Hasarlı ya da eksik iade ekipmanı kullanım dışına alır: iadenin hangi yoldan yapıldığı fark etmez, kanca gider. */
  const iadeKancasi = (r) => { if (r.kullanimDisi) kanca.gonder('ekipman_kullanim_disi', { ekipman: r.ekipman, neden: r.durum, zimmet: r.zimmet }); };

  async function api(req, res, path, sorgu) {
    const yontem = req.method;
    if (yontem !== 'GET' && yontem !== 'HEAD') {
      // Başka bir siteden gelen form ya da fetch reddedilir (çerezler SameSite=Lax; bu ikinci katman).
      const origin = req.headers.origin;
      if (origin && origin !== appOrigin) return json(res, 403, { hata: __('İstek kaynağı reddedildi.') });
      if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) return json(res, 403, { hata: __('İstek kaynağı reddedildi.') });
    }
    const kim = ziyaretci(req);
    const { store, oturum } = baglam(req, res);
    const q = Object.fromEntries(sorgu);
    // Ekran, açıldığı hesabın hâlâ oturumdaki kişi olup olmadığını bu başlıktan anlar (web/app.js hesapUyarisi).
    if (oturum) res.setHeader('X-Hesap', encodeURIComponent(oturum.kisi));

    // --- Alan ve oturum gerektirmeyenler ---------------------------------------
    if (path === '/api/oturum' && yontem === 'GET') {
      if (!config.demo && !cihazOku(cerezler(req).zimmet_cihaz)) cerezYaz(res, 'zimmet_cihaz', cihazYaz(), 90 * 86_400);
      return json(res, 200, { demo: config.demo, alan: !!store && config.demo, oidc: oidc ? { dugme: config.oidc.dugmeMetni } : null, oturum: oturum && { rol: oturum.rol, kisi: oturum.kisi, ad: oturum.ad, rolAd: ROLLER[oturum.rol].ad } });
    }
    if (path === '/api/demo' && yontem === 'POST') {
      if (!config.demo) return json(res, 404, { hata: __('Bulunamadı.') });
      // Yük testinde her alan ayrı sayılır (IP başına saatlik alan sınırı ölçümü bozmasın); toplam alan sınırı (DEMO_MAX) yine geçerli.
      const id = alanlar.olustur(testIstekleri.has(req) ? `yuk:${randomBytes(8).toString('hex')}` : kim);
      cerezYaz(res, 'zimmet_alan', id, config.demoSaat * 3600);
      return json(res, 201, { tamam: true, saat: config.demoSaat });
    }
    if (path === '/api/giris' && yontem === 'POST') {
      if (config.demo) return json(res, 404, { hata: __('Bulunamadı.') });
      // Hesap başına 10, ağ (IP) başına 100 yanlış / 15 dk; ağ sınırı dolunca DOĞRU parola yine girer (Kalkan'daki 19 Aralık 2026
      // kararı, ZIM-05). Depoda herkes aynı dış IP'den çıkar: ağ sınırı 10 iken bir kişi 10 denemeyle bütün amirleri 15 dakika
      // dışarıda bırakıyordu. Kaba kuvveti hesap sınırı durdurur. Ağ kilidindeki yanlışlar da hesap sayacına yazılır: yoksa
      // "429 = yanlış, 200 = doğru" farkı sınırsız tahmin olurdu. Parola özeti arka planda hesaplandığı için sınır doğrulamadan
      // SONRA bir daha sorulur (aynı anda gönderilen onlarca deneme; güvenlik turu, 17 Aralık 2026).
      const g = await readJson(req);
      const eposta = String(g.eposta || '').trim().toLowerCase().slice(0, 254);
      const hesap = `giris-hesap:${eposta}`;
      const PENCERE = 15 * 60_000;
      const hesapDolu = () => hataDolu(hesap, GIRIS_HESAP_SINIRI, PENCERE);
      const hesapKilitli = () => json(res, 429, { hata: __('Bu hesap için çok fazla yanlış parola denendi; hesap 15 dakika kilitli. Sen denemediysen yöneticiye haber ver.'), kod: 'hesap_kilitli' });
      if (hesapDolu()) return hesapKilitli();
      const k = kurumStore.get("SELECT * FROM kisi WHERE eposta = ? AND aktif = 1 AND rol != 'calisan'", eposta);
      // Kullanıcı yoksa da aynı süreyi harca (var olan e-postaları zamanlamayla ayırt etmek zorlaşsın).
      const dogru = k?.parola ? await parolaDogru(g.parola, k.parola) : (await parolaDogru(String(g.parola), SAHTE_OZET), false);
      if (hesapDolu()) return hesapKilitli();
      if (!dogru) {
        const agKilitli = hataDolu(`giris:${kim}`, GIRIS_AG_SINIRI, PENCERE);
        hataSay(`giris:${kim}`, PENCERE); hataSay(hesap, PENCERE);
        // Kilit bu denemeyle başladıysa bir kez denetime yazılır (yalnız var olan hesap: olmayan e-postalar kaydı doldurmasın).
        if (k && hatalar.get(hesap)?.n === GIRIS_HESAP_SINIRI) kurumStore.denetim('sistem', 'hesap_kilitlendi', k.kod, { deneme: GIRIS_HESAP_SINIRI }, simdi());
        if (agKilitli) return json(res, 429, { hata: __('Bu ağdan çok fazla yanlış deneme yapıldı. Doğru parolayla girebilirsin; yanlış denemeler 15 dakika sayılır.'), kod: 'ag_kilitli' });
        return json(res, 401, { hata: __('E-posta ya da parola hatalı.') });
      }
      oturumAc(res, k, 'parola');
      return json(res, 200, { tamam: true });
    }
    // Kurum hesabıyla giriş (OIDC). Kişi önceden eklenmiş olmalı (sicil); OIDC_ROLLER varsa rolü gruptan güncellenir.
    if (path === '/api/giris/oidc' && yontem === 'GET') {
      if (!oidc) return json(res, 404, { hata: __('Bulunamadı.') });
      if (!sinirla(`giris:${kim}`, 30, 15 * 60_000, req)) return json(res, 429, { hata: __('Çok fazla deneme. 15 dakika sonra tekrar deneyin.') });
      let hedef;
      try {
        hedef = await oidc.baslat();
        cerezYaz(res, STATE_CEREZI, adrestenState(hedef), 600); // dönüş yalnız bu tarayıcıdan kabul edilir
      } catch (err) {
        if (!(err instanceof OidcHatasi) && err?.name !== 'TimeoutError' && !(err instanceof TypeError)) throw err;
        log(`OIDC: kimlik sağlayıcıya ulaşılamadı: ${err.message}`);
        hedef = `${config.appUrl}#/giris?oidc=hata`;
      }
      res.writeHead(302, { location: hedef, 'cache-control': 'no-store' });
      return res.end();
    }
    if (path === '/api/giris/oidc/donus' && yontem === 'GET') {
      if (!oidc) return json(res, 404, { hata: __('Bulunamadı.') });
      const geri = (kod) => { res.writeHead(302, { location: `${config.appUrl}#/giris?oidc=${kod}`, 'cache-control': 'no-store' }); res.end(); };
      let kimlik;
      cerezYaz(res, STATE_CEREZI, '', 0); // tek kullanımlık
      try {
        kimlik = await oidc.tamamla(Object.fromEntries(new URL(req.url, 'http://x').searchParams), cerezler(req)[STATE_CEREZI]);
      } catch (err) {
        if (!(err instanceof OidcHatasi)) throw err;
        log(`OIDC girişi tamamlanamadı: ${err.message}`);
        return geri('hata');
      }
      let k = kurumStore.get('SELECT * FROM kisi WHERE eposta = ? AND aktif = 1', kimlik.eposta);
      const rol = rolBul(kimlik.gruplar, config.oidc.esleme);
      if (k && rol && k.rol !== rol) {
        kurumStore.run('UPDATE kisi SET rol = ? WHERE kod = ?', rol, k.kod);
        kurumStore.denetim('oidc', 'kisi_rolu', k.sicil, { rol, kaynak: __('kurum grubu') }, simdi());
        k = { ...k, rol };
      }
      if (!k || k.rol === 'calisan' || (config.oidc.esleme.length && !rol)) {
        log(`OIDC: ${kimlik.eposta} için Zimmet'te amir/yönetici kaydı ya da rol yok.`);
        return geri('yetki');
      }
      oturumAc(res, k, 'oidc');
      res.writeHead(302, { location: `${config.appUrl}#${ROL_ANASAYFA[k.rol] ?? '/'}`, 'cache-control': 'no-store' });
      return res.end();
    }
    if (path === '/api/cikis' && yontem === 'POST') {
      const token = cerezler(req).zimmet_oturum;
      if (!config.demo && token) kurumStore.run('DELETE FROM oturum WHERE ozet = ?', ozet(token).toString('hex'));
      cerezYaz(res, config.demo ? 'zimmet_rol' : 'zimmet_oturum', '', 0);
      return json(res, 200, { tamam: true });
    }
    if (!store) return json(res, 401, { hata: __('Deneme alanın yok ya da süresi doldu. Ana sayfadan yeni bir alan aç.'), kod: 'alan_yok' });
    const servis = servisAl(store);
    // Kim tam bilgi görür (ekipmanın kimde olduğu, adıyla): giriş yapmış amir/yönetici. Demoda "Çalışan" rolü kurumdaki
    // girişsiz kiosk gibi adları görmez (demo, kimlik ve yetkide kurumun aynısıdır; ön test 18 Aralık 2026).
    const tam = !!oturum && oturum.rol !== 'calisan';
    const kioskAcik = config.demo || !!oturum || String(q.k || '') === config.kioskKodu;

    if (path === '/api/rol' && yontem === 'POST') {
      if (!config.demo) return json(res, 404, { hata: __('Bulunamadı.') });
      const { rol } = await readJson(req);
      if (typeof rol !== 'string' || !Object.hasOwn(ROLLER, rol)) throw new KuralHatasi(__('Bilinmeyen rol.'));
      cerezYaz(res, 'zimmet_rol', rol, config.demoSaat * 3600);
      return json(res, 200, { rol, ad: ROLLER[rol].ad });
    }
    if (path === '/api/katalog' && yontem === 'GET') return json(res, 200, servis.katalog());
    // Yazma isteği sayfanın açıldığı hesabı taşır (1 Ocak 2027): öteki sekmede çıkılıp başka hesapla girilince bu sekme eski
    // amiri gösterirken işlemi yenisinin adına yazıyordu. Başlıksız istek (eski ekran, betik) eskisi gibi çalışır.
    // Kioskta sicil + PIN yazıldıysa kimliği PIN verir, oturum değil: o istek durmaz. Sicilsiz kiosk isteği (amir kendi adına) durur.
    const baskaHesap = !!oturum && !!req.headers['x-hesap'] && req.headers['x-hesap'] !== encodeURIComponent(oturum.kisi);
    const hesapDegisti = () => json(res, 409, { hata: __('Bu tarayıcıda başka bir hesaba geçildi; işlem yapılmadı. Sayfayı yenile.'), kod: 'hesap_degisti' });
    if (yontem === 'POST' && baskaHesap && !KIOSK_UCLARI.includes(path) && path !== '/api/fotograf') return hesapDegisti();

    // --- Kiosk: ekipman kartı, teslim, iade, benim ekranım ----------------------
    let m;
    if ((m = YOL.ekipman.exec(path)) && yontem === 'GET') {
      if (!kioskAcik) return json(res, 403, { hata: __('Kiosk bağlantısı geçersiz. Ekipmandaki QR kodu okutun.'), kod: 'kiosk_kodu' });
      return json(res, 200, servis.ekipman(m[1], tam));
    }
    if (path === '/api/kiosk' && yontem === 'GET') {
      if (!kioskAcik) return json(res, 403, { hata: __('Kiosk bağlantısı geçersiz.'), kod: 'kiosk_kodu' });
      return json(res, 200, servis.kiosk(tam));
    }
    if (yontem === 'POST' && KIOSK_UCLARI.includes(path)) {
      const g = await readJson(req);
      if (baskaHesap && !g.sicil) return hesapDegisti();
      if (!sinirla(`kiosk:${kim}`, 120, 60_000, req)) return json(res, 429, { hata: __('Çok hızlı işlem.') });
      const kisi = await kioskKisi(store, oturum, g, kim, req);
      if (path === '/api/teslim/on') return json(res, 200, servis.teslimOn(kisi, g.ekipman));
      if (path === '/api/teslim') {
        // Kapıya takılmak bir hata değil, iş sonucudur (engel kaydı yazılır): 200 + tamam:false.
        const r = servis.teslimAl(kisi, g);
        if (!r.tamam && r.kapi === 4 && r.hayirlar?.length) kanca.gonder('ekipman_kullanim_disi', { ekipman: String(g.ekipman), neden: 'kontrol_listesi', maddeler: r.hayirlar });
        return json(res, r.tamam ? 201 : 200, r);
      }
      if (path === '/api/liste') {
        // Vardiya değişince araç zimmetinde kontrol listesini yeniden doldurma (yalnız aracı üzerinde tutan kişi)
        const r = servis.listeYenile(kisi, g);
        if (r.kullanimDisi) kanca.gonder('ekipman_kullanim_disi', { ekipman: r.ekipman, neden: 'kontrol_listesi', maddeler: r.hayirlar, zimmet: r.zimmet });
        return json(res, 200, r);
      }
      if (path === '/api/iade') {
        const r = servis.iade(kisi, kisi === oturum?.kisi ? oturum.rol : 'calisan', g);
        iadeKancasi(r);
        return json(res, 200, r);
      }
      return json(res, 200, servis.benim(kisi));
    }
    if (path === '/api/fotograf' && yontem === 'POST') {
      if (config.demo) throw new KuralHatasi(__('Demoda gerçek fotoğraf yüklenmez; hazır sahne görsellerinden seçin.'));
      if (!oturum && String(sorgu.get('k') || '') !== config.kioskKodu) return json(res, 403, { hata: __('Yükleme bağlantısı geçersiz.') });
      const sinir = fotoSiniri(req, oturum, kim);
      if (sinir.dolu) return json(res, 429, { hata: __('Bu saat içinde çok sayıda fotoğraf yüklendi. Amir kendi hesabıyla girip iadeyi fotoğrafıyla yapabilir.'), kod: 'sinir' });
      sinir.say();
      let temiz;
      try { temiz = fotoTemizle(await govdeOku(req, FOTO_SINIRI)); } catch (err) { sinir.geriVer(); throw err; }
      const { tur, veri } = temiz;
      const id = store.sonrakiId('fotograf', 'F-', 5);
      writeFileSync(join(fotoDir, `${id}.${tur}`), veri, { mode: 0o600 });
      store.run("INSERT INTO fotograf (id, sahip_tur, sahip_id, sahne, dosya, tarih, yukleyen) VALUES (?, 'bekleyen', 'bekleyen', NULL, ?, ?, ?)", id, `${id}.${tur}`, simdi(), baskaHesap ? null : oturum?.kisi ?? null); // yükleyen belli değilse yazılmaz; kaydı açan istek ayrıca denetlenir
      return json(res, 201, { id });
    }

    // --- Oturum gerektirenler (rol denetimi serviste) -------------------------
    if (!oturum) return json(res, 401, { hata: __('Giriş yapmalısınız.'), kod: 'giris' });
    const foto = /^\/api\/fotograf\/(F-\d{5,9})$/.exec(path);
    if (foto && yontem === 'GET') {
      const f = store.get("SELECT dosya FROM fotograf WHERE id = ? AND dosya IS NOT NULL AND sahip_tur != 'bekleyen'", foto[1]);
      if (!f || !ROLLER[oturum.rol].yetki.includes('oku') || !existsSync(join(fotoDir, f.dosya))) return json(res, 404, { hata: __('Bulunamadı.') });
      res.statusCode = 200;
      res.setHeader('Content-Type', f.dosya.endsWith('.png') ? 'image/png' : 'image/jpeg');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return res.end(readFileSync(join(fotoDir, f.dosya)));
    }
    if ((m = YOL.qr.exec(path)) && yontem === 'GET') {
      if (!ROLLER[oturum.rol].yetki.includes('oku')) return json(res, 403, { hata: __('Bu işlem için yetkin yok.') });
      servis.ekipman(m[1], true); // yoksa 404
      // QR, ekipmanın kiosk sayfasını açar. Kurumda bağlantıya KIOSK_KODU girer (etiketi okutan sicil + PIN ile devam eder).
      const hedef = `${config.appUrl}#/e/${m[1]}${config.demo ? '' : `?k=${encodeURIComponent(config.kioskKodu)}`}`;
      const icerik = await QRCode.toString(hedef, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
      res.statusCode = 200;
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'private, max-age=3600');
      return res.end(icerik);
    }
    if (yontem === 'GET' || yontem === 'HEAD') {
      if (path === '/api/vardiya') return json(res, 200, servis.vardiya(oturum));
      if (path === '/api/envanter') return json(res, 200, servis.envanter(oturum));
      if (path === '/api/sayim') return json(res, 200, servis.sayimListesi(oturum));
      if (path === '/api/hasar') return json(res, 200, servis.hasarSicili(oturum));
      // Excel'de açılan dışa aktarma (formül önlemli CSV; sablonlar/kurum-paketi/node/csv.js)
      if (path === '/api/disa/envanter.csv' || path === '/api/disa/hasar.csv') {
        const envanterMi = path.endsWith('envanter.csv');
        const { basliklar, satirlar } = envanterMi ? servis.disaEnvanter(oturum) : servis.disaHasar(oturum);
        const gun = kurulumGunu(simdi());
        return csvGonder(res, `zimmet-${globalThis.I18N_DIL?.() === 'en' ? (envanterMi ? 'inventory' : 'damage-log') : envanterMi ? 'envanter' : 'hasar-sicili'}-${gun}.csv`, csv(basliklar, satirlar));
      }
      if (path === '/api/belgeler') return json(res, 200, servis.belgeler(oturum));
      if (path === '/api/kalici') return json(res, 200, servis.kalicilar(oturum));
      if (path === '/api/pano') return json(res, 200, servis.pano(oturum));
      if (path === '/api/denetim') return json(res, 200, servis.denetimKaydi(oturum, q));
      if ((m = YOL.gecmis.exec(path))) return json(res, 200, servis.ekipmanDetay(oturum, m[1]));
      if ((m = /^\/api\/tutanak\/(Z-\d{5,9})$/.exec(path))) return json(res, 200, servis.tutanak(oturum, m[1]));
      return json(res, 404, { hata: __('Bulunamadı.') });
    }
    if (yontem !== 'POST') return json(res, 405, { hata: __('Yöntem desteklenmiyor.') });
    const g = await readJson(req);
    if ((m = YOL.durum.exec(path))) return json(res, 200, servis.durumDegistir(oturum, m[1], g));
    if ((m = YOL.hasar.exec(path))) {
      const { disariAlindi, ...r } = servis.hasarEkle(oturum, m[1], g);
      if (disariAlindi) kanca.gonder('ekipman_kullanim_disi', { ekipman: m[1], neden: 'sonradan_hasar' });
      return json(res, 201, r);
    }
    if ((m = YOL.kontrol.exec(path))) return json(res, 200, servis.kontrolKaydet(oturum, m[1], g));
    if ((m = /^\/api\/zimmet\/(Z-\d{5,9})\/kayip$/.exec(path))) {
      const r = servis.kayipKarar(oturum, m[1], g);
      iadeKancasi(r); // "bulundu" da bir iadedir
      return json(res, 200, r);
    }
    if (path === '/api/belgeler') return json(res, 201, servis.belgeEkle(oturum, g));
    if (path === '/api/belgeler/iptal') return json(res, 200, servis.belgeIptal(oturum, g));
    if (path === '/api/egitim-sarti') return json(res, 201, servis.egitimSartiEkle(oturum, g));
    if ((m = /^\/api\/egitim-sarti\/(\d{1,9})\/verildi$/.exec(path))) return json(res, 200, servis.egitimVerildi(oturum, m[1], g));
    if (path === '/api/kalici') return json(res, 201, servis.kaliciVer(oturum, g));
    if (path === '/api/sayim') return json(res, 201, servis.sayimKaydet(oturum, g));
    if ((m = /^\/api\/pin-kilidi\/([A-Za-z0-9@._+-]{1,254})\/ac$/.exec(path))) return json(res, 200, servis.pinKilidiAc(oturum, decodeURIComponent(m[1])));
    return json(res, 404, { hata: __('Bulunamadı.') });
  }

  async function handle(req, res) {
    if (config.yukTestiAnahtari) { // yük testi tanısı: 3 sn'yi aşan istekleri yaz
      const t0 = performance.now();
      res.once('close', () => { const ms = performance.now() - t0; if (ms > 3000) log(`TANI_YAVAS ${req.method} ${req.url.split('?')[0]} ${Math.round(ms)}ms durum=${res.statusCode} bitti=${res.writableFinished}`); });
    }
    basliklar(res);
    let url;
    try {
      url = new URL(req.url, 'http://x');
      decodeURIComponent(url.pathname);
    } catch {
      return json(res, 400, { hata: __('Geçersiz adres.') });
    }
    const path = url.pathname;
    try {
      // İzleme (Uptime Kuma vb.): sürüm ve çalışma süresi; süre küçülürse sunucu yeniden başlamıştır. Sürüm GitHub'da zaten açık.
      if (path === '/healthz') return json(res, 200, { ok: true, surum: SURUM, calismaSn: Math.round((simdi() - BASLANGIC) / 1000) });
      if (yukTestiMi(req)) testIstekleri.add(req);
      // Bellekten sunulan arayüz dosyaları (index.html, app.js, geri-bildirim.js…) genel sınıra girmez: ucuzdur ve her
      // sayfa açılışında birkaç tane birden gelir; sınır API'yi korur. 15 Aralık 2026: geri-bildirim.js sayfa başına bir
      // istek ekledi; Nabız'da aynı sınır duman testinde 429 verdi, kurumda tek NAT IP'sini paylaşan ekip için de geçerli.
      const statikDosya = (req.method === 'GET' || req.method === 'HEAD') && dosyalar.has(path === '/' ? '/index.html' : path);
      if (!statikDosya && !sinirla(`genel:${ziyaretci(req)}`, config.dakikalikIstek, 60_000, req)) {
        res.setHeader('Retry-After', '60');
        return json(res, 429, { hata: __('Çok hızlı istek gönderiyorsun. Bir dakika sonra tekrar dene.') });
      }
      if (path === '/mcp' || path.startsWith('/mcp/')) {
        if (!mcp) return json(res, 404, { hata: __('MCP kapısı bu kurulumda kapalı.') });
        const eslesen = anahtarBul(sunulanAnahtar(req, path), mcpAnahtarlari);
        if (!eslesen) return json(res, 401, { hata: __('Geçerli bir MCP erişim anahtarı gerekli.') });
        if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { hata: __('Yöntem desteklenmiyor.') }); }
        const okuyucu = mcpOkuyucu(eslesen.kisi);
        if (!okuyucu) return json(res, 403, { hata: __('Bu MCP anahtarının bağlı olduğu kişi yok, pasif ya da çalışan rolünde.') });
        return await mcp.handle(req, res, await readJson(req), okuyucu);
      }
      if (path.startsWith('/api/')) return await api(req, res, path, url.searchParams);
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { hata: __('Yöntem desteklenmiyor.') });
      const dosya = dosyalar.get(path === '/' ? '/index.html' : path);
      if (!dosya) return json(res, 404, { hata: __('Bulunamadı.') });
      res.statusCode = 200;
      res.setHeader('Content-Type', dosya.tur);
      res.setHeader('Cache-Control', dosya.tur.startsWith('text/html') ? 'no-cache' : 'public, max-age=300');
      return statikGonder(req, res, path === '/' ? '/index.html' : path, dosya.icerik);
    } catch (err) {
      if (res.headersSent) return res.end();
      if (err instanceof KuralHatasi) return json(res, err.durum, { hata: err.message, kod: err.kod });
      log(`Beklenmeyen hata: ${err?.stack || err}`);
      return json(res, 500, { hata: __('İstek işlenemedi.') });
    }
  }

  /** Saatlik: sayaçlar, demo alanları, eski oturumlar. */
  function bakim() {
    const an = simdi();
    for (const [k, v] of sayaclar) if (an - v.bas > v.pencere) sayaclar.delete(k);
    for (const [k, v] of hatalar) if (an - v.bas > v.pencere) hatalar.delete(k);
    if (alanlar) { alanlar.temizle(); return; }
    kurumStore.run('DELETE FROM oturum WHERE bitis < ?', an);
    // Fotoğraf saklama (KVKK: gereğinden uzun tutma). Bağlanmamış yüklemeler 1 gün, hasar fotoğrafları FOTO_SAKLAMA_GUN sonra
    // silinir; satır kalır (dosya: NULL), geçmişte "fotoğraf vardı, süresi dolunca silindi" görünür.
    const sil = (satirlar, neden) => {
      for (const f of satirlar) {
        rmSync(join(fotoDir, f.dosya), { force: true });
        kurumStore.run('UPDATE fotograf SET dosya = NULL WHERE id = ?', f.id);
      }
      if (satirlar.length) kurumStore.denetim('sistem', 'foto_silindi', null, { adet: satirlar.length, neden }, an);
    };
    sil(kurumStore.all("SELECT id, dosya FROM fotograf WHERE sahip_tur = 'bekleyen' AND dosya IS NOT NULL AND tarih < ?", an - 86_400_000), __('bağlanmadı'));
    if (config.fotoSaklamaGun > 0) {
      // Hasar fotoğrafı onarım kararı için gerekir; ekipman yeniden "uygun" olduktan ve süre geçtikten sonra silinir.
      const sinir = an - config.fotoSaklamaGun * 86_400_000;
      for (const [tur, tablo] of [['zimmet', 'zimmet'], ['olay', 'olay']]) {   // olay: sonradan bulunan hasarın fotoğrafı
        sil(kurumStore.all(`SELECT f.id, f.dosya FROM fotograf f JOIN ${tablo} s ON s.id = f.sahip_id JOIN ekipman e ON e.kod = s.ekipman
          WHERE f.sahip_tur = '${tur}' AND f.dosya IS NOT NULL AND f.tarih < ? AND e.durum = 'uygun'`, sinir), __('saklama süresi'));
      }
    }
    kurumStore.run('DELETE FROM pin_deneme WHERE son < ?', an - 86_400_000);
  }
  const kapat = () => { alanlar?.kapat(); kurumStore?.close(); };

  // İstek dili: arayüz İngilizcede X-Dil: en gönderir; yazma isteği Türkçe çalışır (kayıt tek dilde, ekranda __d())
  // İngilizce demoda kişi adları da İngilizcedir (adlar-en.mjs); kurumda adlar gerçek kişidir, dokunulmaz.
  const adlar = config.demo ? adCevirici(evrenAdlari.kisiler) : null;
  return { handle: (req, res) => { adlariSar(req, res, adlar); return dilleCalistir(req, () => handle(req, res)); }, bakim, kapat, parolaOzeti, kurumStore, alanTani: () => alanlar?.tani() ?? null };
}

/** <meta name="geri-bildirim"> etiketine kurum ayarını ekler; adres yalnız [A-Za-z0-9.@_+-] (config.js süzer). */
export function geriBildirimMeta(html, gb = {}) {
  const ek = gb.kapali ? ' data-kapali' : gb.adres ? ` data-adres="${String(gb.adres).replace(/[^A-Za-z0-9.@_+-]/g, '')}"` : '';
  return ek ? html.replace(/(<meta name="geri-bildirim"[^>]*?)>/, `$1${ek}>`) : html;
}
