# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.2.0 |
| **Son doğrulama** | 2026-12-02 · kıyas: dolap sayımı (Snipe-IT audit karşılığı), kontrol listesi maddeleri ÇSGB rehberi ve EN 365 ile, kemer muayene şartı; axe 0 ihlal; 21 test + duman testi (docs/KIYAS.md) |
| **Test** | `npm test` |
| **Demo** | https://zimmet.ysfdurak.com |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | İki yönetmelik kuralı ikincil kaynaktan; Resmî Gazete metni ve İSG uzmanıyla teyit edilmeli. |
| **Sonraki adım** | Pilot bitiş ölçütleri (docs/PROJE_REHBERI.md §9): 14 gün kararlılık, yönetmelik ve İSG uzmanı onayı, Android'de gerçek QR (kullanıcı). |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
