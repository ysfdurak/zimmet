# Kıyas: varlık takip yazılımları ve iş güvenliği kaynaklarıyla (Aralık 2026)

Sorgu Haritası'ndaki yöntem: rakiplerin sunucusuz yapılabilen özelliklerinden işe yarayanı ekle; sahaya dair
sayıları ve kuralları yayımlanmış kaynakla karşılaştır.

## 1. Rakiplerle özellik kıyası

Kaynaklar: Snipe-IT özellik sayfası ve belgeleri (açık kaynak varlık takibi), Asset Panda ve Reftab tanıtımları.

| Özellik | Rakiplerde | Zimmet | Karar |
|---|---|---|---|
| QR etiket, okutunca ekipman sayfası | Hepsinde | Var | — |
| Teslim / iade, kim ne zaman | Hepsinde | Var, dört kapıyla (uygunluk, belge, aynı türden açık zimmet ya da ikinci araç, kontrol listesi) | Rakiplerde kapı yok: Zimmet'in farkı |
| Kabul ve imza (EULA) | Snipe-IT: teslimde kabul ve imza | Kalıcı zimmette yazdırılabilir tutanak | Var (kalıcı zimmet için) |
| Beklenen iade tarihi ve hatırlatma | Snipe-IT | 12 saat kuralıyla "kayıp şüphesi" | Var (vardiyalık ekipman için daha uygun) |
| **Sayım (audit)** | Snipe-IT: sonraki sayım tarihi, geciken sayım uyarısı; Asset Panda: sayım | Yoktu | **Eklendi (0.2.0): dolap sayımı** |
| Rezervasyon, istenebilir ekipman | Snipe-IT, Reftab | Yok | Kapsam dışı: vardiyalık ekipman sırayla değil anında alınır |
| Bakım kaydı ve maliyet | Snipe-IT | Hasar sicili var, maliyet yok | Sonraki adım değil (Nabız'ın işi) |

### Dolap sayımı nasıl çalışır?

Defterle tutulan depoda telsizin kaybolduğu vardiya sonradan bulunamaz; sistem "dolapta olmalı" der ama kimse bakmaz.

```
Amir → Vardiya ekranı → "Dolap sayımı" → bölge seçer (Ekipman dolabı, Şarj alanı, İSG dolabı)
  → her ekipmanı okutur ya da kodunu yazar (kör sayım, liste gösterilmez) → "Sayımı kaydet"
Zimmet karşılaştırır:
  beklenen = bölgedeki ekipman − kimsede olan − kullanım dışı (onarımda olabilir)
  eksik    = beklenen ama işaretlenmemiş   → "aranacak"; son iade eden ve saati yazılır
  fazla    = birinin üzerinde görünüp yerinde duran → "iade alınmamış"; "Adına iade al" düğmesi
Her eksik ve fazla, ekipmanın geçmişine olay olarak yazılır; sayım denetim kaydına girer.
```

Sayım kimseyi suçlamaz ("kaybetti" demez); kayıp kararı ayrıdır ve amirindir. Kalıcı zimmetli tabletler sayıma
girmez.

Kanıt: `tests/api.test.js` → "dolap sayımı …" (çalışan yapamaz; eksik ve fazla doğru; geçmişe yazılır),
`tests/kurallar.test.js` → "sayım karşılaştırması" (kullanım dışı eksik sayılmaz), duman testinde sayım adımı,
axe 0 ihlal (1350 ve 390 px).

## 2. Kontrol listesi ve kurallar: iş güvenliği kaynaklarıyla

| Konu | Kaynak | Önce | Şimdi |
|---|---|---|---|
| Forklift günlük kontrol | ÇSGB, *Forkliftlerle Güvenli Çalışma Rehberi* | Fren, korna, çatal-zincir, akü, lastik | + hidrolik hortum ve silindirde kaçak, + operatör emniyet kemeri |
| Reach truck | aynı | Fren, korna, direk-çatal, akü | + hidrolik kaçak |
| Emniyet kemeri kullanım öncesi | EN 365; üretici talimatları (Petzl, 3M, CMC) | Dikiş, toka, lanyard | + düşüş göstergesi açılmamış (kemer bir düşüşü tutmadı) |
| Kullanım dışı kemerin geri açılması | EN 365: kullanımdan çekilen ekipman, yetkili kişi yazılı onay vermeden yeniden kullanılmaz | Amir gerekçeyle açabiliyordu | "Yetkili kişi muayene etti ve yazılı onay verdi" işareti zorunlu; olay geçmişine yazılır |
| Kemerin periyodik muayenesi | EN 365: en az 12 ayda bir | 12 ay | Aynı (doğrulandı) |
| Forklift periyodik kontrol | İş Ekipmanları Yönetmeliği Ek-III, istif makineleri: en çok 1 yıl | 12 ay | Aynı (doğrulandı) |

"Hayır" denen her madde ekipmanı durdurur (mevcut kural), yani düşüş göstergesi açılmış kemer teslim edilmez ve
kullanım dışına geçer.

### Mevzuat notu (23 Aralık 2025 değişikliği)

Yalnız Ek-III tablolarındaki ekipman periyodik kontrole tabidir; kontrol İSG-KATİP'te sözleşmeli yetkili kişilerce
yapılır. Zimmet'te uygun periyodik kontrol raporu zaten İSG-KATİP sözleşmesi işaretlenmeden kabul edilmiyor. Ek-III'ün
yenilenen tablolarında akülü transpaletin "istif makinesi" olarak periyodik kontrole tabi olup olmadığı uzmanla teyit
edilmeli (Zimmet'te şu an periyot yok).

## 3. Ders

Bir rakip özelliğini kopyalamak yerine sahadaki soruna çevirmek gerekir: Snipe-IT'nin "audit"i yıllık BT envanteri
içindir; depoda karşılığı vardiya sonunda telsiz dolabına bakmaktır. Aynı şekilde "kullanım dışı" ekipmanın yerinde
olmaması sayım hatası değildir, onarımdadır; bunu ilk ekran görüntüsünde alan gözü yakaladı (FL-07 "aranacak"
çıkıyordu).
