# Zimmet · Proje rehberi

Yaşayan belge: kod değişince aynı commit'te güncellenir. Ortak altyapı (GitHub, Cloudflare, VPS, Caddy, yedek, güvenlik temeli) ysfdurak.com deposundaki el kitabındadır; burada yalnız Zimmet'e özgü olan var.

## 1. Bir bakışta

| | |
| --- | --- |
| **Ne** | Paylaşımlı depo ekipmanının vardiyalık teslim ve iadesi: dört kapılı teslim, durumuyla iade, kayıp şüphesi, belge ve periyodik kontrol, hasar sicili, kalıcı zimmet tutanağı, QR etiketleri |
| **Kimin için** | Depo: çalışan (kiosk/QR), vardiya amiri, İSG uzmanı, depo yöneticisi |
| **Canlı adres** | https://zimmet.ysfdurak.com (doğrulandı 1 Aralık 2026; güncel durum: `DURUM.md`) |
| **Depo** | github.com/ysfdurak/zimmet (doğrulandı 1 Aralık 2026; güncel durum: `DURUM.md`) |
| **Durum** | Yayında, sürüm 0.7.0. Gerçek bir depoda pilot henüz yok (ölçütler: §9) |
| **Kapsam belgesi** | "Zimmet — Kapsam belgesi" (Claude Docs) |
| **Aşama** | Portföy 2. aşama: sunucu var, ücretli API yok |
| **Kardeş projeler** | Kalkan (FL-07 fren hikâyesi ve kişi kodları ortak), Arıza Defteri, Nabız (V1.1'de kullanım dışı ekipman → arıza kaydı) |

## 2. Sorun ve kararlar

**Sorun.** El terminali, telsiz, forklift anahtarı ve emniyet kemeri vardiyada elden ele geçer. Defter ya da Excel ile tutulduğunda üç şey olur: (1) telsiz kaybolur ve kimde olduğu bilinmez, (2) çatlak ekranlı terminal ya da freni zayıf forklift sessizce bir sonraki kişiye geçer, (3) belgesi dolmuş operatör forklifte biner, çünkü belgeler İK'da ayrı bir tabloda durur.

**İddia (tek cümle):** Ekipman, alınmadan önce dört soruyu geçmeli; hasarı da kişiye değil ekipmana yazılmalı.

| Karar | Neden | Bedeli |
| --- | --- | --- |
| Teslimden önce **dört kapı**, sırayla (ekipman uygun → belge → aynı tür ya da ikinci araç → kontrol listesi) | Sahadaki dört ayrı kural tek yerde ve aynı sırayla; neden takıldığı çalışana tek cümleyle söylenir | Teslim 20-30 saniye sürer (QR + PIN + liste) |
| Takılan deneme **engel** olarak kaydedilir | Amir "Volkan dün forklift almaya çalıştı, belgesi dolmuş" bilgisini ancak böyle görür; belge yenileme planlanır | Engel tablosu kişi adı taşır (amire görünür, panoda kişi yok) |
| Kontrol listesinde **"hayır" ekipmanı durdurur** | Arızalı ekipmanı fark eden kişi onu almamakla kalmasın, sıradaki de alamasın | Yanlışlıkla "hayır" basan ekipmanı kapatır; amir gerekçeyle geri açar |
| Hasarlı/eksik iade **otomatik kullanım dışı** | Hasar bilgisi ile ekipmanın durumu ayrı yerlerde olmasın | Küçük çizik de kapatır; çalışan "sağlam" seçer |
| **Hasar sicili ekipmana bağlı, kişi sıralaması yok** | Kişiye göre sıralama insanları hasarı saklamaya iter, sicil boşalır. Tekrar eden hasar çoğu zaman ekipmanın yenilenme zamanını gösterir | "Kim çok kırıyor" sorusunun cevabı panoda yok; olay incelemesinde ekipman geçmişinden bakılır |
| Kurumda kiosk **oturum açmaz**, her işlemde sicil + PIN | Ortak tablette bir önceki kişinin oturumu açık kalırsa ekipman onun üstüne yazılır | PIN girmek bir adım daha; kart okutma V1.1 |
| QR bağlantısında **KIOSK_KODU** | Girişsiz sayfa internette açık; kod olmadan kimse PIN denemeye bile başlayamaz | Kod değişirse etiketler yeniden basılır |
| 5 yanlış PIN → **15 dk kilit**, cihaz başına 15 dakikada 30 deneme | 6 haneli PIN'i tahmin etmeyi pratik olarak imkânsız yapar | Unutan çalışan amirine gider (`tools/kullanici.js pin`) |
| Girişsiz kioskta ekipmanın **kimde olduğu adıyla görünmez** | QR herkese açık bir yerde; ad göstermek gereksiz kişisel veri | Çalışan "zimmetli" görür, kimde olduğunu amirden öğrenir |
| Kayıp şüphesi eşiği **12 saat** | Vardiya 8 saat; vardiya sonunda unutulan bir sonraki vardiyanın ortasına kadar beklenir, sonra kayıp sayılır | Eşik varsayılandır; `AYARLAR.kayipSaat` |
| Tablet **kalıcı zimmet**, tutanakla | Kişiye verilen cihaz vardiyalık akışa uymaz; yasal/İK belgesi tutanaktır | Tutanak metni [doğrulanacak: İK/hukuk] |
| MCP **salt okuma** | Bir asistanın birinin adına ekipman alması, zimmetin tüm anlamını bozar | "Alabilir mi?" sorusu `teslim_kontrolu` ile yanıtlanır, yazılmaz |
| Demo da **sicil + PIN** ister; üç örnek çalışanın kimliği tek dokunuşla dolar | Önce 18 kişilik listeden seçiliyordu: kalabalıktı ve "başkası adına işlem yapılabiliyor" izlenimi veriyordu (kullanıcının kör testi, 17 Aralık 2026). Artık demo, kurumdaki akışın aynısı | Ziyaretçi her işlemde bir dokunuş fazla yapar |
| **Kişide tek sürülen araç:** forklift, reach truck, akülü transpalet (3. kapı, `katalog.js` → `arac: true`) | Operatör aynı anda tek araç kullanır; ikinci araç filoyu boşuna dolu gösterir ve hasarın kimde olduğunu belirsizleştirir | Araç değiştiren önce iade eder. El terminali, telsiz ve kemer araçla birlikte alınır |
| Nabız bağlantısı **V1.1'e** | V1 kendi ayakları üzerinde dursun (Kalkan'da da Pusula bağını sonraya bıraktık) | Kullanım dışı ekipman Arıza Defteri'ne kendiliğinden düşmüyor |

## 3. Mimari ve veri akışı

```mermaid
flowchart LR
  Q[Ekipmandaki QR<br/>telefon] --> C[Caddy]
  K[Ortak tablet<br/>kiosk] --> C
  M[Masaüstü<br/>amir, yönetici] --> C
  C --> W[/api + arayüz/]
  CL[Claude] -->|anahtarla, salt okuma| MCP[/mcp/]
  W --> A[app.js<br/>kiosk kodu, sicil+PIN, oturum]
  A --> S[servis.js<br/>rol denetimi, iş akışı]
  MCP --> S
  S --> R[kurallar.js<br/>dört kapı, iade, kayıp]
  S --> DB[(SQLite<br/>alan başına bir dosya)]
```

**Bir teslimin yolculuğu (kurum):**

```
Çalışan FL-03'ün QR'ını okutur → #/e/FL-03?k=<KIOSK_KODU>  (yönlendirici k'yı bellekte tutar)
  GET /api/ekipman/FL-03?k=…  → kart: durum, kontrol, gereken belge, kontrol listesi (kimde: ad yok)
Sicil + PIN → "FL-03 teslim al" → POST /api/teslim/on
  app.kioskKisi: kiosk kodu ✓ → pin_deneme kilidi ✓ → scrypt(PIN) ✓ → kişi kodu (yanlışsa: sicil sayacı +1; cihaz/ağ sınırı doluysa 429)
  servis.teslimOn → kurallar.teslimKapilari(cevaplar = null) → 1, 2, 3. kapı
    takılırsa: engel tablosuna yazılır (10 dakikada bir kez) → ekranda ✕ ve "Ne yapmalıyım?"
Kontrol listesi (hepsi evet/hayır) → POST /api/teslim (aynı kimlik, PIN bir kez girildi)
  store.islem içinde kapılar YENİDEN denetlenir (arada başkası almış olabilir)
    hayır varsa: engel + ekipman 'kullanim_disi' + olay + denetim → 200 { tamam: false, kapi: 4 }
    hepsi evet: zimmet (Z-01443) + kontrol_cevabi + denetim → 201 { vardiyaBitis }
```

**Ekipmanın durumları:**

```mermaid
stateDiagram-v2
  [*] --> uygun
  uygun --> kullanim_disi: hasarlı/eksik iade · kontrolde "hayır" · amir · periyodik kontrol uygunsuz
  kullanim_disi --> uygun: araçta İSG uzmanı, ötekilerde amir geri açar (gerekçe; periyodik kontrol geçerli olmalı, son kontrol uygunsuzsa yeni uygun kontrol girilmeli)
  uygun --> kayip: amir kayıp şüphesine "kayıp" der
  kayip --> uygun: bulundu (amir, gerekçe)
```

Zimmetli olmak ayrı bir durum değil: açık zimmet (`iade IS NULL`) olan "uygun" ekipmandır. Böylece "kullanım dışı ama birinin üzerinde" gibi çelişkili bir hâl oluşamaz (servis, açık zimmetli ekipmanı kullanım dışına almayı reddeder; test bunu üretilen veride de denetler).

## 4. Teknoloji seçimleri

