# Zimmet: kurumda kurulum (Docker)

Zimmet kurumun kendi sunucusunda Docker ile çalışır; veri kurum ağında, `/data` biriminde kalır. Demirbaş ve el terminali zimmeti: teslim, iade, kayıp ve sayım; kiosk ile hızlı teslim.

> **Kısaca:** [Sürümler](https://github.com/ysfdurak/zimmet/releases) sayfasından `zimmet-<sürüm>-kurulum-kiti.zip`
> indirin → `.env.ornek`'i `.env` olarak kopyalayıp doldurun → `docker compose up -d` → önüne HTTPS veren ters vekil koyun.

## 1. Gerekenler

| Gereken | Not |
|---|---|
| Linux sunucu (ya da Windows Server + Docker) | 1 çekirdek, 512 MB bellek yeter |
| Docker Engine 24+ ve Compose | `docker compose version` |
| HTTPS veren ters vekil | Caddy, nginx ya da IIS (ARR). Uygulama yalnız `127.0.0.1:8080` dinler. |
| İnternet | **Gerekmez.** İnternetsiz sunucuda imaj arşivi kullanılır (aşağıda). |

## 2. Paketi indirip doğrulayın

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
unzip zimmet-<sürüm>-kurulum-kiti.zip && cd zimmet-<sürüm>-kurulum-kiti
```

**İnternetsiz sunucu:** imajı arşivden yükleyin; compose aynı adı bulur ve dışarıdan çekmez.

```bash
gunzip -c zimmet-<sürüm>-docker-imaji.tar.gz | docker load
```

## 3. Ayarlar ve çalıştırma

```bash
cp .env.ornek .env
nano .env        # aşağıdaki tablodaki zorunlu alanlar
docker compose up -d
docker compose ps            # "healthy" görünmeli
curl -s http://127.0.0.1:8080/healthz
```

| Ayar | Ne yazılır |
|---|---|
| `APP_URL` | HTTPS adres (ör. `https://zimmet.kurum.local/`) |
| `ZIMMET_SAAT_DILIMI` | Kurumun saat dilimi, ör. `Europe/London` (boşsa Türkiye). Gün, vardiya, gecikme ve raporlar buna göredir; yaz saati kendiliğinden işler / Time zone of the organisation (default Turkey) |
| `KIOSK_KODU` | 12-64 harf/rakam; kiosk QR bağlantısına girer: `openssl rand -hex 16` |
| `OIDC_*` | İsteğe bağlı: kurum hesabıyla giriş |
| `VARDIYA_SAATLERI` | İsteğe bağlı: vardiyaların başlangıcı, 1. vardiyadan başlayarak (`07:00,15:00,23:00`; iki vardiyada `08:00,20:00`). Boşsa 08-16-24. Vardiya sonu, "önceki vardiyadan kalan" ve vardiya başı kontrol listesi buna göre işler |
| `DAKIKALIK_ISTEK` | Aynı dış IP'den dakikada en çok istek (varsayılan 2000: vardiya başında bütün kiosklar tek IP'den görünür) |
| `SAATLIK_FOTO`, `SAATLIK_FOTO_AG` | Saatte en çok hasar fotoğrafı: cihaz ya da girişli kişi başına (60) ve kioskların toplamı (600). Girişli amir toplam sınıra takılmaz |
| `SAGLIK_RAPORU_AY` | İsteğe bağlı (varsayılan 12): periyodik sağlık raporu girilirken önerilen yenileme süresi, ay. Süreyi kurum (işyeri hekimi) belirler |
| `SAGLIK_GECIS_GUN` | İsteğe bağlı (varsayılan 30, 0-365): sağlık raporu geçiş süresi, gün. Kural kurumda ilk devreye girdiği günden (yükseltme ya da yeni kurulum günü) bu kadar gün, raporu eksik ya da süresi dolmuş operatöre forklift ve reach truck **verilir, uyarı çıkar**; süre bitince verilmez. `0` = hemen zorunlu |

