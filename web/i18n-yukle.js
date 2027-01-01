// Açılışın bekleme zincirini kısaltır (engelleyen, <head>'de öteki betiklerden önce; ~2 KB).
//
// Neden (1 Ocak 2027, gece istemci ölçümü): telefonda yavaş ağda LCP 5,1 sn (bütçe 4 sn). <head>'deki beş betik engelleyen
// betikti ve sırayla iniyordu: <meta http-equiv="Content-Security-Policy"> Chrome'un önden tarayıcısını (preload scanner) kapatır,
// her betik bir öncekinin çalışması bitince istenir; her biri bir gidiş-dönüş (yavaş 4G'de ~580 ms). Türkçede hiç kullanılmayan
// İngilizce katalog (i18n-en.js, sıkıştırılmış 21 KB) da bunlardandı. Yerel ölçüm (Lighthouse, gerçek kısıtlama):
// bugünkü 5207 ms → yalnız katalog çıkınca 4460 → öteki betikler `defer` olunca 2175 ms.
// Aynı yol Emanet'te (web/i18n-yukle.js, 14 ve 21 Aralık 2026) ve Nabız'da.
//
// 1) İngilizce katalog yalnız İngilizce açılışta iner, `defer` ile: öteki defer betiklerden (i18n.js, app.js) önce ve sırayla
//    çalışır, çünkü bu betiğin yazdığı etiket onlardan önce gelir. i18n.js kataloğu her çeviride okur (kat()).
//    Dil kuralı i18n.js ile aynı: ?lang → localStorage "dil" → Türkçe. Dil düğmesi sayfayı yeniden yükler (dilDegistir).
// 2) Defer betikler ilk boyamadan sonra çalışır; İngilizce açılışta index.html'deki hazır Türkçe metinler bir an görünmesin
//    diye burada küçük sözlükle çevrilir (her karenin başında ve ayrıştırma bitince). i18n.js bunları zaten çevrilmiş sayar (katalogdaki metinle aynı).
//    Sözlük katalogla aynı olmalı ve index.html'deki her hazır metni kapsamalı (tests/acilis.test.js).
(function () {
  'use strict';
  /* ACILIS_EN başı */
  var ACILIS_EN = {
    "İçeriğe geç": "Skip to content",
    "Ana menü": "Main menu",
    "Dil ve geri bildirim": "Language and feedback",
    "Deneme alanı: sentetik veri, 24 saatte silinir.": "Sandbox: synthetic data, deleted after 24 hours.",
    "Deneme alanı: Yıldız Ev & Yaşam deposunun son 60 günlük sentetik verisi. Yaptığın değişiklikler yalnız sana ait ve 24 saat sonra silinir.": "Trial space: 60 days of synthetic data from the Yıldız Ev & Yaşam warehouse. Your changes belong to you only and are deleted after 24 hours.",
    "Yükleniyor…": "Loading…",
    "Zimmet kişiyi izlemek için değil, ekipmanın kimde ve sağlam olduğunu bilmek için tutulur. Hasar sicili ekipmana bağlıdır.": "Zimmet is kept to know who has the equipment and whether it is intact, not to monitor people. The damage record is tied to the equipment.",
    "Belge süreleri, kontrol listesi maddeleri ve periyotlar örnektir; kurumda kendi İSG uzmanınızla doğrulayın.": "Certificate periods, checklist items and intervals are examples; verify them with your own OHS specialist.",
    "Proje sayfası": "Project page",
    "Kaynak kod": "Source code",
    "Gizlilik": "Privacy"
  };
  /* ACILIS_EN sonu */
  var dil = null;
  var q = /[?&]lang=(en|tr)(?:&|$)/.exec(location.search);
  if (q) dil = q[1];
  else try { dil = localStorage.getItem('dil'); } catch (e) { /* depolama kapalı: Türkçe */ }
  if (dil !== 'en') return;
  document.write('<script src="i18n-en.js" defer><\/script>');
  // Gövde henüz yok. Hazır metinler her karenin başında (requestAnimationFrame, boyamadan önce) ve ayrıştırma bitince çevrilir:
  // Chrome gövdeyi ayrıştırma bitmeden de boyayabilir; yalnız readystatechange'i beklemek İngilizce açılışların bir kısmında
  // ilk kareyi Türkçe gösteriyordu (Playwright, ResizeObserver ile ilk kare: 8'de 2; Arıza Defteri'nde bulundu, 1 Ocak 2027).
  // Çeviri tekrar edilebilir: çevrilmiş metin sözlükte anahtar değildir.
  var c = function (v) { return Object.prototype.hasOwnProperty.call(ACILIS_EN, v) && ACILIS_EN[v] ? ACILIS_EN[v] : v; };
  function cevir() {
    document.documentElement.lang = 'en';
    document.querySelectorAll('[data-i18n],[data-i18n-attr]').forEach(function (e) {
      if (e.hasAttribute('data-i18n')) { var t = e.textContent.trim(), y = c(t); if (y !== t) e.textContent = y; }
      (e.getAttribute('data-i18n-attr') || '').split(/\s+/).forEach(function (n) {
        var v = n && e.getAttribute(n); if (v && c(v) !== v) e.setAttribute(n, c(v));
      });
    });
  }
  requestAnimationFrame(function kare() { cevir(); if (document.readyState === 'loading') requestAnimationFrame(kare); });
  document.addEventListener('readystatechange', function son() {
    document.removeEventListener('readystatechange', son);
    cevir();
  });
})();
