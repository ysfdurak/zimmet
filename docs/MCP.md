# Zimmet MCP kapısı

Zimmet'in okuma işleri Claude gibi MCP istemcilerine `/mcp` adresinden açılır. Araçların hepsi **salt okumadır**: teslim ve iade çalışanın kendi sicil + PIN'iyle, kayıp kararı ve geri açma amirin arayüzünden yapılır. Bir yapay zekâ asistanı kimsenin adına ekipman alamaz.

Demoda araçlar her gün yeniden üretilen ortak vitrin alanını okur (sentetik). Talimat metni asistandan kişileri hasara göre sıralamamasını ister; hasar sicili ekipman bazındadır.

## Bağlantı

`.env`: `MCP_ENABLED=true` ve `MCP_ANAHTARLARI=<kişi kodu>=<openssl rand -hex 32>`.

**Anahtar kişiye bağlıdır.** Araçlar anahtar sahibinin rolüyle ve kapsamıyla okur, arayüzdeki kuralın aynısı: amir yalnız kendi vardiyasının kişilerini ve zimmetlerini, yönetici hepsini görür. Çalışan rolündeki kişiye bağlı anahtar 403 alır. Kişi pasifleşince anahtarı da çalışmaz. Kurum kurulumunda kişiye bağlı olmayan anahtarla sunucu başlamaz; demoda bağsız anahtar vitrin verisini yönetici gözüyle okur. (19 Aralık 2026 MCP turu: önceden MCP her zaman yönetici kapsamındaydı, amir arayüzde 5 kişi görürken MCP'de 14 kişi görüyordu.)

- Claude (özel bağlayıcı): adres `https://zimmet.ysfdurak.com/mcp/<anahtar>`
- Başlıkla: `Authorization: Bearer <anahtar>` ve adres `https://zimmet.ysfdurak.com/mcp`

## Araçlar

| Araç | Ne döner |
| --- | --- |
| `vardiya_durumu` | Açık zimmetler (bu vardiya, önceki, kayıp şüphesi), son 24 saat engeller, kullanım dışı, belge ve kontrol uyarıları |
| `envanter` | Bütün ekipman: durum, kimde, kontrol, 60 günlük hasar (isteğe bağlı tür süzgeci) |
| `ekipman_gecmisi` | Tek ekipmanın son 40 hareketi, olayları, 30 günlük kullanım oranı |
| `hasar_sicili` | Son 60 günde hasarlı/eksik dönen ya da sonradan hasarı bulunan ekipman ve oranı |
| `belge_durumu` | Çalışanların belgeleri: geçerli, yaklaşıyor, doldu (isteğe bağlı yalnız sorunlular) |
| `teslim_kontrolu` | "Bu kişi bu ekipmanı alabilir mi?" İlk üç kapı; hiçbir şey yazmaz |
| `pano_ozeti` | Son 30 gün: teslim, engeller (kapıya göre), hasar, kayıp, kullanım oranı, haftalık eğilim |

## Örnek sorular

- "Şu an iade edilmemiş ve 12 saati geçen ekipman var mı?"
- "Volkan Şen FL-03'ü alabilir mi, alamıyorsa neden?"
- "Önümüzdeki 30 günde belgesi dolacak operatörler kimler?"
- "T-07'yi yenilemeli miyiz? Hasar geçmişi ne diyor?"
- "Reach truck'lar ne kadar kullanılıyor; sayı fazla mı?"