**0.4.0'a geçerken (önemli):** forklift ve reach truck artık iki belge ister: operatör belgesi **ve periyodik sağlık raporu**.
Bütün forkliftler bir anda durmasın diye **geçiş süresi** vardır (`SAGLIK_GECIS_GUN`, varsayılan 30 gün): yeni sürümün ilk
açıldığı gün başlangıç olarak kaydedilir; bu sürede raporu eksik ya da süresi dolmuş operatöre araç verilir, teslim sonucunda
uyarı çıkar, amirin Vardiya ekranında "Sağlık raporu eksik (geçiş: X gün kaldı)" işareti görünür (MCP'de de). Kalan gün
**Belgeler** ve **Vardiya** ekranlarında yazar. Süre bitince raporu olmayan operatöre forklift ve reach truck verilmez (2. kapı).
Bu sürede yönetici hesabıyla **Belgeler** sayfasından her operatörün rapor bitiş tarihini girin. Raporlar hazırsa
`SAGLIK_GECIS_GUN=0` ile kural hemen zorunlu olur; süreyi uzatmak için değeri artırıp `docker compose up -d` yapın (başlangıç
günü değişmez, bitiş yeniden hesaplanır). Ayrıca:
vardiya amirinin hesabında vardiya tanımlı olmalı (`tools/kullanici.js amir <sicil> "<ad>" <e-posta> <vardiya>`); vardiyası
tanımsız amir Vardiya ve Belgeler ekranında kişi satırı görmez (yalnız kendi vardiyasının çalışanlarını görür). Veritabanı
göçü kendiliğinden yapılır (yeni sütunlar; eski kayıtlar aynen kalır).

**0.8.0'a geçerken (önemli):** kullanım dışına düşen forklift, reach truck ve akülü transpaleti artık yalnız **İSG uzmanı** rolü geri açar;
amir ve yönetici açamaz. Güncellemeden önce en az bir kişi ekleyin, yoksa kullanım dışı araç açılamaz:
`docker exec -it zimmet node tools/kullanici.js isg 10011 "Elif Şahin" elif@kurum.com` (parola sorulur). Kurum hesabıyla girişte
`OIDC_ROLLER` içine `<grup>=isg` eklenir. Terminal, telsiz ve kemerde kural değişmedi. Veritabanı göçü yoktur.

**0.6.0'a geçerken:** `.env` dosyanızda `DAKIKALIK_ISTEK=300` yazıyorsa `2000` yapın; vardiyanız 08-16-24 değilse `VARDIYA_SAATLERI` satırını ekleyin. Basılı QR etiketleri aynen çalışır.

**0.5.2'ye geçerken:** kiosk ağ sınırı (aynı dış IP'den 15 dakikada 300 yanlış PIN) dolunca doğru PIN artık geçer; yalnız yanlış PIN reddedilir ve kişinin sicil sayacına yazılır. Ayar ya da göç yoktur.

**0.5.0'a geçerken:** kişi adına (Vardiya ekranından) hasarlı ya da eksik iade alan ve kayıp kararı veren amirden en az bir fotoğraf istenir (kayıpta arandığı yerin fotoğrafı); kişi bunu kendi "Üzerimdekiler" ekranında görür. Kilitlenen PIN'i amir Vardiya ekranından açar (`tools/kullanici.js pin` yolu da durur). Amir Kalıcı zimmet listesini salt okunur görür. Veritabanı göçü yoktur.

**Kullanıcılar:** `docker exec -it zimmet node tools/kullanici.js yonetici 10001 "Ayşe Koç" ayse@kurum.com` (sicil, ad, e-posta; parola sorulur). Vardiya amiri: `… amir 10101 "Ali Demir" ali@kurum.com 1` (sondaki sayı vardiya). Çalışan: `… calisan 20417 "Ali Yılmaz" 1` (PIN sorulur). Kiosk: `<APP_URL>#/kiosk?kod=<KIOSK_KODU>`.

## 4. HTTPS (ters vekil)

```caddy
# Caddyfile örneği
zimmet.kurum.local {
    reverse_proxy 127.0.0.1:8080
}
```

