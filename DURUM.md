# Durum

Bu tablo projenin şu anki gerçek durumudur; ayrıntı `docs/` altındaki proje rehberindedir.
Her sürümde ya da doğrulamada güncellenir; `tools/durum-kontrol.mjs` CI'da tutarlılığını denetler (şablon: ysfdurak.com/sablonlar/durum).

| Alan | Değer |
|---|---|
| **Sürüm** | 0.1.2 |
| **Son doğrulama** | 2026-12-02 · pilot çıkışı denetimi: 6 deneme görevi telefonda ve masaüstünde yardımsız tamam; 6 bulgu düzeltildi (ekipman kartı güncelliği, türe uygun hasar görseli, kontrast, telefon menüsü, odaklanabilir tablo, rol kartı); axe 8 ekranda 0 ihlal; 19 test + tarayıcı duman testi |
| **Test** | `npm test` |
| **Demo** | https://zimmet.ysfdurak.com |
| **Yayın** | VPS, Docker Compose + Caddy (ters vekil); elle `docker compose up -d` |
| **Bilinen sınır** | İki yönetmelik kuralı ikincil kaynaktan; Resmî Gazete metni ve İSG uzmanıyla teyit edilmeli. |
| **Sonraki adım** | Pilot bitiş ölçütleri (docs/PROJE_REHBERI.md §9): 14 gün kararlılık, yönetmelik ve İSG uzmanı onayı, Android'de gerçek QR (kullanıcı). |

Commit bilgisi bilerek bu tabloda yok: belge kendi commit'ini yazamaz; doğrulanan commit, CI çalıştırmasının özetinde görünür.
