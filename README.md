# Zimmet

**Paylaşımlı depo ekipmanı: kimde, sağlam mı, alabilir mi?** El terminali, telsiz, forklift ve reach truck anahtarı, akülü transpalet, yüksekte çalışma kemeri vardiyada elden ele geçer. Defterle tutulduğunda telsiz kaybolur, çatlak ekranlı terminal bir sonrakine geçer, belgesi dolmuş operatör forklifte biner. Zimmet'te çalışan ekipmandaki QR'ı okutur, sicil ve PIN'iyle alır, vardiya sonunda durumunu söyleyerek iade eder.

Demo, kurgusal Yıldız Ev & Yaşam deposunun son 60 gününün **sentetik** verisiyle açılır. Ticari olmayan bir portföy projesidir. Arayüz Türkçe ve İngilizce.

> Zimmet kişiyi izlemek için değil, ekipmanın kimde ve sağlam olduğunu bilmek için tutulur. Hasar sicili ekipmana bağlıdır; kişiye göre sıralama yoktur.

![Vardiya amirinin ekranı](docs/ekranlar/vardiya-masaustu.png)

## Ne yapar

- **Teslimden önce dört kapı:** 1) ekipman uygun mu (kullanım dışı, kayıp ya da periyodik kontrolü geçmiş değil, başkasında değil), 2) kişinin belgesi geçerli mi (forklift operatör belgesi, akülü transpalet eğitimi, yüksekte çalışma eğitimi), 3) üzerinde aynı türden açık zimmet ya da kullandığı başka bir araç var mı (forklift, reach truck ve akülü transpaletten bir kişide tek tane), 4) vardiya başı kontrol listesinde her madde "evet" mi. Takılan deneme "engel" olarak amire düşer.
- **"Hayır" ekipmanı durdurur:** Kontrol listesinde "fren tutmuyor" diyen çalışan teslim almaz; ekipman kullanım dışına geçer, kimse alamaz, amirin listesine düşer.
- **Durumuyla iade:** Sağlam, hasarlı ya da eksik parça. Hasarlı ve eksik iade ekipmanı kullanım dışına alır; onarımdan sonra gerekçeyle geri açılır: araçları (forklift, reach truck, akülü transpalet) yalnız İSG uzmanı, öteki ekipmanı amir açar (0.8.0).
- **Kuruma hazır (0.3.0):** Amir ve yönetici için kurum hesabıyla giriş (OIDC), envanter ve hasar sicilini Excel'e aktarma, ekipman kullanım dışına düşünce kurumun sistemine web kancası, yedek aracı. 500 kullanıcılık yük testiyle ölçüldü (docs/SUNUCU_KURULUMU.md → Kuruma hazır paket).
- **Dolap sayımı (0.2.0):** Kör sayım (20 Aralık 2026): liste gösterilmez, amir her ekipmanı okutur ya da kodunu yazar; kimsede görünmeyip yerinde olmayan "aranacak", birinde görünüp dolapta duran "iade alınmamış" çıkar. Kayıp işaretli ekipman da listededir; dolapta bulunursa amire düşer.
- **Kayıp şüphesi:** İade edilmeden 12 saat geçen vardiyalık zimmet. Amir "bulundu, iade al" (durumunu söyleyerek) ya da "kayıp" der; kayıp, iade sayılmaz.
- **Periyodik kontrol:** Uygunsuz çıkan ekipmanı yalnız yeni bir uygun kontrol açar, onarım notu yetmez. Geçerli olan en yeni tarihli kontroldür; eski bir kâğıdı sonradan girmek onu ezmez.
- **Vardiya ekranı:** Sahada ne var, önceki vardiyadan ne kaldı, kim neden alamadı, ne kullanım dışı, kimin belgesi doluyor, hangi kontrol geçti, kimin PIN'i kilitli (amir açar).
- **Adına iade izli (0.5.0):** Amir başkası adına hasarlı/eksik iade alırken ya da kayıp kararı verirken not ve fotoğraf zorunlu; kişi kendi ekranında "Senin adına alınan iadeler"i görür.
- **Hasar sicili ve ekipman geçmişi:** Son 60 günde hangi ekipman kaç teslimde kaç kez hasarlı döndü; her ekipmanın hareketleri ve olayları.
- **Kalıcı zimmet:** Tablet gibi kişiye verilen cihazlar yazdırılabilir tutanakla. Amir listeyi salt okunur görür.
- **QR etiketleri:** Her ekipman için yazdırılabilir etiket; okutunca o ekipmanın sayfası açılır.
- **Pano:** Türe göre kullanım oranı, kapılara göre engeller, haftalık eğilim.
- **MCP:** Claude vardiya durumunu, envanteri, hasar sicilini ve belgeleri okuyabilir; "Volkan FL-03'ü alabilir mi?" sorusunu kapılara bakarak yanıtlar (salt okuma).


## Dil / Language
Dil: üstteki düğme (telefonda "⋯" menüsü) ya da adreste `?lang=en`. The app is available in English: use the button
in the header or add `?lang=en` to the address.

