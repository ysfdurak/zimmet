# Sunucu kurulumu

Zimmet kalıcı veri (kim neyi aldı, belgeler, hasar fotoğrafları), giriş ve saatlik işler (demo temizliği, fotoğraf saklama, PIN kilidi temizliği) gerektirdiği için **VPS'te** çalışır; statik bir sayfa olarak yayınlanamaz.

## zimmet.ysfdurak.com (portföy demosu)

Ortak altyapı (VPS, Docker, Caddy, `web` ağı) hazırsa kurulum tek komuttur. Ortak altyapının kendisi: [ysfdurak.com → sunucu/README.md](https://github.com/ysfdurak/ysfdurak.com/blob/main/sunucu/README.md).

1. **Cloudflare:** DNS'te `zimmet` için A kaydı aç (sunucu IP'si, proxy açık: turuncu bulut).
2. **Sunucuda:**
   ```bash
   ssh yusuf@SUNUCU_IP
   cd ~/ysfdurak.com && git pull
   bash ~/ysfdurak.com/sunucu/kurulum-zimmet.sh
   ```
   Betik kodu çeker, `.env`'i demo moduyla ve bir MCP anahtarıyla üretir (yalnız sen okuyabilirsin), konteyneri kurar ve Caddy'yi yeniden başlatır.
3. **Kontrol:** `https://zimmet.ysfdurak.com` açılmalı, "Deneme alanını aç" bir alan açmalı. `curl -sI https://zimmet.ysfdurak.com | grep -i content-security` CSP başlığını göstermeli.

### Demo modunda ne olur?

- Her ziyaretçiye ayrı bir SQLite dosyası (`/data/demo/<kimlik>.db`) açılır, 60 günlük sentetik veriyle dolar (yaklaşık 1.500 zimmet, 50 ms altında). Son kullanımdan 24 saat sonra silinir.
- Aynı anda en çok 200 alan, bir IP'den saatte en çok 5 alan açılır. IP hiçbir yere yazılmaz; yalnız bellekte tuzlu özeti tutulur.
- Giriş ve PIN yoktur: rol üstten, kioskta kişi listeden seçilir. Gerçek fotoğraf yüklenmez, hazır sahne görselleri seçilir.
- MCP her gün yeniden üretilen ortak vitrin alanını (`/data/vitrin.db`) okur.

## Güncelleme

Aynı betiği tekrar çalıştır. Kodu çeker ve yeniden derler, `.env`'e ve veriye dokunmaz.

## Sık kullanılanlar

| İş | Komut |
| --- | --- |
| Kayıtlar | `sudo docker logs --tail 50 zimmet` |
| Açık demo alanı sayısı | `sudo docker exec zimmet sh -c 'ls /data/demo/*.db 2>/dev/null \| wc -l'` |
| MCP anahtarı | `grep MCP_ANAHTARLARI ~/zimmet/.env` |
| Bellek | `sudo docker stats --no-stream zimmet` |

## Kurum içi kurulum (gerçek veri)

Docker olan herhangi bir sunucuda:

```bash
git clone https://github.com/ysfdurak/zimmet.git && cd zimmet
cp .env.example .env
#   DEMO_MODE=false
#   APP_URL=https://zimmet.firma.local/
#   KIOSK_KODU=$(openssl rand -hex 16)    ← QR etiketlerine girer
docker network create web 2>/dev/null || true
cd deploy && docker compose -f docker-compose.ortak.yml up -d --build
```

Önüne HTTPS veren bir ters vekil (Caddy, Nginx) koyun; çerezler `APP_URL` https ise `Secure` olur. Telefon kamerası ve PIN girişi için HTTPS şarttır.

**Ekipman** (türler ve kuralları `src/cekirdek/katalog.js`'te; kod biçimi `FL-07`):

```bash
docker exec zimmet node tools/ekipman.js turler
docker exec zimmet node tools/ekipman.js ekle FL-01 forklift "Forklift 1" "Şarj alanı" 2026-06-15   # son periyodik kontrol
docker exec zimmet node tools/ekipman.js ekle T-01 terminal "El terminali 1" "Ekipman dolabı"
docker exec zimmet node tools/ekipman.js liste
```

**Kişiler:**

```bash
docker exec -it zimmet node tools/kullanici.js calisan 20417 "Ali Yılmaz" 1          # sicil, ad, vardiya; PIN sorulur
docker exec -it zimmet node tools/kullanici.js amir 10101 "Ayşe Koç" ayse@firma.com 1 # parola sorulur
docker exec -it zimmet node tools/kullanici.js yonetici 10001 "Nihat Bozkurt" nihat@firma.com
docker exec -it zimmet node tools/kullanici.js pin 20417                              # PIN değiştir, kilidi aç
docker exec zimmet node tools/kullanici.js pasif 20417                                # ayrılan kişi; geçmiş kalır
```

PIN 6 rakamdır, 123456 gibi kolay PIN kabul edilmez; parola en az 12 karakterdir. İkisi de ekrana yazılmaz, veritabanına yalnız scrypt özeti yazılır. 5 yanlış PIN o sicili 15 dakika kilitler. Belgeler (forklift operatör belgesi vb.) yönetici ekranından girilir.

**QR etiketleri:** Envanter → "QR etiketlerini yazdır". Etiket `https://zimmet.firma.local/#/e/FL-01?k=<KIOSK_KODU>` adresini açar. `KIOSK_KODU` değişirse etiketler yeniden basılır. Ortak bir tablet kiosk olarak kullanılacaksa aynı bağlantının `#/kiosk?k=<KIOSK_KODU>` hâli açılır; oturum açık kalmaz, her işlemde sicil + PIN istenir.

**Fotoğraflar** `/data/foto/` altındadır. Konum ve cihaz bilgisi (EXIF, PNG metin parçaları) diske yazılmadan önce silinir. Bağlanmamış yüklemeler 1 gün, ekipman yeniden "uygun" olmuşsa hasar fotoğrafları `FOTO_SAKLAMA_GUN` (varsayılan 365) gün sonra silinir.

**Yedek:** `zimmet.db` ve `foto/` klasörü. ysfdurak.com ortak yedek betiğinde birim adı `zimmet_zimmet-data`.

**KVKK:** Zimmet kaydı kimin hangi ekipmanı ne zaman aldığını tutar; bu çalışan verisidir. Aydınlatma metni, saklama süresi ve erişim (kim kimin geçmişini görür) kurumun KVKK sorumlusuyla belirlenmelidir. Uygulama kişiye göre hasar sıralaması yapmaz; girişsiz kioskta ekipmanın kimde olduğu adıyla gösterilmez.
