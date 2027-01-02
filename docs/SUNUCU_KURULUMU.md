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
- Giriş yoktur, rol üstten seçilir. Kioskta kurumdaki gibi sicil + PIN istenir; üç örnek çalışanın kimliği ekrandaki düğmeyle dolar (PIN'ler gizli değildir). Gerçek fotoğraf yüklenmez, hazır sahne görselleri seçilir.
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
docker exec zimmet node tools/kullanici.js pasif 20417                                # ayrılan kişi; geçmiş kalır, aynı adlı ikinci sicil varsa söyler
```

PIN 6 rakamdır, 123456 gibi kolay PIN kabul edilmez; parola en az 12 karakterdir. İkisi de ekrana yazılmaz, veritabanına yalnız scrypt özeti yazılır. 5 yanlış PIN o sicili 15 dakika kilitler; kilitli kişi amirin **Vardiya** ekranında "PIN kilidi" olarak görünür ve amir (kendi vardiyası) ya da yönetici "Kilidi aç" ile açar, açılış denetime yazılır. Amir bir kişinin kilidini günde en çok 2 kez açar; üçüncüsünü depo yöneticisi açar (kilitle–aç döngüsüyle PIN tahminine karşı). Aynı dış IP'den (kiosk tabletleri, NAT) 15 dakikada 300 yanlış PIN dolunca o IP'den gelen yanlış PIN hemen reddedilir (429); doğru PIN yine geçer ve sayılmaz, yanlışlar kişinin sicil sayacına yazılmaya devam eder (5 yanlışta sicil kilidi). Belgeler (forklift operatör belgesi vb.) yönetici ekranından girilir.

**QR etiketleri:** Envanter → "QR etiketlerini yazdır". Etiket `https://zimmet.firma.local/#/e/FL-01?k=<KIOSK_KODU>` adresini açar. `KIOSK_KODU` değişirse etiketler yeniden basılır. Ortak bir tablet kiosk olarak kullanılacaksa aynı bağlantının `#/kiosk?k=<KIOSK_KODU>` hâli açılır; oturum açık kalmaz, her işlemde sicil + PIN istenir.

**Fotoğraflar** `/data/foto/` altındadır. Konum ve cihaz bilgisi (EXIF, PNG metin parçaları) diske yazılmadan önce silinir. Bağlanmamış yüklemeler 1 gün, ekipman yeniden "uygun" olmuşsa hasar fotoğrafları `FOTO_SAKLAMA_GUN` (varsayılan 365) gün sonra silinir.

**Yedek:** `zimmet.db` ve `foto/` klasörü. ysfdurak.com ortak yedek betiğinde birim adı `zimmet_zimmet-data`.

**KVKK:** Zimmet kaydı kimin hangi ekipmanı ne zaman aldığını tutar; bu çalışan verisidir. Aydınlatma metni, saklama süresi ve erişim (kim kimin geçmişini görür) kurumun KVKK sorumlusuyla belirlenmelidir. Uygulama kişiye göre hasar sıralaması yapmaz; girişsiz kioskta ekipmanın kimde olduğu adıyla gösterilmez.

## Kuruma hazır paket (Aralık 2026)

Ortak parçalar `ysfdurak.com/sablonlar/kurum-paketi`'den kopyalandı; nasıl çalıştıkları ve neden böyle yapıldıkları oradaki
README'de (öğretici). Burada yalnız Zimmet'a özgü olanlar.

### Kurum hesabıyla giriş (OIDC)

Zimmet'te kişi kaydı sicil ister ve kimlik sağlayıcı sicili güvenilir biçimde göndermez: OIDC **hesap açmaz**. Amir ve
yönetici önce `tools/kullanici.js` ile eklenir (e-postası kurum hesabıyla aynı olmalı); sonra kurum hesabıyla girer.
`OIDC_ROLLER` varsa rolü (amir/yönetici) gruptan güncellenir. Kiosk çalışanı sicil + PIN ile devam eder.

```bash
# .env (Entra ID örneği; dönüş adresi kimlik sağlayıcıya yazılır: <APP_URL>api/giris/oidc/donus)
OIDC_ISSUER=https://login.microsoftonline.com/<kiraci-kimligi>/v2.0
OIDC_ISTEMCI=<uygulama (istemci) kimliği>
OIDC_SIRRI=<istemci sırrı>
OIDC_ROLLER=Depo-Yoneticileri=yonetici,Depo-Amirleri=amir    # en yetkili önce; Entra grup nesne kimliğini gönderir
```

Ayar hatası (http issuer, kısa sır, olmayan rol) sunucuyu başlatmaz ve nedenini yazar. Girişler denetim kaydına `yontem: oidc` ile düşer.

### Excel'e aktarma

Envanter (**Envanter → Excel'e aktar**, `/api/disa/envanter.csv`: durum, kimde, periyodik kontrol, son 60 gün hasar) ve hasar sicili (`/api/disa/hasar.csv`). Kiosk (çalışan) 403 alır. Dosya Türkçe Excel'de çift tıkla doğru açılır (UTF-8 BOM, noktalı virgül, ondalık virgül); `=`, `+`, `-`, `@` ile başlayan metin formül olarak çalışmaz.

### Web kancası

`.env`: `KANCA_URL=https://…` ve `KANCA_SIRRI=$(openssl rand -hex 32)`. Olaylar: `ekipman_kullanim_disi` (`ekipman, neden: kontrol_listesi | hasarli | eksik, maddeler | zimmet`): kontrol listesinde "hayır" ya da hasarlı/eksik iade (kayıp şüphesinden bulunup öyle alınan dahil). Kayıp kararı, uygunsuz periyodik kontrol ve amirin elle kullanım dışına alması olay göndermez. Bakım iş emri ya da Teams bildirimi buna bağlanır. Biçim, imza doğrulama örneği ve teslim kuralları: kurum paketi README → "Web kancası".

### Yedek ve geri yükleme

```bash
docker exec zimmet node tools/yedek.mjs al /data/yedek          # çalışırken alınır; en yeni 14 yedek kalır
docker exec zimmet node tools/yedek.mjs dogrula /data/yedek/<dosya>
cd deploy && docker compose -f docker-compose.ortak.yml stop zimmet
docker compose -f docker-compose.ortak.yml run --rm zimmet node tools/yedek.mjs geri-yukle /data/yedek/<dosya>
docker compose -f docker-compose.ortak.yml start zimmet
```

Geri yükleme mevcut veriyi silmez, `/data/zimmet.db.eski-<zaman>` olarak saklar. Her gece için sunucunun cron'una:
`15 3 * * * docker exec zimmet node tools/yedek.mjs al /data/yedek`. Yedek klasörünü sunucu dışına da kopyalayın.

### Sürüm yükseltme

`tests/surum-gecisi.test.js` canlıdaki sürümün kendi koduyla ürettiği veritabanını (`tests/veri/surum-0.2.0.db`) her commit'te
açar; göçlerin satır kaybettirmediğini ve yedek → geri yükleme döngüsünü denetler. Yükseltmeden önce yine de yedek alın.

### İzleme

`/healthz` → `{"ok":true,"surum":"0.3.0","calismaSn":…}`. Uptime Kuma'da "HTTP(s) - Anahtar kelime" izleyicisi, anahtar `"ok":true`.

### Kapasite (yük testi, Aralık 2026)

| Sanal kullanıcı | İstek | p50 | p95 | p99 | Hata | En çok bellek / konteyner sınırı |
|---|---|---|---|---|---|---|
| 500 | 78.290 | 1 ms | 18 ms | 32 ms | 0 | 215 / 384 MB |
| 500 × 2 tur, 2× hız (stres) | 156.580 | 11 ms | 137 ms | 257 ms | 0 | 222 / 384 MB |

Gerçek tarayıcı katmanı (15 kullanıcı, rol senaryosu: `tests/yuk/senaryo.py`) ve onun kaydının 60 saniyeye yayılarak 500 kullanıcıyla
oynatılması. Kurum modunda tek veritabanı olduğu için bellek bundan düşüktür (deneme alanı açılmaz).

Kalkan'la aynı hata (deneme alanı kullanılırken kapatılıyordu) burada da vardı; aynı sayaçla düzeltildi. İlk düzeltme denemesi (5 sn gecikmeli kapatma) stres testinde belleği 579 MB'a çıkardı: bu yüzden sayaç.

**Yük testi** (canlıda değil, yerelde aynı bellek sınırıyla; ayrıntı ve tuzaklar: [kurum paketi README](https://github.com/ysfdurak/ysfdurak.com/tree/main/sablonlar/kurum-paketi#6-y%C3%BCk-testi-iki-katman)):

```bash
export ANAHTAR=$(openssl rand -hex 32)
DEMO_MODE=true YUK_TESTI_ANAHTARI=$ANAHTAR DEMO_MAX=1000 PORT=8096 APP_URL=http://127.0.0.1:8096/ node --max-old-space-size=192 server/index.js &
python ../ysfdurak.com/sablonlar/kurum-paketi/yuk/tarayici.py --adres http://127.0.0.1:8096/ --senaryo tests/yuk/senaryo.py \
  --kullanici 15 --sure 120 --anahtar $ANAHTAR --har 'tmp/yuk-{rol}.har'
node ../ysfdurak.com/sablonlar/kurum-paketi/yuk/oynat.mjs --har tmp/yuk-calisan.har:8,tmp/yuk-amir.har:2,tmp/yuk-yonetici.har:1 --adres http://127.0.0.1:8096/ \
  --kullanici 500 --yayilma 60 --anahtar $ANAHTAR --pid $(pgrep -f "server/index.js" | head -1)
```

## Yapay zekâ bağlantısı (MCP) ve dışarıya giden veri

MCP için ayrı bir "MCP'siz sürüm" yoktur: tek paket, bağlantı bir ayarla açılır. Kurum kurulumunda varsayılan **kapalıdır**;
açma kararı kurumun BT'sinindir (yapay zekâ kullanım politikasına bakın).

| Durum | Nasıl | Dışarıya ne gider |
|---|---|---|
| Kapalı (varsayılan) | Ayar yazılmaz | Hiçbir şey. `/mcp` 404 döner; yapay zekâ aracı sunucuya bağlanamaz. |
| Açık | `MCP_ENABLED=true` ve `MCP_ANAHTARLARI` (en az 32 karakter) | Yalnız kurumun bağladığı yapay zekâ istemcisi (ör. Claude) bir araç çağırdığında, o aracın döndürdüğü kayıtlar o istemciye gider. Sunucu kendiliğinden hiçbir yere veri göndermez. Araç listesi: README → MCP. |

Kapalı kipin testi CI'da koşar (`/mcp` → 404). Portföy demosu (ysfdurak.com) bağlantıyı açık çalıştırır.