| Seçim | Neden | Elenen |
| --- | --- | --- |
| Node 26 (LTS) + yerleşik `node:sqlite` | Kalkan, Arıza Defteri, Pusula ile aynı yığın; güvenlik temeli, Dockerfile, Caddy kalıpları aynen | Python/FastAPI |
| Bağımlılık: MCP SDK, zod, **qrcode** | QR'ı sunucuda SVG olarak üretmek için küçük, saf JS bir paket (Nabız'da da aynı); dış QR servisi veri sızdırırdı | Dış QR API'leri, tarayıcıda kanvas |
| PIN: scrypt özeti, parola ile aynı işlev | 6 haneli PIN tek başına zayıftır; asıl koruma kilit + kiosk kodu + hız sınırı. Özet, veritabanı çalınırsa PIN'lerin düz görünmesini engeller | Düz PIN, bcrypt (ek paket) |
| Sabit zamanlı karşılaştırma ve **sahte özet** | Var olmayan sicilde de bir scrypt harcanır; yanıt süresinden "bu sicil var mı" anlaşılmaz | — |
| Tek sayfa, `#` ile gezinme | QR adresi `#/e/FL-03?k=…`; `#` sonrası sunucu kayıtlarına düşmez (kiosk kodu erişim kayıtlarında görünmez) | Sunucu tarafı yönlendirme |

> 💡 **Bilmen gereken yapı: `#` sonrası neden sunucuya gitmez?** Tarayıcı adresin `#` sonrasını (fragment) hiç göndermez; yalnız sayfadaki JavaScript okur. Bu yüzden kiosk kodu Caddy'nin erişim kaydına yazılmaz. Ama arayüz API'ye giderken kodu `?k=` ya da gövdede gönderir; GET isteklerinde `?k=` sunucu kaydına girebilir. **Şöyle daha iyi olur:** GET'lerde de kodu başlıkla (`X-Kiosk-Kodu`) göndermek.

## 5. Kod turu

| Dosya | Ne yapar, neden böyle |
| --- | --- |
| `src/cekirdek/katalog.js` | Türler ve kuralları (belge, en çok kaç tane, periyot, kontrol listesi, kalıcı mı), 37 ekipman, kişiler (Arıza Defteri/Kalkan ile aynı), roller ve yetkileri, eşikler. **Kurum kurallarının tek yeri.** |
| `src/cekirdek/kurallar.js` | Saf işlevler: `teslimKapilari` (dört kapı, ilk geçmeyende durur), `iadeSonucu`, `belgeDurumu`, `kontrolDurumu`, `kayipSuphesi`. Veritabanı bilmez. |
| `src/cekirdek/uretici.js` | 60 günlük hikâyeli veri: vardiya başına çalışanlar terminal, bazen telsiz, belgesi varsa forklift/reach, belgelilerse kemer alır. Tasarlanmış desenler (§7) bunun üstüne kurulur; sonra **tutarlılık düzeltmeleri**: üst üste binen zimmet, açık telsizi varken ikinci telsiz, kullanım dışıyken alınma silinir. |
| `server/servis.js` | Tek iş kapısı. Her işlem `yetki()` ile başlar, kuralı çağırır, `store.islem()` içinde yazar, denetim kaydı bırakır. `teslimAl` kapıları işlem içinde **yeniden** denetler. |
| `server/app.js` | HTTP: oturum (demo çerezi / kurum oturumu), **kioskKisi** (sicil + PIN + kilit; kurumda ayrıca kiosk kodu; istekteki kişi kodu kimlik sayılmaz), Origin denetimi, hız sınırları, QR SVG, güvenlik başlıkları. Kural içermez. |
| `server/mcp.js` | 7 salt okuma aracı; talimat metni asistandan kişileri hasara göre sıralamamasını ister. |
| `tools/kullanici.js`, `tools/ekipman.js` | Kurum kurulumunda kişi ve ekipman yönetimi; PIN/parola ekrana yazılmaz. |
| `VARDIYA_SAATLERI` ayarı | Kurumun vardiya başlangıçları `server/config.js`'te okunur, `katalog.js → vardiyaAyarla` uygular. |
| `web/app.js` | Sayfalar (`SAYFALAR.kiosk`, `.e`, `.vardiya`, `.pano`…). `kimAlani()` demo/kurum farkını tek yerde saklar. `innerHTML` yok. |

**Şöyle daha iyi olur:** `web/app.js` ~700 satır. Kiosk (çalışan) ve yönetim (amir/yönetici) sayfaları ayrı ES modüllerine bölünebilir; kiosk tabletine yalnız kiosk modülü yüklenir.

> 💡 **Neden kapıları iki kez denetliyoruz?** `teslim/on` ile `teslim` arasında çalışan listeyi doldururken 30 saniye geçer; bu arada başka bir kiosktan aynı forklift alınmış olabilir. İkinci denetim `BEGIN IMMEDIATE` işleminin içinde olduğu için iki kişi aynı anda aynı ekipmanı alamaz (yazma kilidi sırayla verir). Buna "denetle ve yaz arasında yarış" (TOCTOU) denir.

## 6. Sunucu ve yayın

Ayrıntı: [SUNUCU_KURULUMU.md](SUNUCU_KURULUMU.md). Özet: Cloudflare'de `zimmet` A kaydı (turuncu bulut) → `bash ~/ysfdurak.com/sunucu/kurulum-zimmet.sh` → konteyner `zimmet`, birim `zimmet_zimmet-data`, Caddy bloğu `zimmet.ysfdurak.com { import uygulama zimmet:8080 }`.

Konteyner sertleştirmesi (compose): salt okunur kök, `/tmp` tmpfs, `cap_drop: ALL`, `no-new-privileges`, bellek 384 MB, 128 süreç, kayıt 3 × 10 MB, port açılmaz.

## 7. Testler

`npm test` (24 Aralık 2026'da 30 test dosyası) + tarayıcı duman testi + ekran testleri (CI'da).

| Test dosyası | Neyi korur |
| --- | --- |
| `kurallar.test.js` | Dört kapının sırası ve nedenleri (başkasında / zaten sende ayrımı, en yeni belge sayılır, başka türden zimmet engel değil), eksik cevap ile "hayır" ayrımı, iade sonucu, belge/kontrol/kayıp durumları |
| `uretici.test.js` | Aynı an aynı veri; günün 12 farklı saatinde: üst üste zimmet yok, gelecekte kayıt yok, 3. kapıyı ihlal eden açık zimmet yok, kullanım dışı ekipman kimsenin üzerinde değil; hikâyeler yerinde |
| `api.test.js` | Güvenlik başlıkları, dizin gezme yok, başka siteden istek reddi; demo akışı (belge kapısı, teslim, ikinci forklift reddi, başkasının iadesi reddi, notsuz hasar reddi, "hayır" ile kullanım dışı, kayıp kararı, kontrolü geçmiş ekipmanın geri açılmaması, belgeyi yalnız yönetici girer, kalıcı zimmet ve tutanak); kurum (kiosk kodu, yanlış PIN, 5 denemede kilit, kioskta ad görünmez, amir girişi ve adına iade, EXIF silme); MCP anahtarı ve salt okuma; bağlanmamış fotoğrafın silinmesi |
| `kayit-dogrulugu.test.js` | Günün üç saatinde (01:30, 14:00, 23:50): uygunsuz kontrol onarım notuyla açılmaz, eski kontrol yeniyi ezmez, teslim notu iadede silinmez, kayıp iade sayılmaz, CSV ile ekran aynı durum adını yazar, gün sayıları takvimden; eski veritabanının göçü |
| `meslek-hastaligi.test.js` | Meslek hastalığı sebebi 2. kapıyı kapatır; CHECK kısıtı katalogla aynı; eski dosyanın göçünde şartlar, id'ler, sayaç ve dizin korunur |
| `veri-kurallari.test.js` | Örnek veri uygulamanın kapılarını çiğneyemez: belgesi olmayan, eğitim bekleyen ya da ayrılıktaki kişide hareket yok; deneme turunun üç adımı her saatte yazdığı kapıda durur (üç gün, yarım saat arayla) |
| `buyume.test.js` | 1.500 ekipman ve 150.000 teslimde hasar sicili bekletmez; uzun kodlar, etiketteki adres, vardiya saatleri |
| `denetim-24.test.js`, `denetim-24b.test.js` | Belge iptali ve son kayıt kuralı, hesap başına giriş kilidi; fotoğraf sınırı cihaz ve kişi başına; örnek notların İngilizcesi |
| `durum-belgesi.test.js` | `DURUM.md` geride kalmış bir sürümü "sonraki adım" diye göstermez |
| `tests/ekran/` (ekran testleri) | Aynı sayı her ekranda aynı mı, TR/EN eşit mi, geçersiz giriş, boş form, CSV, rastgele iş sırasında kurallar, 360 ve 1366 px'te düzen |
| `tests/tarayici/duman_test.py` | 8 sayfa üç görünümde (masaüstü, koyu, telefon), kioskta bir teslim ve iade; konsol hatası, CSP ihlali, yatay taşma yok |

**Örneklem (27.11.2026, yerel, Chromium 390 px):**

| Adım | Beklenen | Gözlenen | Durum |
| --- | --- | --- | --- |
| Volkan Şen: FL-03 teslim al | 2. kapıda durur, "13 gün önce doldu", ne yapmalı | Aynı | Geçti |
| Kemal Aksoy: FL-03, liste hepsi evet | "FL-03 artık Kemal Aksoy üzerinde", vardiya bitişi 16:00 | Aynı | Geçti |
| Kemal: FL-03 hasarlı iade (not + sahne) | Kullanım dışı, amire düşer | Aynı | Geçti |
| FL-02: listede "Lastiklerde hasar yok" → hayır | 4. kapı, FL-02 kullanım dışı | Aynı | Geçti |
| Amir: TS-03 "kayıp" (gerekçeyle) | Kayıp şüphesi 2 → 1, ekipman kayıp | Aynı | Geçti |
| Amir: FL-02 geri aç | Durum "Boşta" | Aynı | Geçti |
| Kurum: `#/e/T-01?k=…`, sicil + PIN, teslim | Başarılı; kioskta "Zimmetli" (ad yok) | Aynı | Geçti |