Anahtar tabanlı çeviri (Aralık 2026; ortak kaynak ysfdurak.com/araclar/i18n): her arayüz metni kodda
`__('Türkçe metin', [değer])` çağrısıdır, İngilizcesi `web/i18n-en.js` kataloğundadır. Sunucu aynı kataloğu kullanır
(`server/i18n.js`, istek dili `AsyncLocalStorage`): arayüz İngilizce kipte `X-Dil: en` gönderir; kapı gerekçeleri ve okuma
yanıtları İngilizce üretilir. Yazma istekleri (teslim, iade, hasar) Türkçe çalışır, kayıt tek dilde kalır; ekranda `__d()`
katalog deseninden çevirir. Ekipman, belge ve kapı adları `__n()` ile işaretli veri değeridir. Kişi adları, ekipman
kodları ve kullanıcının yazdığı notlar (`translate="no"`) çevrilmez. `python3 tools/i18n/i18n_kontrol.py` (CI) katalogda
olmayan iletiyi ve `__()` dışında kalan metni durdurur; tarayıcı duman testi üç rolün sayfalarında ve kiosk engel akışında
ekranda Türkçe kalmadığını denetler. API alan adları, CSV başlıkları ve MCP araç çıktıları Türkçe kalır.
## Yapı

```
src/cekirdek/  katalog (ekipman türleri ve kuralları, kişiler, belgeler, ayarlar) · kurallar (dört kapı, iade, belge/kontrol durumu, kayıp)
               · üretici (hikâyeli sentetik veri)
server/        servis (rol denetimi + iş akışı) ─┬─ web kapısı  /api  ─▶ arayüz (web/): kiosk, vardiya, envanter, pano
                                                 └─ MCP kapısı  /mcp  ─▶ Claude ve diğer MCP istemcileri (salt okuma)
               store (SQLite, alan başına bir dosya) · alanlar (demo alanları, vitrin) · foto (EXIF temizliği)
tools/         kullanici.js (çalışan sicil + PIN, amir/yönetici parola) · ekipman.js (ekipman listesi)
```

## Kendi bilgisayarında dene

Node.js 22.13 ya da üstü gerekir.

```bash
npm install
npm run demo           # örnek veriyle açar: http://localhost:8080 → "Deneme alanını aç"
npm run start:dev      # geliştirirken: aynısı, gevşek istek sınırlarıyla (macOS/Linux)
npm test               # kurallar, sentetik veri, API, MCP
```

`npm start` tek başına açılmaz: uygulama hangi kipte çalışacağının (`DEMO_MODE=true` demo, `DEMO_MODE=false` kurum) açıkça yazılmasını ister. Varsayılan yok; unutulan bir ayar uygulamayı girişsiz açmasın diye.

Kurum kurulumu (gerçek veri, sicil + PIN, fotoğraf): [docs/SUNUCU_KURULUMU.md](docs/SUNUCU_KURULUMU.md). MCP: [docs/MCP.md](docs/MCP.md).

## Belgeler

- [Proje rehberi](docs/PROJE.md): kararlar, mimari, kod turu, testler, mülakat soruları (yaşayan rehber)
- [Sunucu kurulumu](docs/SUNUCU_KURULUMU.md): zimmet.ysfdurak.com ve kurum içi kurulum

## Doğrulanacaklar

Hangi ekipmanın hangi belgeyi istediği, belge geçerlilik süreleri, kontrol listesi maddeleri ve periyodik kontrol aralıkları iş yerinin kendi prosedürüdür; buradaki değerler örnektir ve `src/cekirdek/katalog.js` içinde tek yerde durur. Kalıcı zimmet tutanağının metni kurumun İK ve hukuk birimiyle gözden geçirilmelidir. Çalışan verisi işlendiği için kurum kurulumunda KVKK aydınlatma metni gerekir. Teslim biyometrisiz (QR, sicil ve PIN) tasarlandı; KVKK Kurulu'nun 2026/921 sayılı ilke kararının (mesai takibinde biyometri orantısız) ekipman teslimine etkisi kurumun hukuk birimiyle teyit edilmeli **[doğrulanacak]**.

## Lisans

Bu proje [PolyForm Shield 1.0.0](LICENSE.md) lisansıyla yayınlanır. Kaynak kodu açıktır, ancak resmi anlamda bir "açık kaynak" lisansı değildir. Katalog verisi, sentetik veri senaryosu ve sahne görselleri de aynı lisansa tabidir.

- **Serbest:** Kişiler, okullar ve şirketler kendi işlerinde ücretsiz kullanabilir, değiştirebilir ve kendi bilgisayarlarına ya da sunucularına kurabilir. İzin almak gerekmez.
- **Yazılı izin gerekir:** Yazılımı satmak, adını değiştirip ürün gibi sunmak ya da bununla (ücretsiz olsa bile) rakip bir ürün veya hizmet sunmak.
- **Garanti yok:** Yazılım olduğu gibi sunulur. Bağlayıcı olan İngilizce lisans metnidir.
- Üçüncü taraf bileşenler kendi lisanslarına tabidir.

Kurumunuzda kullanıyorsanız haber verirseniz sevinirim: kurulumda yardımcı olabilir, kurumunuza özel ihtiyaçları birlikte değerlendirebiliriz. Kurum içi kurulum için [docs/SUNUCU_KURULUMU.md](docs/SUNUCU_KURULUMU.md) yeterlidir (`DEMO_MODE=false`). İletişim: iletisim@ysfdurak.com

### License (English)

Released under [PolyForm Shield 1.0.0](LICENSE.md). The source is available, but this is not an OSI "open source" licence. The catalogue data, synthetic data scenario and scene illustrations are covered by the same licence.

- **Free:** individuals, schools and companies may use it in their own work, change it and run it on their own computers or servers. No permission needed.
- **Needs written permission:** selling it, rebranding it as a product, or providing a product or service that competes with it (even free of charge).
- **No warranty:** provided as is. The English licence text is binding.
- Third-party components keep their own licences.

Using it in your organisation? I'd be glad to hear from you: I can help with setup and look at your organisation's needs together. Contact: contact@ysfdurak.com
