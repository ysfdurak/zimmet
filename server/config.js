// Ayarlar: hepsi ortam değişkeninden okunur (.env.example). Hatalar toplu döner; sunucu eksik ayarla başlamaz.
import { saatDilimiKur } from '../src/cekirdek/saat-dilimi.js';
import { dirname, join, resolve } from 'node:path';
import { kancaAyari } from './kanca.js';
import { fileURLToPath } from 'node:url';
import { oidcAyari } from './oidc.js';

const kok = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sayi = (v, varsayilan, alt, ust) => Math.min(ust, Math.max(alt, Number.isFinite(Number(v)) && v !== '' && v != null ? Math.round(Number(v)) : varsayilan));

/** "a,b,c" → anahtar listesi; her biri en az 32 karakter, yalnız güvenli karakterler. */
function anahtarlar(deger, ad, errors) {
  const liste = String(deger || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (liste.some((a) => a.length < 32 || !/^[A-Za-z0-9_-]+$/.test(a))) {
    errors.push(`${ad}: her anahtar en az 32 karakter olmalı ve yalnızca harf, rakam, tire, alt çizgi içermeli (üretmek için: openssl rand -hex 32).`);
  }
  return liste;
}

export function loadConfig(env = process.env) {
  const errors = [];
  if (!saatDilimiKur(env.ZIMMET_SAAT_DILIMI)) errors.push(`ZIMMET_SAAT_DILIMI tanınmadı: ${env.ZIMMET_SAAT_DILIMI}. Kıta/Şehir biçiminde yazın, ör. Europe/London.`);
  let appUrl = String(env.APP_URL || 'http://localhost:8080/').trim();
  if (!appUrl.endsWith('/')) appUrl += '/';
  try {
    new URL(appUrl);
  } catch {
    errors.push('APP_URL geçerli bir adres olmalı (ör. https://zimmet.ysfdurak.com/).');
  }
  // Kip açıkça yazılır (26 Aralık 2026): eskiden ayar yoksa demo açılırdı; elle kurulumda unutulan ayar uygulamayı girişsiz
  // açardı. Artık ayarsız başlamaz. Aşağıdaki denetimler eskisi gibi hesaplanır ki tek hata yerine hepsi birden görünsün.
  if (env.DEMO_MODE !== 'true' && env.DEMO_MODE !== 'false') {
    errors.push('DEMO_MODE yazılmamış. Örnek veriyle denemek için: npm run demo (ya da DEMO_MODE=true). Kurum kurulumu için: DEMO_MODE=false. Ayar unutulunca uygulama girişsiz açılmasın diye varsayılan yok.');
  }
  const demo = env.DEMO_MODE !== 'false';
  const kioskKodu = String(env.KIOSK_KODU || '').trim();
  // Kurum kurulumunda kiosk (giriş yapmadan teslim/iade) QR'daki bu kodla açılır; ayrıca her işlemde sicil + PIN istenir.
  // Kod yoksa internetteki herkes PIN denemeye başlayabilirdi.
  if (!demo && !/^[A-Za-z0-9]{12,64}$/.test(kioskKodu)) errors.push('DEMO_MODE=false için KIOSK_KODU gerekli: 12-64 harf/rakam (QR bağlantısına girer; üretmek için: openssl rand -hex 16).');
  const yukTestiAnahtari = String(env.YUK_TESTI_ANAHTARI || '').trim() || null;
  if (yukTestiAnahtari && !/^[A-Za-z0-9_-]{32,128}$/.test(yukTestiAnahtari)) errors.push('YUK_TESTI_ANAHTARI: en az 32 harf/rakam/tire olmalı (üretmek için: openssl rand -hex 32).');
  const mcpEnabled = env.MCP_ENABLED === 'true';
  // MCP anahtarı bir kişiye bağlanır: "K-AKOC=<anahtar>". Araçlar o kişinin rolü ve kapsamıyla okur (amir kendi
  // vardiyasını, yönetici hepsini). 19 Aralık 2026 MCP turu: bağsız anahtar her zaman yönetici kapsamında okuyordu.
  // Bağsız anahtar yalnız demoda kabul edilir (vitrin verisi, yönetici gözü).
  const mcpAnahtarlari = String(env.MCP_ANAHTARLARI || '').split(',').map((x) => x.trim()).filter(Boolean).map((g) => {
    const i = g.indexOf('=');
    return i < 0 ? { kisi: null, anahtar: g } : { kisi: g.slice(0, i).trim(), anahtar: g.slice(i + 1).trim() };
  });
  anahtarlar(mcpAnahtarlari.map((a) => a.anahtar).join(','), 'MCP_ANAHTARLARI', errors);
  if (!demo && mcpAnahtarlari.some((a) => !a.kisi)) {
    errors.push('MCP_ANAHTARLARI: kurum kurulumunda her anahtar bir kişiye bağlı olmalı, ör. MCP_ANAHTARLARI=K-AKOC=<anahtar>. Araçlar o kişinin rolüyle okur (amir kendi vardiyasını görür).');
  }
  if (mcpEnabled && !mcpAnahtarlari.length) errors.push('MCP_ENABLED=true için MCP_ANAHTARLARI gerekli (anahtarsız MCP kapısı açılmaz).');

  // Kurum girişi (OpenID Connect). Boşsa yalnız e-posta + parola. Zimmet'te kişi kaydı sicil ister: OIDC yalnız kimliği
  // doğrular, kişi tools/kullanici.js ile önceden eklenir; OIDC_ROLLER varsa rolü (amir/yonetici) gruptan güncellenir.
  const oidc = oidcAyari(env);
  errors.push(...oidc.hatalar);
  if (oidc.acik && demo) errors.push('OIDC_ISSUER yalnız kurum kurulumunda kullanılır (DEMO_MODE=false).');
  for (const [, rol] of oidc.esleme ?? []) if (!['amir', 'isg', 'yonetici'].includes(rol)) errors.push(`OIDC_ROLLER: "${rol}" giriş yapabilen bir rol değil (amir, isg, yonetici).`);

  // Vardiya başlangıçları, 1. vardiyadan başlayarak: VARDIYA_SAATLERI=07:00,15:00,23:00 (12 saatlik düzende iki saat)
  const vardiyaBaslari = String(env.VARDIYA_SAATLERI || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(\d{1,2}):(\d{2})$/.exec(x); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] + +m[2] / 60 : NaN; });
  if (vardiyaBaslari.some(Number.isNaN) || vardiyaBaslari.length === 1 || vardiyaBaslari.length > 3 || new Set(vardiyaBaslari).size !== vardiyaBaslari.length) errors.push('VARDIYA_SAATLERI 2 ya da 3 farklı saat olmalı, ör. 07:00,15:00,23:00 (boşsa 08:00,16:00,00:00).');
  else if (vardiyaBaslari.length && demo) errors.push('VARDIYA_SAATLERI yalnız kurum kurulumunda kullanılır (DEMO_MODE=false).');

  const dataDir = resolve(env.DATA_DIR || join(kok, 'tmp', 'data'));
  // Web kancası: olaylar kurumun kendi sistemine (Teams/Power Automate, ERP ara katmanı) imzalı JSON olarak gider. Boşsa kapalı.
  const kanca = kancaAyari(env);
  errors.push(...kanca.hatalar);
  return {
    errors,
    appUrl,
    guvenli: appUrl.startsWith('https://'),
    port: sayi(env.PORT, 8080, 1, 65535),
    host: env.HOST || '0.0.0.0',
    dataDir,
    webDir: join(kok, 'web'),
    // Kurum kurulumunda "Geri bildirim ver" (ağ isteği yok): kurumun adresine yönlendirir ya da kapatır (.env.example).
    geriBildirim: { adres: String(env.ZIMMET_GERI_BILDIRIM_ADRES || '').trim().replace(/[^A-Za-z0-9.@_+-]/g, ''), kapali: env.ZIMMET_GERI_BILDIRIM === 'kapali' },
    demo,
    vardiyaBaslari,
    // Demo: her ziyaretçiye ayrı, sentetik verili alan. Son kullanımdan bu kadar saat sonra silinir.
    demoSaat: sayi(env.DEMO_TTL_HOURS, 24, 1, 168),
    demoMax: sayi(env.DEMO_MAX, 200, 1, 5000),
    demoIpSaat: sayi(env.DEMO_PER_IP_HOUR, 5, 1, 100),
    kioskKodu,
    oturumSaat: sayi(env.OTURUM_SAAT, 12, 1, 72),
    dakikalikIstek: sayi(env.DAKIKALIK_ISTEK, 300, 10, 5000), // kurumda herkes aynı NAT IP'sinden gelebilir
    // Saatlik fotoğraf sınırı (ZIM-06): cihaz (ya da girişli kişi) başına ve aynı dış IP'den gelen girişsiz yüklemelerin toplamı.
    saatlikFoto: sayi(env.SAATLIK_FOTO, 60, 1, 5000),
    saatlikFotoAg: sayi(env.SAATLIK_FOTO_AG, 600, 1, 20000),
    // Fotoğraf saklama (kurum): bu kadar günden eski hasar fotoğrafları (ekipman yeniden uygunsa) silinir. 0 = silme.
    fotoSaklamaGun: sayi(env.FOTO_SAKLAMA_GUN, 365, 0, 3650),
    // Periyodik sağlık raporunun önerilen yenileme süresi (ay). Mevzuat maddesi doğrulanamadı: kurum (işyeri hekimi) belirler.
    saglikRaporuAy: sayi(env.SAGLIK_RAPORU_AY, 12, 1, 120),
    // Sağlık raporu geçiş süresi (gün; 18 Aralık 2026 kararı): kural kurumda ilk devreye girdiği günden bu kadar gün eksik ya da
    // süresi dolmuş rapor teslimi durdurmaz, uyarı verir. 0 = hemen zorunlu. Demoda geçiş yok (her zaman 0).
    saglikGecisGun: demo ? 0 : sayi(env.SAGLIK_GECIS_GUN, 30, 0, 365),
    mcpEnabled,
    // Geçici yük testi anahtarı: X-Yuk-Testi başlığıyla gelen istekler hız ve alan sınırlarına girmez. Test bitince silinmeli.
    yukTestiAnahtari,
    kanca: { url: kanca.url, sir: kanca.sir },
    oidc,
    mcpAnahtarlari,
  };
}