> 🧪 **Burada bir test daha yapalım:** Gerçek Android telefonda (Chrome) basılı bir QR etiketini okutup kurum modunda sicil + PIN ile teslim almak. Sayısal klavyenin (`inputmode="numeric"`) PIN alanında açıldığını ve kameranın hasar fotoğrafında çalıştığını görmek.

> 🧪 **Bir test daha:** Bir vardiya amirine "Vardiya" ekranını gösterip "vardiya başında ilk neye bakarsın?" diye sormak. Kontrol listesi maddelerini bir forklift operatörüne okutmak: eksik ya da gereksiz madde var mı?

## 8. Kullanıcı gözüyle inceleme

İlk sürümde 390 ve 1350 px'te üç rolle ve görevlerle gezildi (çalışan: "belgesi dolmuş biri olarak forklift al", "kontrolde bir şeye hayır de"; amir: "dünden kalan telsize karar ver", "onarılan forkliftı aç"; yönetici: "hangi kural en çok engelliyor?"). Bulunan ve düzeltilenler:

| Bulgu | Düzeltme |
| --- | --- |
| Demo turundaki "Kemal FL-03'ü alsın" adımı çoğu saatte 3. kapıda takılıyordu (üretici Kemal'e o vardiyada zaten forklift vermişti) | Üretici, demo turunun kişisine şu anki vardiyada forklift vermiyor |
| Ekipman sayfasında "null" yazısı görünüyordu (periyodu olmayan türde boş form) | Boş parçalar süzülüyor |
| Sonuç ekranında kapı simgeleri dev boyutta (iki ayrı `.im` sınıfı çakışıyordu) | Seçici `.buyuk-sonuc > .im` ile daraltıldı |
| 4. kapı nedeni "Kontrolde sorun: Lastiklerde hasar yok" diye çelişkili okunuyordu | "Kontrolde hayır denen madde: "Lastiklerde hasar yok"" |
| Kapıya takılan teslim 409 döndüğü için tarayıcı konsolunda hata görünüyordu | Kapı bir hata değil iş sonucu: 200 + `tamam: false` |
| Hasar sicilinde tek satır vardı, pano kemer kullanımını %0 gösteriyordu | Üreticiye dört onarılmış arka plan hasarı ve belgelilerin kemer kullanımı eklendi |
| Kurumda kiosk sayfası QR'daki kodu okumuyordu (yalnız ekipman sayfası okuyordu) | Kod yönlendiricide, her sayfa için okunuyor |
| Amir ekranında "Kullanım dışı" sayısı kayıp ekipmanı da sayıyordu | "Kullanım dışı / kayıp" |

**Alan uzmanı gözüyle (gerçekçilik):** Vardiya başı kontrol maddeleri, belge geçerlilik süreleri (forklift 5 yıl, transpalet 2 yıl, yüksekte çalışma 1 yıl) ve periyodik kontrol aralıkları örnektir **[doğrulanacak: iş yerinin prosedürü ve İSG uzmanı]**. 12 saatlik kayıp eşiği 8 saatlik vardiyadan türetildi; ekranda "varsayılan" olduğu belgede yazıyor.

**Açık öneri (uygulanmadı):** Telefonda kiosk ızgarası 37 ekipmanla 2.300 px uzunluğunda. Gerçekte QR okutulduğu için bu sayfa az kullanılır; ama ortak tablette türe göre süzgeç çipleri işe yarar.

**Ders:** "Kemal FL-03'ü alamıyor" hatasını 15 test bulmadı, çünkü testler sabit bir saatte çalışıyordu; demo turunu gerçek saatte görevle yürütmek buldu.

**2 Aralık 2026 denetimi (pilot çıkışı öncesi).** Sitedeki "3 dakikalık deneme"nin altı görevi temiz tarayıcıyla, telefonda ve masaüstünde yapıldı; altısı da sayfa dışı açıklama olmadan tamamlandı. Bulunanlar:

| Bulgu | Düzeltme | Test |
| --- | --- | --- |
| Teslim ya da iadeden sonra baştaki ekipman kartı eski durumu gösteriyordu ("FL-03 · Boşta", altında "artık Kemal Aksoy üzerinde") | İşlemden sonra kart sunucudan yeniden çekilir (`main.tazele`) | Tarayıcı duman testi |
| Forklift hasarında örnek görseller "çatlak terminal ekranı" ve "kırık telsiz anteni"ydi; demo yanlış hikâye anlatıyordu (alan gözü) | Sahnelerin türü var; forklift, reach ve transpalet için "Çatalda çatlak", kemer için "Yıpranmış kemer kayışı" eklendi | Tarayıcı duman testi |
| Yeşil rozetlerin kontrastı 4,48 (WCAG AA 4,5 altı; 36 yerde) | `--iyi` koyulaştırıldı (5,12) | `tests/erisilebilirlik.test.js` |
| Telefonda yöneticinin 6 menü kaleminden 2'si ekran dışında, kaydırma çubuğu gizli | Menü telefonda satır kırar | Tarayıcı duman testi |
| Yana kayan tablolar klavyeyle odaklanamıyordu | `.tablo-sar` odaklanabilir bölge | Tarayıcı duman testi |
| Rol kartlarında "Depo yöneticisi" başlığı diğerlerinden aşağıda (düğme içeriği dikeyde ortalanıyordu) | Kart içeriği üstten başlar | Gözle |

Ders: Testler işlemin sonucunu (sonuç kartı) doğruluyordu, ekrandaki *bütün* bilginin tutarlı olduğunu değil. İki bilgi aynı ekranda çelişince kullanıcı hangisine inanacağını bilemez.

**Alan notu (uygulanmadı):** 1. vardiyadaki biri 2. vardiyada (fazla mesaide) ekipman alabiliyor ve iade saati o anki vardiyanın sonu oluyor. Sahada fazla mesai olağan olduğu için kural eklenmedi; kurum isterse uyarı yapılabilir.

## 8b. Mevzuat güncellemesi (Güncellik Radarı, 30 Kasım 2026)

İki yönetmelik değişikliği koda kural olarak girdi. Doğrulama durumu (17 Aralık 2026):

- **Eğitim yönetmeliği:** hükümler Bakanlığın kendi rehberiyle doğrulandı: ÇSGB İSG Genel Müdürlüğü, *Çalışanların İş
  Sağlığı ve Güvenliği Eğitimleri Uygulama Rehberi*, Nisan 2026, s. 10 ("Bilgi Yenileme Eğitimi") ve s. 11 ("İş Kazası
  Geçiren veya Meslek Hastalığına Yakalanan Çalışana Verilecek İlave Eğitim"). Rehber madde numarası vermiyor. Madde
  numaraları **ikincil kaynaklara göre m. 18 ve m. 19** (Hukuki Haber yayını, RG 02.04.2026, sayı 33212); Resmî Gazete
  ve mevzuat.gov.tr bu oturumda açılamadığı için RG metniyle teyit bekliyor. Hangi ekipmanın kapsanacağı yine İSG uzmanıyla belirlenir.
- **İş ekipmanları yönetmeliği:** hâlâ **[doğrulanacak]**: kaynak ikincil özet; Resmî Gazete metni ve İSG uzmanıyla teyit edilmeli.

| Değişiklik | Kodda ne oldu | Nerede |
| --- | --- | --- |
| İş ekipmanları yönetmeliği (23.12.2025): İSG-KATİP'te sözleşmesi olmadan düzenlenen periyodik kontrol raporu geçersiz; güvenli e-imzalı rapor geçerli; işletme dışında kullanılan seyyar ekipmanla birlikte son rapor bulunmalı | "Uygun" kontrol kaydı İSG-KATİP onayı ve imza türü olmadan alınmaz (`kontrolRaporu`). Rapor no ve imza türü ekipmanda saklanır (`son_rapor`), kiosk/QR ve detay sayfasında "Son rapor" satırı görünür. Uygunsuz sonuç her durumda kullanım dışına alır | `src/cekirdek/kurallar.js`, `server/servis.js › kontrolKaydet` |
| İSG eğitimleri yönetmeliği (RG 2.4.2026, 33212): 6 aydan uzun ayrılıkta bilgi yenileme (ikincil kaynaklara göre m. 18), iş kazası **ya da meslek hastalığı** sonrası işe dönüşte ilave eğitim (ikincil kaynaklara göre m. 19) | Yönetici kişiye "işe dönüş eğitimi şartı" koyar (`egitim_sarti` tablosu); sebep üç: 6 aydan uzun ayrılık, iş kazası, meslek hastalığı. Şart açıkken belge isteyen ekipman verilmez (2. kapı); "Eğitim verildi" deyince kapı açılır. Demo: Okan Güler | `teslimKapilari`, Belgeler sayfası, `/api/egitim-sarti` |

**Karar → sonuç:** Eğitim şartı yalnız belge isteyen ekipmanı (forklift, reach truck, transpalet, kemer) kapatır; el terminali ve telsiz verilmeye devam eder. Yönetmelik eğitimi işe dönüş için ister, ekipman için değil; Zimmet'in yapabildiği, riskli ekipmanın teslimini durdurmak. Hangi ekipmanların kapsanacağı kurum kararıdır.

**Biyometri sorusu (Güncellik Radarı, 10 Aralık 2026):** Kurum "teslimi parmak izi ya da yüzle doğrulayalım" derse cevap kurulum belgesinin BT tablosunda: KVKK Kurulu'nun 2026/921 sayılı ilke kararı (29.04.2026, RG 02.06.2026) yalnız mesai takibi için biyometrik veriyi açık rızayla bile orantısız buluyor, kart ve QR'ı yeterli sayıyor. Zimmet'in QR + sicil + PIN tasarımı bu çizgide. Karar ekipman teslimi için değil mesai takibi için verildi; bu yüzden **[doğrulanacak]**, hukukçuya sorulacak. Kaynak: Alomaliye özeti (resmî metin Resmî Gazete 33268).

**İş kazası ve meslek hastalığı neden ayrı sebep? (0.3.3, 17 Aralık 2026)** İlk sürüm yalnız iş kazasını tanıyordu;
meslek hastalığından dönen operatöre şart açılamıyor, forklift veriliyordu. Yönetmelik ikisini aynı maddede sayar ve
eğitimin adı aynıdır (ilave eğitim). Yine de ayrı sebep seçildi: (1) şart tablosu her sebebe bir açık şart izin verir;
tek sebep olsaydı kaza şartı açıkken gelen meslek hastalığı 409 ile reddedilirdi. Oysa ilave eğitim olayın kendi
sebepleri ve korunma yolları üzerinedir (Rehber s. 11), iki olay iki eğitimdir. (2) Engel metni hangi eğitimin
beklendiğini adıyla söyler, amir doğru eğitimi planlar. (3) Kalkan'dan gelecek bağ (V2) kaza kaydını `is_kazasi`'na
bağlar; eski kayıtların anlamı değişmez.

**Göç:** SQLite CHECK kısıtını yerinde değiştiremez. `server/store.js › gocler` eski tabloyu yeni kısıtla yeniden kurar,
satırları id'leriyle aynen taşır (hiçbir şartın sebebi değişmez), AUTOINCREMENT sayacını ve dizini korur; tek işlemde.
`tests/meslek-hastaligi.test.js` 0.2.0 dosyasıyla bunu, ayrıca CHECK listesinin `EGITIM_SEBEPLERI` ile aynı kaldığını denetler.

**Kalkan bağı (V2):** Kalkan'da kaza kaydı kapandığında buraya "iş kazası" sebebiyle şart açılacak. Kural iki uygulamada da hazır, bağlayan MCP çağrısı V2'de.

**Şöyle daha iyi olur:** Eski veritabanlarında `son_rapor` boş; ilk yeni kontrol girilene kadar "ayrıntısı girilmemiş" yazar. İstersen yöneticiye "raporu eksik ekipman" listesi eklenebilir.

## 9. Pilot bitiş ölçütleri

Dördü sağlanınca durum "Tamamlandı" olur ve site proje sayfası eklenir.

| # | Ölçüt | Nasıl bakılır | Durum (2 Aralık 2026) |
| --- | --- | --- | --- |
| 1 | Canlıda 14 gün kararlı | VPS'te `docker inspect zimmet --format '{{.RestartCount}} {{.State.StartedAt}}'` ve `docker stats zimmet --no-stream` | Kullanıcıda (yeniden başlama 0, bellek < 300 MB) |
| 2 | İlk kez gelen biri yardımsız kullanır | "3 dakikalık deneme"nin 6 görevi temiz tarayıcıyla | Tamam (6/6, bulgular düzeltildi) |
| 3 | Kurallar "örnek" olarak işaretli | Alt bilgide ve belgede "kurallar örnektir, kurumda İSG uzmanıyla doğrulayın" notu. Uzman onayı beklenmeden yayımlanmasına karar verildi (3 Aralık 2026); §8b'deki **[doğrulanacak]** maddeler kurum kurulumunda Resmî Gazete metni ve İSG uzmanıyla teyit edilir | Tamam (karar) |
| 4 | Gerçek QR akışı | Basılı bir QR etiketini Android telefonla okut, teslim al ve iade et | Kullanıcıda |

## 9a. Kıyas: varlık takip yazılımları ve iş güvenliği kaynakları (2 Aralık 2026)

Ayrıntı: [KIYAS.md](KIYAS.md).

- **Dolap sayımı (Snipe-IT "audit" karşılığı):** kör sayım: liste gösterilmez, amir her ekipmanı okutur ya da kodunu yazar (20 Aralık 2026; önceki onay kutuları bakmadan işaretlenebiliyordu); "aranacak" (kimsede değil ama yok) ve
  "iade alınmamış" (birinde görünüyor ama dolapta) listeleri çıkar, ekipman geçmişine yazılır. Kullanım dışı ekipman
  eksik sayılmaz (onarımda olabilir).
- **Kontrol listeleri:** forkliftte hidrolik kaçak ve operatör emniyet kemeri (ÇSGB forklift rehberi), kemerde düşüş
  göstergesi (EN 365).
- **Kemer:** kullanım dışına alınmış kemer, "yetkili kişi muayene etti ve yazılı onay verdi" işaretlenmeden açılmaz.

**Bu yapı neden?** Sistem ancak gerçeğe bakıldığı kadar doğrudur. Zimmet teslim ve iadeyi kayda alır; ama iade
edilmeden dolaba bırakılan telsiz ya da kayıt dışı alınan terminal, kayıtla raf arasındaki farkta yaşar. Sayım bu farkı
düzenli aralıkla görünür kılar.

## 9b. Bilinen sınırlar ve sonraki adımlar

- **V1.1:** Personel kartı (NFC/barkod) ile kimlik, Nabız'a "kullanım dışı → arıza kaydı" bağı, kiosk ızgarasında tür süzgeci, GET'lerde kiosk kodunu başlıkla gönderme.
- Eski sürümde uygunsuz çıkıp onarım notuyla geri açılmış ekipmanı göç kapatmaz; yükseltmeden sonra son kontrolü uygunsuz olan ekipman elle gözden geçirilmeli (karar bekliyor).
- Telsiz ve terminalde seri numarası, garanti ve servis geçmişi yok (yalnız olaylar).
- Vardiya saatleri kurumda `VARDIYA_SAATLERI` ile verilir (0.6.0); demo 08-16-24'tür, örnek veri öyle üretilir. Haftanın günlerine göre değişen düzen yoktur.
- Kalıcı zimmet tutanağı ıslak imza için yazdırılır; e-imza yok.
- Arayüz Türkçe ve İngilizce (bkz. 9d).

## 9c. Kuruma hazır paket ve yük testi (0.3.0, Aralık 2026)

Ortak parçalar `ysfdurak.com/sablonlar/kurum-paketi`'den (README'si öğretici: OIDC akışı, CSV enjeksiyonu, VACUUM INTO, yük
testi tasarımı). Kurulum komutları: `docs/SUNUCU_KURULUMU.md` → "Kuruma hazır paket".

| Ne | Nerede | Neden böyle |
|---|---|---|
| Kurum girişi | `server/oidc.js`, `/api/giris/oidc*` | Kişi kaydı sicil ister; kimlik sağlayıcı sicili güvenilir göndermez. OIDC **hesap açmaz**, yalnız önceden eklenen amir/yöneticinin kimliğini doğrular; rol gruptan güncellenebilir |
| Excel'e aktarma | `servis.disaEnvanter/disaHasar` | Envanter: kimde, periyodik kontrol, son 60 gün hasar. Kiosk 403 |
| Web kancası | `ekipman_kullanim_disi` | Olay işlem *bittikten sonra* dönen sonuçtan üretilir (transaction içinden değil): geri alınan işlem olay göndermez |
| Yedek, sürüm geçişi | `tools/yedek.mjs`, `tests/surum-gecisi.test.js` | 0.2.0 veritabanı her commit'te |

**Yük testinin bulduğu hata:** Kalkan'la aynı (deneme alanı kullanılırken kapatılıyordu; `server/alanlar.js` iki projede aynı
koddu). Aynı sayaçla düzeltildi. 500 kullanıcıda p95 18 ms, bellek 215/384 MB; 2 tur stres testinde p95 137 ms, bellek 222 MB'da sabit.
Kopyalanmış kod hatayı da kopyalar: düzeltme iki depoya birden ve testiyle gitti.

