# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.3.3. 0.3.3: meslek hastalığı sonrası işe dönüş eğitim şartı (yönetmelik m. 19, ikincil kaynaklara göre), şart tablosu göçü. 0.3.2: güvenlik (PIN ve giriş sınırı eşzamanlı denemeleri de sayar, kurum girişi yalnız başlatıldığı tarayıcıda tamamlanır), kayıt doğruluğu düzeltmeleri. 0.3.1: kurum kurulumunda "Geri bildirim ver" (adres ve kapatma ortamdan), arayüz dosyaları genel istek sınırına girmez |
| **Son doğrulama** | 2026-12-18 · kör test ön testi: açık kalan kör test düzeltmesi (#33, kişide tek araç, demoda sicil + PIN) ana dala alındı; pano kullanım oranı kurumun ekipman sayısıyla; demoda çalışan kioskta ad görmez; "__proto__" girdileri ve 30 Şubat reddedilir; npm test, duman testi, ekran testleri (48 denetim, 0 bulgu), hoyrat (tohum 18) · önceki: 2026-12-17 · 0.3.3: npm test (tests/meslek-hastaligi.test.js: 0.2.0 dosyasının göçü, satırlar ve id'ler aynen), i18n denetimi, arayüz Playwright ile TR/EN · önceki: 2026-12-17 · 0.3.2: npm test; 0.3.1 koduyla üretilen kurum verisi yeni sürümle açıldı (satır kaybı yok, bütünlük tamam) · önceki: 2026-12-17 · çok gözlü tarama düzeltmeleri (periyodik kontrol, teslim notu, kayıp, takvim günü, tek durum adı): npm test, duman testi ve ekran testleri (tests/ekran) temiz · önceki: 2026-12-15 · demo alanını yeniden açma maliyeti: şeması güncel dosyada şema atlanır (PRAGMA user_version), açık tutulan alan 100 → 200; yerel ölçümde açılış 0,28 → 0,15 ms (tests/gecici-alan.test.js) · önceki: kurum kurulumunda "Geri bildirim ver" (ağ isteği yok; ZIMMET_GERI_BILDIRIM_ADRES / =kapali): npm test (tests/geri-bildirim.test.js dahil), kurum kipinde yerel sunucu ve gerçek Chromium (TR/EN, kurum adresi, kapalı; dış istek ve sayfa hatası yok) · önceki: 2026-12-04 · kayıt numarası sayacı (50.000 kayıtta 11 ms → 0,06 ms, tests/sira.test.js); kullanıcı gibi deneyen ajan bulguları düzeltildi (Türkçe bağlantı iletisi, telefonda taşma), ajan 0 bulgu |
| **Test** | `npm test` |
| **Demo** | https://zimmet.ysfdurak.com |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | Eğitim yönetmeliği hükümleri ÇSGB Uygulama Rehberi'yle doğrulandı, madde numaraları (m. 18, m. 19) ikincil kaynaktan; iş ekipmanları yönetmeliği kuralı ikincil kaynaktan. İkisi de Resmî Gazete metni ve İSG uzmanıyla teyit edilmeli. |
| **Sonraki adım** | 0.3.0'ı pilot bitince (16 Aralık) yayına al. Pilot ölçütleri (docs/PROJE_REHBERI.md §9): yönetmelik ve İSG uzmanı onayı, Android'de gerçek QR (kullanıcı). |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
