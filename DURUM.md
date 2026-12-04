# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.3.0 (canlıda 0.2.0; pilot bitince yayınlanır) |
| **Son doğrulama** | 2026-12-04 · kayıt numarası sayacı (50.000 kayıtta 11 ms → 0,06 ms, tests/sira.test.js); kullanıcı gibi deneyen ajan bulguları düzeltildi (Türkçe bağlantı iletisi, telefonda taşma), ajan 0 bulgu · önceki: kurum paketi: OIDC (amir/yönetici, önceden eklenen kişi), Excel'e aktarma, web kancası, yedek ve 0.2.0 → 0.3.0 geçiş testi; yük testi 500 kullanıcı p95 18 ms, 215/384 MB, hata 0 (deneme alanı hatası düzeltildi); 32 test + duman testi |
| **Test** | `npm test` |
| **Demo** | https://zimmet.ysfdurak.com |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | İki yönetmelik kuralı ikincil kaynaktan; Resmî Gazete metni ve İSG uzmanıyla teyit edilmeli. |
| **Sonraki adım** | 0.3.0'ı pilot bitince (16 Aralık) yayına al. Pilot ölçütleri (docs/PROJE_REHBERI.md §9): yönetmelik ve İSG uzmanı onayı, Android'de gerçek QR (kullanıcı). |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