nginx'te `proxy_pass http://127.0.0.1:8080;` ile `proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto https;
proxy_set_header X-Forwarded-For $remote_addr;`
satırları yeter. `APP_URL` bu adresle aynı olmalı (çerezler buna göre `Secure` olur).

## 5. BT için: veri nerede, dışarıya ne gider?

| Soru | Cevap |
|---|---|
| Veri nerede? | `/data` Docker biriminde (zimmet.db). |
| Yedek | `docker compose exec zimmet node tools/yedek.mjs al /data/yedek` (çalışırken alınır, kendini denetler, son 14 yedek kalır), sonra sunucu dışına: `docker compose cp zimmet:/data/yedek ./yedek`. Fotoğraflar ayrı dosyadır, onları da alın: `docker compose cp zimmet:/data/foto ./foto`. Çalışan veritabanının dosyasını doğrudan kopyalamayın (`tar`, `cp`): kopya bozuk çıkabilir. |
| Geri yükleme | `docker compose stop zimmet` → `docker compose run --rm zimmet node tools/yedek.mjs geri-yukle /data/yedek/<dosya>` → `docker compose start zimmet`. Eski veri silinmez, `.eski-<zaman>` adıyla saklanır. |
| Dışarıya ne gider? | Hiçbir şey. İsteğe bağlı web kancası tanımlanırsa yalnız oraya. |
| Kap güvenliği | Kök dosya sistemi salt okunur, Linux yetkileri kapalı, yetki yükseltme yok, bellek ve süreç sınırlı (`compose.yml`). |
| Güncelleme | `.env`'de `SURUM`'u yeni sürüme yazın → `docker compose pull && docker compose up -d` (internetsiz: yeni imaj arşivini `docker load`). Veri birimi korunur. |
| Claude bağlantısı (MCP) | Varsayılan **kapalı** (`MCP_ENABLED=false`). Açılırsa erişim anahtarla; ayrıntı depodaki `docs/MCP.md`. |
| Teslimi parmak izi ya da yüzle doğrulayabilir miyiz? | Zimmet bilinçli olarak biyometri kullanmaz: QR ile ekipman, sicil ve kişisel kod (PIN) ile kişi. KVKK Kurulu'nun 29.04.2026 tarihli, 2026/921 sayılı ilke kararı (Resmî Gazete 02.06.2026) yalnız mesai takibi için biyometrik veri işlemeyi açık rızayla bile orantısız bulur; kart ve QR gibi daha az müdahaleci yolları yeterli sayar. Karar mesai takibi içindir, ekipman teslimine doğrudan uygulanıp uygulanmadığını kurumun hukuk birimi değerlendirmelidir **[doğrulanacak]**. |

Ayrıntılı sunucu notları ve kurum hesabıyla giriş (OIDC): depodaki [docs/SUNUCU_KURULUMU.md](https://github.com/ysfdurak/zimmet/blob/main/docs/SUNUCU_KURULUMU.md).

## 6. Kullanıyorsanız haber verin (isteğe bağlı)

Uygulama kendiliğinden bildirim göndermez. Kurumunuzda kullanıyorsanız [bir e-posta](mailto:iletisim@ysfdurak.com?subject=Zimmet%20kurumda%20kullan%C4%B1l%C4%B1yor)
bizi sevindirir ve güvenlik güncellemelerinden haberdar olmanızı sağlar.

## 7. Lisans

PolyForm Shield 1.0.0: kişisel, okul ve kurum içi kullanım ücretsizdir ve izin gerektirmez; satış ve rakip ürün yazılı
izne bağlıdır (`LICENSE.md`).

---

## English summary

Zimmet runs on your own server with Docker; data stays in the `/data` volume on your network. Download the install kit
from [Releases](https://github.com/ysfdurak/zimmet/releases), copy `.env.ornek` to `.env` and fill in the required
settings, then `docker compose up -d` and put an HTTPS reverse proxy in front (the app listens on `127.0.0.1:8080`).
No biometrics: hand-over uses QR, employee ID and PIN; Türkiye's data protection board found biometric attendance tracking disproportionate even with consent (principle decision 2026/921), so ask your legal team before adding fingerprint or face checks. No internet needed: load the image archive with `docker load`. Each release is smoke-tested in CI in a container with
no network, a read-only root and no Linux capabilities. MCP (Claude connection) is off by default. Nothing is sent out
unless you configure it. Licence: PolyForm Shield 1.0.0 (free for personal, school and internal use).