**Ders:** Birim, API ve tarayıcı duman testleri yeşildi; bu hataları ancak *aynı anda çok kullanıcı* buldu. Hatalar
"yavaşlık" olarak değil, *nadir* 500 ve *yavaş büyüyen* bellek olarak göründü: tek kullanıcıyla hiç tekrar etmezler.

**Burada bir test daha yapalım:** yük testi **demo kipinde** yapıldı (her sanal kullanıcı ayrı deneme alanı = en kötü bellek durumu).
Kurum kipinde (tek veritabanı, girişli oturumlar, eşzamanlı yazma) ölçülmedi: SQLite'ın tek yazar kilidi orada belirleyici olur.
Pilot verisiyle `DEMO_MODE=false` + oturum açan senaryoyla bir tur önerilir.
**Şöyle daha iyi olur:** web kancası kuyruğu bellekte; sunucu yeniden başlarsa bekleyen olay kaybolur. Kurum kayıp kabul etmiyorsa
veritabanında "giden kutusu" (outbox) tablosu + yeniden deneme. OIDC şu an sahte ve sertifikalı sağlayıcıyla denendi; gerçek Entra/Keycloak
ile CI testi (Docker'da Keycloak) bir sonraki adım.

**Mülakatta sorulabilir:**
- OIDC'de neden ilk girişte hesap açmıyorsunuz? (sicil zorunlu; kimlik sağlayıcı ≠ İK sicil sistemi)
- Web kancasını neden transaction içinden göndermiyorsunuz? (geri alınan işlem için yanlış olay)
- Kiosk ekranı yük testinde neden en yavaş adım? (çok adımlı: ön kapılar, kontrol listesi, teslim, iade; adım başına değil iş başına süre)

### Yük altında kullanıcı gibi deneyen ajanın bulguları (4 Aralık 2026)

Ortak gece yük testine eklenen ajan (`ysfdurak.com/sablonlar/kurum-paketi/yuk/ajan.py`) 1000 kullanıcı yükteyken projeyi rollerle gezdi.

**Bağlantı kopunca ham "Failed to fetch" (orta).** `fetch` yalnız ağ düzeyinde düşer ve tarayıcının İngilizce iletisini taşır
(Chrome "Failed to fetch", Safari "Load failed"); kod bunu `e.message` ile olduğu gibi gösteriyordu. *Çözüm:* `api()` ağ hatasını yakalar,
okuma için "Sunucuya ulaşılamıyor…", kayıt için "Bağlantı yok, kaydedilmedi. Bağlantı gelince tekrar dene; yazdıkların silinmedi." iletisiyle düşer.
Zimmet'te bağlantısız kuyruk yok; kayıt hatası formun altındaki hata alanında kalıcı görünür.

**Telefonda yatay taşma (düşük).** 360 px ve %125 yazıda Üzerimdekiler 53–91 px, Sayım 12–69 px yana taşıyordu (ilk tam koşuda tek ve komşu kipte aynı).
*Neden:* Belgeler tablosunda üç sütun (ad, rozet, tarih) ve kırılmayan rozet (`white-space: nowrap`); Sayım satırında "Kullanım dışı · sayılmaz"
rozeti satıra sığmıyordu. *Çözüm:* belge tarihi rozetin altına indi (iki sütun), "Son hareketlerin" tablosu `tablo-sar` ile sarıldı
(kendi içinde kayar), sayım satırı sarılabilir ve oradaki rozet alt satıra inebilir. Sonra: iki ekranda taşma 0.

> **Öğretici not:** Bağlantısız kuyruğu olan bir uygulamada hata iletisini değiştirirken hatanın *türünü* koru. Kuyruk "bu ağ hatası mı?" diye
> `instanceof TypeError` ya da `durum === 0` ile bakıyorsa ve yeni hata bu işareti taşımıyorsa kayıt telefonda saklanmak yerine kaybolur.

Doğrulama: ajan (5 persona) yerelde 0 bulgu; `npm test` geçti.

### Kayıt numarası sayacı (4 Aralık 2026)

Ortak yük testinin işlemci profilinde (Zimmet demo, 1000 kullanıcı) ilk sırada `sonrakiId` vardı (%5,1). Her teslimde yeni
zimmet numarası (`Z-00042`) şöyle bulunuyordu:

```sql
SELECT id FROM zimmet WHERE id LIKE 'Z-%' ORDER BY length(id) DESC, id DESC LIMIT 1
```

*İçeride ne oluyordu?* `ORDER BY length(id)` bir ifadeye göre sıralar; birincil anahtar dizini bu sırayı bilmez. SQLite bütün
`Z-` kayıtlarını okuyup sıralar. Bu, teslim işleminin içinde, yani **yazma kilidi açıkken** olur: o sırada başka hiçbir teslim
ya da iade yazılamaz. Tablo büyüdükçe her teslim biraz daha yavaşlar:

| Zimmet kaydı | Önce | Sonra |
|---:|---:|---:|
| 1.000 | 0,33 ms | 0,05 ms |
| 10.000 | 2,40 ms | 0,05 ms |
| 50.000 | 11,14 ms | 0,06 ms |

600 çalışanlı bir depoda yılda ~300.000 zimmet birikir: eski yolla her teslim 60 ms'yi aşar ve vardiya başında bütün teslimler
sıraya girerdi. **Çözüm** (Kalkan'da zaten vardı, aynısı): sayaç `meta` tablosunda (`sira:zimmet:Z-`). Sayaç yoksa (eski dosya,
örnek veri) bir kez taranır; sayaç dışında yazılmış bir kimlik varsa boş kimliğe kadar ilerlenir (birincil anahtar dizini, tek
okuma); sayaç işlemle birlikte geri alınır, reddedilen teslim numara yakmaz. Testler: `tests/sira.test.js` (5).

> **Öğretici not:** "En büyük numara + 1" deseni küçük tabloda masum görünür, ölçeklenince kilit altındaki tam tarama olur.
> Bir sorgunun dizini kullanıp kullanmadığını `EXPLAIN QUERY PLAN` gösterir. Bu iki sorgunun gerçek planı:
> eski: `SCAN zimmet USING COVERING INDEX sqlite_autoindex_zimmet_1 | USE TEMP B-TREE FOR ORDER BY` (hepsini oku, sonra sırala);
> yeni kontrol: `SEARCH zimmet USING COVERING INDEX sqlite_autoindex_zimmet_1 (id=?)` (tek okuma). `SCAN` ve `TEMP B-TREE` uyarıdır.

## 9d. İngilizce sürüm: anahtar tabanlı çeviri (Aralık 2026)

Her arayüz metni `__('Türkçe metin', [değer])` çağrısıdır; İngilizcesi `web/i18n-en.js`. Önceki DOM çevirmeni ekrana giren
metni sözlükten çeviriyordu; çoğul ("1 blocks"), cümle bütünlüğü ve eksiklerin kaynaktan bulunması için bırakıldı
(gerekçe ve araçlar: ysfdurak.com `araclar/i18n/README.md`).

| Metin | Nasıl çevrilir |
|---|---|
| Arayüz | `__()`; statik HTML `data-i18n` |
| Sunucu okuma yanıtı (kapı gerekçesi, özet) | `server/i18n.js`: istek dili `AsyncLocalStorage`, arayüz `X-Dil: en` gönderir |
| Teslim, iade, hasar (yazma) | Türkçe çalışır, kayıt tek dilde; hata ve sonuç iletisi ekranda `__d()` ile katalog deseninden |
| Ekipman, belge, kapı adı | `katalog.js`'te `__n()`: veri değeri, ekranda `__d()` (`ekle()` yardımcısı) |
| Kullanıcının yazdığı not | `translate="no"`: çevrilmez (sistem öneki varsa yalnız o çevrilir) |
| Yüzde | Türkçede `%36`, İngilizcede `36%` (`yuzdeIsareti()`) |

**Mülakat:** "Hasar notunu neden çevirmiyorsunuz?" → Not kişinin kendi cümlesidir, kanıttır; çevirmek anlamını değiştirebilir.

## 9e. Paylaşılan ağda sınır koymak (0.6.1, 24 Aralık 2026)

**Neden var.** Hasarlı iade en az bir fotoğraf ister. Fotoğraf yüklemede kötüye kullanıma karşı "bir IP'den saatte 30" sınırı
vardı. Ama depoda bütün tabletler ve telefonlar internete **tek IP'den** çıkar. Vardiya değişiminde 30 fotoğraf dolunca ya da
etiketteki kiosk kodunu bilen biri kasten doldurunca, giriş yapmış amir bile bir saat hasarlı iade alamıyordu.

**Kavram.** Sınır "kimi" sayıyor? Yanlış birimi sayan sınır, korumak istediğin insanı durdurur. Rampadaki tek kapıya "günde 30
kişi" yazmak gibi: 31. kişi mavi yakalı da olsa giremez.

**İçeride ne oluyor.** `server/app.js → fotoSiniri` üç pay tutar:

```js
const paylar = oturum?.kisi ? [[`foto:k:${oturum.kisi}`, config.saatlikFoto]]          // girişli: yalnız kendi payı
  : [[`foto:ag:${kim}`, config.saatlikFotoAg],                                         // kioskların toplamı (600)
     ...(cihaz ? [[`foto:c:${cihaz.no}`, config.saatlikFoto]] : []),                   // cihaz başına (60)
     ...(cihaz?.tanidik ? [] : [[`foto:yeni:${kim}`, Math.floor(config.saatlikFotoAg / 2)]])]; // tanınmayan: toplamın yarısı
```

- **Cihaz nasıl tanınır?** İlk açılışta rastgele ve imzalı bir çerez verilir. Bir saatten eskiyse "tanınan cihaz" sayılır; böylece
  her yüklemeden önce çerezini atan biri en çok ağ payının yarısını doldurur, kioskların payı kalır. Çerez hiçbir kayda yazılmaz.
- **Yer önce ayrılır:** pay, dosya okunmadan düşülür (aynı anda başlayan yüklemeler sınırı aşmasın), dosya bozuk çıkarsa geri verilir.
- **Elenen yollar:** sınırı 30'dan 300'e çıkarmak (kasten dolduran için fark etmez), fotoğraf zorunluluğunu kaldırmak (hasarın kanıtı
  kaybolur), yalnız çerezi saymak (çerez silinir).
- Aynı çözüm Kalkan'da vardı, Zimmet'e taşınmamıştı. Ders: bir projede bulunan hata, aynı kalıbı kullanan ötekinde aynı gün aranır.

**Kendini sına:** Yeni kurulan kiosk ilk saatinde yükleme yapabilir mi? (Evet; "tanınmayan" payından yer. Bir saat sonra kendi payına geçer.)

## 9f. İki kez basılan teslim ve telefonda yer (0.7.0, 24 Aralık 2026)

**Teslim iki kez gönderilince.** Aynı teslim yeniden gönderildi (yanıt kayboldu, kişi yeniden bastı). Ekipman kişinin
üzerindeydi ama ekran "teslim edilmedi: zaten sende" diyor, amirin "kim neden alamadı" listesine bir engel düşüyordu.
Zimmet iki kez yazılmıyordu; yanlış olan söylenen sözdü.

- Kişinin son 10 dakikadaki kendi teslimi aynı yanıtla döner (`tekrar: true`), ikinci kayıt ve engel yazılmaz.
- Neden istek kimliği (idempotency) değil? Teslimin doğal kimliği var: bu ekipman, bu kişi, açık zimmet. Ek alan gerekmedi.
- Kurallar gevşemez: PIN yine istenir, başkasının denemesi engeldir, listede "hayır" varsa tekrar sayılmaz.
- Test: `tests/kalan-24.test.js`.

**Telefonda üst bölüm.** 360 px'te içerik çalışanda 201, amirde 239 px'ten başlıyordu; şimdi 120 ve 157. Dil ve geri bildirim "⋯"
menüsünde, deneme bandı tek satır. Rol ve Çıkış çubukta kaldı: ortak telefonda en çok basılan düğme Çıkış'tır.

## 9g. Kip açıkça yazılır: varsayılan yok (26 Aralık 2026)

**Sorun.** Zimmet iki kipte çalışır: demo (giriş yok, her ziyaretçiye örnek verili alan) ve kurum (giriş var, gerçek veri). Hangisinde açılacağını `DEMO_MODE` söyler. Kod "`false` yazmıyorsa demo" diyordu. Kurum kiti `false` yazdığı için kitle kurulan yerde sorun yoktu; ama depoyu elle kuran biri ayarı unutursa uygulama **girişsiz** açılır, gerçek veri şifresiz bir ekrana girilirdi. Hata vermediği için de fark edilmezdi.

**Karar.** Varsayılan kaldırıldı. `DEMO_MODE` `true` ya da `false` değilse sunucu başlamaz ve ne yazılacağını söyler.

| Seçenek | Ayar unutulursa | Neden seçilmedi / seçildi |
| --- | --- | --- |
| Varsayılan demo (eski) | Girişsiz açılır, kimse fark etmez | Sessiz ve güvensiz |
| Varsayılan kurum | Kurum kipinde açılmaya çalışır; `KIOSK_KODU` yoksa durur | Depoyu deneyen meraklı da "kurum" hatası görür, nedenini anlamaz |
| **Varsayılan yok (seçilen)** | Başlamaz, iki seçeneği de söyler | Hata o gün düzeltilir; hangi kipin istendiği hiç tahmin edilmez |

**Bedeli ve karşılığı.** `npm start` artık tek başına açılmaz. Depoyu indirip deneyen kişi için `npm run demo` eklendi: `node server/index.js --demo`. Bayrak yalnız `DEMO_MODE` hiç yazılmamışsa `true` sayar; yazılı bir değeri ezmez. Ortam değişkeni yerine bayrak seçildi çünkü `DEMO_MODE=true npm start` yazımı Windows komut satırında çalışmaz.

**Portföy sunucusu nasıl etkilenmedi.** Sunucudaki ayar dosyası (`.env`) elle tutulur ve güncelleme onu değiştirmez. Kip bu yüzden `deploy/docker-compose.ortak.yml` içine yazıldı. Docker Compose'ta `environment:` altındaki değer `env_file:` ile gelen değerin **üstüne geçer**; yani `.env` ne derse desin portföy sunucusu demo açılır ve bu satır kodla aynı commit'te gelir. Kurum kiti bu dosyadaki ortam ayarlarını almaz (yalnız bellek tavanı kalır), kendi `.env`'i `false` yazar.

**Nerede.** `server/config.js` (denetim), `server/index.js` (`--demo`), `deploy/docker-compose.ortak.yml`, `package.json` (`demo`, `start:dev`), iş akışlarında sunucuyu başlatan satırlar.

**Test.** `tests/kip.test.js`: kip yokken ve tanınmayan değerlerde (`evet`, `TRUE`, `1`) hata; sunucu gerçekten çıkış kodu 1 ile duruyor; dağıtım dosyası, demo komutu ve iş akışları kipi yazıyor. Denetim silinince üç testten ikisi kırmızı oluyor (denendi).

- 🧪 **Burada bir test daha yapalım:** sunucuda güncelleme kurulduktan sonra `docker exec zimmet printenv DEMO_MODE` → `true`. `.env`'de satır hiç olmasa da böyle çıkmalı.
- 💡 **Şöyle daha iyi olur:** yeni bir kip ya da "kapalıysa güvensiz" bir ayar eklenirken aynı soru sorulur: ayar unutulursa ne olur? Cevap "sessizce açık kalır" ise varsayılan konmaz.

## 9h. Telefonda açılış: sırayla inen betikler (1 Ocak 2027)

**Sorun.** Gece istemci ölçümü telefonda, yavaş ağda LCP'yi 5,1 sn ölçtü (bütçe 4 sn). Tahmini ölçüm günlerdir 2,9 sn diyordu; bağlantı gerçekten yavaşlatılınca üç ölçüm de 5,1 sn çıktı. İlk boyama 3,8 sn'de geliyordu.

**Kök neden.** `<head>`'deki beş betik (İngilizce katalog, `i18n.js`, üç ortak çatı dosyası) engelleyen betikti. Sayfadaki `<meta http-equiv="Content-Security-Policy">` Chrome'un önden tarayıcısını (preload scanner) kapatır; bu yüzden her betik bir öncekinin çalışması bitince isteniyordu, her biri bir gidiş-dönüş (yavaş 4G'de ~580 ms). Türkçede hiç kullanılmayan İngilizce katalog (sıkıştırılmış 21 KB) da her açılışta iniyordu. Lighthouse'un tahmin modeli betiklerin paralel indiğini varsaydığı için sorunu göstermiyordu.

**Karar.** Aday nedenler tek tek ölçüldü (Lighthouse, gerçek kısıtlama, yerelde):

| Deneme | LCP | İlk boyama |
| --- | --- | --- |
| Önceki hâli | 5207 ms | 3911 ms |
| Yalnız katalog çıkınca | 4460 ms | 3160 ms |
| Yalnız CSP meta satırı çıkınca | 2770 ms | 1550 ms |
| Katalog yalnız İngilizcede, öteki betikler `defer` (**seçilen**) | 2765 ms (İngilizce 2895) | 1370 ms |
| Seçilene ek `<link rel="preload">` | 2610 ms | 1960 ms |

CSP meta satırı bilerek duruyor (dosya başka yerden sunulursa korur), kaldırılmadı: `defer` aynı kazancı onsuz veriyor. Ön yükleme LCP'yi biraz düşürüp ilk boyamayı geciktirdiği için alınmadı. Katalog artık `web/i18n-yukle.js` (engelleyen tek betik, ~2 KB) üzerinden yalnız İngilizce açılışta ve `defer` ile iner; `i18n.js` ve `app.js`'ten önce çalışır. İngilizce açılışta hazır metinler küçük bir sözlükle, ayrıştırma sürerken her karenin başında ve ayrıştırma bitince çevrilir. Yalnız ayrıştırma sonunu beklemek 8 açılışın 2'sinde ilk kareyi Türkçe gösteriyordu; şimdi 16 açılışta (4'ü yavaş ağda) 0 (Playwright, ResizeObserver ile ilk kare). Aynı yol Emanet ve Nabız'da var.

**Test.** `tests/acilis.test.js`: `<head>`'de engelleyen tek betik `i18n-yukle.js`, katalog sayfada doğrudan istenmez, sözlük `index.html`'deki her hazır metni kapsar ve katalogla aynıdır. Eski sayfada üç testten ikisi kırmızı (denendi).

- 💡 **Şöyle daha iyi olur:** `<head>`'e yeni bir betik eklenirken `defer` yazılır. Engelleyen betik ancak ilk boyamadan önce çalışması gerekiyorsa eklenir ve nedeni yanına yazılır.

## 10. Mülakat soruları

**S: Bu bir çalışan izleme aracı değil mi?**
C: Bilinçli olarak değil. Hasar sicili ekipmana bağlı; panoda kişi sıralaması yok; MCP talimatı bile asistandan kişileri hasara göre sıralamamasını istiyor. Kişiye göre sıralama yapsaydım insanlar hasarı saklardı ve sicil boşalırdı; o zaman çatlak terminal yine bir sonraki kişiye geçerdi. Kimin neyi aldığı ekipmanın geçmişinde duruyor; bir olay incelemesinde oradan bakılır.

**S: Kontrol listesine "hayır" diyen ekipmanı neden doğrudan kapatıyorsun? Yanlışlıkla basılabilir.**
C: Yanlışlıkla kapatmanın bedeli: araçta İSG uzmanı, öteki ekipmanda amir gerekçe yazıp geri açar. Yanlışlıkla açık bırakmanın bedeli: freni zayıf forkliftle biri yaralanır. Asimetrik risk, temkinli tarafı seçtim. Ekran da "hayır" seçildiğinde bunun ekipmanı kapatacağını önceden söylüyor.

**S: 6 haneli PIN güvenli mi?**
C: Tek başına değil; tasarım katmanlı. Girişsiz sayfaya ulaşmak için QR'daki kiosk kodu gerekiyor; sicil başına 5 yanlışta 15 dakika kilit var; aynı ağdan 15 dakikada 300 yanlıştan sonra yalnız doğru PIN geçer; PIN veritabanında scrypt özetiyle duruyor. Bir saldırganın bir sicil için saatte en çok 20 deneme hakkı var, 10⁶ olasılıkta bu pratikte imkânsız. Kolay PIN'ler (123456, 111111) araçta reddediliyor.

**S: İki kişi aynı anda aynı forkliftı almaya çalışırsa?**
C: Kapılar kayıt işleminin içinde yeniden denetleniyor ve SQLite `BEGIN IMMEDIATE` ile yazma kilidini sırayla veriyor. İlk gelen alır; ikincisi 1. kapıda "şu an başkasında" ile durur.

**S: Demo verisini nasıl ürettin?**
C: 60 günlük, tohumlu ve hikâyeli. Arka planda her vardiya çalışanlar terminal, bazen telsiz, belgesi varsa forklift alıyor. Üstüne tasarlanmış desenler: T-07'nin üç hasarlı iadesi, dünden beri iade edilmeyen TS-03, belgesi dolan Volkan'ın engellenmesi, kontrolü geçen YK-02. Sonra tutarlılık düzeltmeleri: üst üste binen zimmet, iki açık telsiz, kullanım dışıyken alınma siliniyor. Bunları test, günün 12 farklı saatinde denetliyor; çünkü veri üretim anına göre kayıyor ve gece yarısı ile vardiya değişimi kenar durumlar üretiyor.

**S: Belgesi dolan kişiyi neden önceden uyarıyorsun, zaten teslimde durduruluyor?**
C: Teslimde durdurmak son savunma hattı; o anda vardiya bir operatör eksik çalışır. Amirin ekranında 30 gün önceden sarı görünmesi, eğitimin vardiya planına göre önceden yapılmasını sağlar.

**S: En zor karar neydi?**
C: Kioskta oturum açık kalsın mı. Her işlemde PIN istemek yavaş, ama ortak tablette bir önceki kişinin oturumu açık kalırsa ekipman yanlış kişinin üstüne yazılır ve zimmetin bütün anlamı biter. Ortası: PIN bir işlem akışı boyunca bellekte tutuluyor (teslim kontrolü + liste), akış bitince siliniyor.

Kıyas sorusu: **Snipe-IT varken neden Zimmet?** Snipe-IT BT varlığı içindir: teslimde kapı yok, belge ve kontrol
listesi yok. Zimmet'in farkı teslimden önceki dört kapı (uygunluk, belge, aynı türden açık zimmet ya da ikinci araç, kontrol listesi) ve
vardiyalık ekipmana göre kurallar (12 saat kayıp şüphesi, dolap sayımı).

- **Bir ayarın varsayılanını neden kaldırdınız?** Kip ayarı unutulunca uygulama girişsiz açılıyordu ve hata vermiyordu. "Güvenli varsayılan" (kurum) da yanlış kipte açılmaya çalışıp anlaşılmaz bir hata verirdi. Varsayılanı kaldırınca unutulan ayar o gün, ne yazılacağını söyleyen bir iletiyle ortaya çıkıyor; ilk kez deneyen için de `npm run demo` var (9g).

## 11. Kendini test et

<details><summary>1. Volkan'ın forklift belgesi dolmuş, FL-07 de kullanım dışı. FL-07'yi almaya çalışırsa hangi kapıda durur?</summary>1. kapı. Kapılar sırayla denetlenir; ekipman uygun değilse belgeye hiç bakılmaz.</details>
<details><summary>2. Kemal'in üzerinde T-03 var. TS-02 alabilir mi?</summary>Evet. 3. kapı aynı türden açık zimmete ve ikinci sürülen araca bakar; terminal ve telsiz birlikte taşınır. Üzerinde FL-02 olsaydı RT-01'i alamazdı.</details>
<details><summary>3. Amir, birinin üzerindeki FL-04'ü kullanım dışına alabilir mi?</summary>Hayır; servis "önce iade alın" der. Zimmetli ama kullanım dışı bir ekipman çelişkili bir hâl olurdu.</details>
<details><summary>4. YK-02'nin periyodik kontrolü geçmiş ve kullanım dışı. Amir "onarıldı" diyerek geri açabilir mi?</summary>Hayır; önce geçerli bir periyodik kontrol kaydı girmeli (`kod: 'kontrol'` hatası).</details>
<details><summary>5. Kurumda QR'ı okutan biri, ekipmanın kimde olduğunu adıyla görür mü?</summary>Hayır. Ad yalnız demoda ve giriş yapmış amir/yöneticiye döner (`ekipmanKarti(e, tam)`).</details>
<details><summary>6. Bir sicil 5 kez yanlış PIN girdi. 10 dakika sonra doğru PIN'le dener; ne olur?</summary>429 ve "kilitli" iletisi. Kilit 15 dakikadır; amir `tools/kullanici.js pin <sicil>` ile hemen açabilir.</details>

## 12. Elle yapılacak alıştırma ve 5 dakikalık demo

**Alıştırma:** `src/cekirdek/katalog.js → TURLER` içinde telsizin `enCok` değerini 1'den 2'ye çıkar, `npm test` çalıştır. Hangi test kırılır, neden? (Cevap: `uretici.test.js` kırılmaz, çünkü üretici zaten kimseye iki telsiz vermiyor; `kurallar.test.js` de kırılmaz. Hiçbir test bu kuralı korumuyor: **burada bir test daha yazmalısın**: "enCok 2 olan türde ikinci zimmet geçer, üçüncü 3. kapıda durur".) Testi yaz, sonra değeri 1'e döndür.

**5 dakikalık demo:**
1. Çalışan, Volkan Şen olarak FL-03: 2. kapıda durur, "ne yapmalıyım?" (1 dk).
2. Kemal Aksoy olarak aynı forklift: kontrol listesi, teslim; sonra hasarlı iade (1,5 dk).
3. Amir: vardiya ekranı. Az önceki engel ve kullanım dışı FL-03 orada; TS-03 için kayıp kararı (1 dk).
4. Amir: hasar sicili, T-07 ve "neden kişiye göre sıralama yok?" (0,5 dk).
5. Yönetici: pano, kullanım oranı ve hangi kapı en çok engelliyor; QR etiketi sayfası (1 dk).

## 13. Değişiklik günlüğü

| Tarih | Sürüm | Ne |
| --- | --- | --- |
| 2027-01-01 | Yayınlanmadı | Telefonda açılış 5,1 → 2,8 sn: `<head>`'deki betikler `defer`, İngilizce katalog yalnız İngilizce açılışta (`web/i18n-yukle.js`, bkz. 9h). `tests/acilis.test.js` |
| 2027-01-01 | Yayınlanmadı | İade, ekranda görülen zimmete bağlı: amirin açık kalan formu, ekipman o arada el değiştirdiyse durur (409 `el_degisti`) ve şimdi kimin üzerinde olduğunu söyler; hasar yeni sahibin adına yazılmaz. Ekran `zimmet` numarasını gönderir; numarasız istek (eski ekran) eskisi gibi çalışır (`tests/iki-sekme.test.js`). |
| 2027-01-01 | Yayınlanmadı | Ortak bilgisayarda öteki sekmede hesap (demoda rol) değişince eski sekme iş yazmaz: yazma isteği sayfanın açıldığı hesabı `X-Hesap` başlığıyla taşır, oturum başkasınınsa 409 `hesap_degisti`; okuma yanıtı da oturumdaki kişiyi söyler, sekme yenilemeyi ister (başlıksız istek eskisi gibi). Kioskta sicil + PIN yazılan istek durmaz: kimliği PIN verir; sicilsiz istek durur. Ağ girişi ya da vekil 200 ile sayfa döndürünce "iade alındı" denmez, yazılan kalır (`tests/hesap-degisimi.test.js`, `tests/tarayici/duman_test.py`). |
| 2027-01-01 | Yayınlanmadı | Açık hasarı olan ekipman onarım olmadan uygun olmaz: durumu tek işlev yazar (`servis.js` `durumYaz`), kural yalnız araçta değil her türde işler. "Bulundu, hasarlı" iadesini alan amir ekipmanı kendisi geri açabiliyordu (hasar ile "bulundu" aynı anda yazılınca bildiren unutuluyordu); artık başka biri açar (`tests/acik-hasar.test.js`). |
| 2027-01-01 | Yayınlanmadı | Metin yerine dizi gönderilen ekipman kodu 5xx değil 404 "Ekipman kodu geçersiz" alır (ekrandan yapılamaz, yalnız elle yazılmış istek). `tests/kod-turu.test.js` |
| 2027-01-01 | Yayınlanmadı | Kullanıcı kararı: ekipman el değiştirdikten sonra bulunan hasar kişiye değil ekipmanın siciline yazılır. Ekipman sayfasında amir ve yönetici (`hasar_ekle` yetkisi) not ve isteğe bağlı fotoğrafla ekler; olay zimmete bağlanmaz (`olay.zimmet` boş), kaydı girenin adı yazar, önceki kullanan anılmaz. Hasarlı iadedeki kurallar aynen işler: kullanım dışı, araçta İSG onayı, kaydı giren geri açamaz. Hasar sicili, envanter, pano, CSV ve MCP sayılarına girer; fotoğrafı aynı saklama süresine uyar (`tests/sonradan-hasar.test.js`). |
| 2027-01-01 | Yayınlanmadı | Görünmez karakter zorunlu gerekçeyi doldurmaz: yapıştırılan sıfır genişlikli boşluk (U+200B) hasar, uygunsuzluk, durum değişikliği, kayıp ve belge iptali notunda 5 karakter sayılıyor, sicilde not boş görünüyordu. Ayrışık harf (Mac: ö = o + iki nokta) de iki karakter sayılmaz. Görünen metindeki birleştirici (emoji) olduğu gibi saklanır (`kurallar.js` `gorunen`, `tests/gorunmez-karakter.test.js`). |
| 2026-12-28 | 0.8.1 | Demo dosyası küçüldü: demo şeması (`SEMA_DEMO`) `zimmet_kisi` ve `zimmet_alis` dizinlerini kurmaz (~264 → ~224 KB); kurum dosyası bütün dizinlerle. Ortak yük testinde 1000 ziyaretçinin dosyaları 384 MB kaba sığmıyordu (komşu kipte iki kararlı durum). `tests/alan-bellek.test.js` |
| 2026-12-26 | 0.8.0 | Kip açıkça yazılır: `DEMO_MODE` yoksa sunucu başlamaz (varsayılan demo kaldırıldı); `npm run demo`; portföy sunucusunun kipi dağıtım dosyasında (bkz. 9g). |
| 2026-12-25 | 0.8.0 | Saha kararı: hasarlı forkliftin yeniden kullanımına İSG uzmanı karar verir. `isg` rolü ve `isg_onayi` yetkisi; `durumDegistir` kullanım dışı araçta başka role 403 `isg_onayi` döner (yönetici dahil). Rol kişi satırı görmez. Yan bulgu: kontrolde arızalı çıkan araç kayıp yazılıp "bulundu" denince arıza silinip uygun oluyordu; artık kullanım dışına döner. `tests/isg-onayi.test.js` |
| 2026-12-24 | 0.7.0 | Arayüz dosyaları (HTML, betik, stil) sunucudan sıkıştırılmış gider (189 → 55 KB) ve değişmediyse yeniden inmez (ETag, 304); kurumun ters vekilinde sıkıştırma kapalı olsa da telefonda ilk açılış uzamaz. API yanıtları bilerek sıkıştırılmaz (`server/statik.js`, `tests/statik.test.js`). |
| 2026-12-24 | 0.7.0 | Çift gönderilen teslim doğru yanıt alır; ZIM-07 telefonda üst bölüm; ZIM-09 README'de dil çelişkisi (bkz. 9f). |
| 2026-12-24 | 0.6.1 | DIY-02 türdeşi: istek ve giriş sınırı IPv6'da adres değil /64 bloğu başına sayılır; tek bağlantı adres değiştirerek sınırı aşamaz (`server/gercek-ip.js` → `sinirAnahtari`, `tests/gercek-ip.test.js`). |
| 2026-12-24 | 0.6.1 | ZIM-06: fotoğraf sınırı ağ başına 30 yerine cihaz ya da girişli kişi başına 60, kiosk toplamı 600 (§9e). ZIM-10: sekme adı sayfayı söyler. ZIM-08: örnek hasar notlarının İngilizcesi zaten eklenmişti (#70), her not artık testte. MCP talimatı kurumda kurgusal şirketi anlatmaz. |
| 2026-12-24 | 0.6.0 | ZIM-01: QR'da adres yazar ama okuyucu alanı yalnız çıplak kod bekliyordu, uygulamanın kendi etiketi sayımda "tanınmadı" oluyordu; `okunanKod` kodu adresten ayırır (klavye dili farklı okuyucuda da), kiosk sayfasına odakta duran okutma alanı eklendi. ZIM-03: kod kuralı tek yerde (`katalog.js → KOD_BICIMI`), 99 ekipman sınırı kalktı. ZIM-04: hasar sicili için `zimmet (ekipman, alis)` dizini. Vardiya saatleri ayarlanır oldu. Ders: testte elle yazılan "T-01" değil, etiketin gerçek içeriği okutulmalıydı. |
| 2026-12-24 | – | Portföy denetimi: geçerli belge en uzak bitişli değil, iptal edilmemiş son kayıttır; yönetici yanlış ya da geri alınmış belgeyi gerekçeyle iptal eder (kayıt silinmez, üzerindeki araç söylenir). Giriş kilidi hesap başına 10, ağ başına 100; ağ dolunca doğru parola girer (Kalkan ile aynı). |
| 2026-12-22 | – | Ortak çatının tarih, arayüz ve MCP parçaları bağlandı. Odaktaki sayı alanı tekerlekle değişmez; gün hesapları tek yerden gelir. |
| 2026-12-19 | 0.5.2 | Son karar (genel "kişi başı kilit" tam, Kalkan #40'taki gibi): kiosk ağ sınırı (`PIN_AG_SINIRI`, IP başına 15 dakikada 300 yanlış) dolunca doğru PIN yine geçer; yanlış PIN 429 `ag_kilitli` alır ve sicilin `pin_deneme` sayacına yazılır (5. yanlışta sicil kilidi sürer). Ağ sınırı denetimi artık PIN doğrulamasından sonra, yalnız yanlış PIN'de. `tests/son-kararlar-19.test.js` |
| 2026-12-19 | 0.5.1 | Ek karar: amir bir kişinin PIN kilidini günde en çok 2 kez açar (`AYARLAR.pinAmirGunluk`), üçüncüsü 403 `gunluk_sinir`, yönetici açar. Sayım denetim kaydından (`pin_kilit_acildi`, nesne = kişi, Türkiye günü `gunBasi`); yöneticinin açışı da sayılır, amir hakkı yeniden dolmaz. "Kilitle–aç" döngüsüyle PIN tahmini günde (2 + 1) × 5 = 15 denemeyle sınırlanır. `pinKilitleri` satırında `bugunAcilan`, amire `amirAcabilir`. `tests/ek-kararlar-19.test.js` |
| 2026-12-19 | 0.5.0 | Kullanıcı kararları: kiosk yanlış PIN sınırı IP başına 300 (`PIN_AG_SINIRI`), kilit sicil başına; kilitli sicil Vardiya ekranında (`pinKilitleri`, kişi satırı: amir kendi vardiyası) ve amir açar (`POST /api/pin-kilidi/<kişi>/ac`, denetim `pin_kilit_acildi`); amir Kalıcı zimmet ekranını salt okunur görür (kişi listesi ve boştaki tabletler yalnız yöneticiye); kişi adına hasarlı/eksik iadede ve kayıp kararında not ve fotoğraf zorunlu (`foto_gerekli`; demoda kayıp için "Boş dolap gözü" görseli), kişinin ekranında `adinaKapanan` (son 30 gün). `tests/kararlar-19.test.js` |
| 2026-12-18 | 0.4.0 | Ön test kararları: amir kişi satırlarını (belge, engel, eğitim şartı) yalnız kendi vardiyası için görür; hasarı bildiren ekipmanı geri açamaz; forklift ve reach truck için periyodik sağlık raporu (süre kurumun, `SAGLIK_RAPORU_AY`; kurumda geçiş süresi `SAGLIK_GECIS_GUN`, varsayılan 30 gün: başlangıç meta tablosunda `saglik_gecis_baslangic`, geçişte eksik/dolmuş rapor teslimi durdurmaz, uyarı verir, `tests/saglik-gecis.test.js`); vardiya dışı teslim işaretlenir; vardiya değişince araç zimmeti kontrol listesi bekler (`/api/liste`, `zimmet.liste_tarihi`); belgesi 7 gün içinde dolacak operatöre teslimde uyarı (`tests/kararlar.test.js`) |
| 2026-12-17 | 0.3.3 | Yöntem uygunluğu denetimi: meslek hastalığı sonrası işe dönüş ayrı eğitim şartı sebebi (yönetmelik m. 19, ikincil kaynaklara göre); `egitim_sarti` CHECK göçü (eski şartlar aynen); eğitim yönetmeliği hükümleri ÇSGB Uygulama Rehberi'yle doğrulandı (§8b) |
| 2026-12-02 | 0.3.0 | Kuruma hazır paket: OIDC (amir/yönetici), Excel'e aktarma, web kancası, yedek, sürüm geçişi testi, /healthz sürüm; yük testi ve alan kapatma hatası (§9c) |
| 2026-12-02 | 0.1.2 | Pilot çıkışı denetimi (§8): işlemden sonra ekipman kartı güncellenir; türe uygun hasar görselleri; rozet kontrastı AA; telefonda menü satır kırar; odaklanabilir tablolar; pilot bitiş ölçütleri (§9) |
| 2026-11-30 | 0.1.1 | Güncellik Radarı (§8b): periyodik kontrol raporu (İSG-KATİP, imza türü, rapor no; QR'da son rapor), işe dönüş eğitimi şartı (2. kapı), demo verisi sürüm 2; Node 26. 17 test + duman testi. |
| 2026-11-27 | 0.1.0 | V1: kiosk ve QR sayfası, dört kapılı teslim, durumuyla iade, kayıp şüphesi ve amir kararı, vardiya ekranı, envanter ve ekipman geçmişi, hasar sicili, belgeler, periyodik kontrol, kalıcı zimmet tutanağı, QR etiketleri, pano, denetim kaydı, demo alanları, kurum (kiosk kodu, sicil + PIN, kilit, amir/yönetici girişi), EXIF temizliği, MCP (7 araç). 15 test + duman testi. Kullanıcı gözüyle ilk tur (§8). |
| 02.12.2026 | 0.2.0 · Kıyas: dolap sayımı (eksik / iade alınmamış, geçmişe olay), forklift ve kemer kontrol listesi maddeleri, kemerde yetkili kişi muayenesi şartı; docs/KIYAS.md |
| 04.12.2026 | Ajan bulguları: Türkçe bağlantı iletisi (kuyruk tanımaya devam eder), telefonda taşma |
| 04.12.2026 | Kayıt numarası sayacı (`sonrakiId` tarama yerine `meta` sayacı; 50.000 kayıtta 11 ms → 0,06 ms) |
| 10 Aralık 2026 | Kurum kurulum belgesine biyometri sorusu ve cevabı (KVKK 2026/921, [doğrulanacak]); bkz. 8b |
| 9 Aralık 2026 | İngilizce sürüm anahtar tabanlı çeviriye geçti (`__()` + katalog, sunucuda istek dili, yazma Türkçe, notlar çevrilmez); bkz. 9d |
| 17 Aralık 2026 | Çok gözlü tarama düzeltmeleri: uygunsuz ve eski tarihli periyodik kontrol, kalıcı zimmette teslim notu, kayıp ile iadenin ayrılması, tek durum sözlüğü (ekran = CSV = MCP), takvim günü hesabı, sayım, iade tutanağı, telefonda kart tablo; örnek veri sürüm 3; ekran testleri CI'da |
| 17 Aralık 2026 | Kör test düzeltmeleri: kişide tek sürülen araç (3. kapı); demoda kişi listesi kalktı, sicil + PIN istenir, kimse başkası adına işlem yapamaz |

## Bozma testi (31 Aralık 2026)

Testlerin yeşil olması, kuralın korunduğunu göstermez. Bozma testi `tests/bozma.json`'daki 50 iş kuralını kodda tek tek bilerek bozar; testler
kırmızı olmazsa o kural korumasızdır. İlk koşuda 15 kural korumasız çıktı, testleri `tests/kural-sinirlari.test.js` dosyasında. Uygulama kodunda hata çıkmadı.

- Her hafta koşar (`.github/workflows/bozma.yml`); kural listesi değişince PR'da da koşar. Kod değişip listedeki satır uymaz olursa PR'da uyarır.
- Yeni bir iş kuralı eklenince listeye satırı da eklenir. Araç ve yazım: [araclar/bozma](https://github.com/ysfdurak/ysfdurak.com/blob/main/araclar/bozma/README.md).
