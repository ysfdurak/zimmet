# Zimmet: Claude oturumları için

Paylaşılan depo ekipmanının vardiyalık teslimi ve iadesi, belge ve periyodik kontrol, kayıp ve hasar. Node 22.13+, SQLite, derlemesiz arayüz.

## Komutlar
```bash
npm ci
npm test                             # yaklaşık 1,5 dakika
npm run start:dev                    # demo kipi, http://localhost:8080
npm start                            # kip (DEMO_MODE) yazılmadıysa bilerek başlamaz
python3 tools/i18n/i18n_kontrol.py   # arayüz metni değiştiyse
```

## Bozulmayacak üç kural
1. **Uygun olmayan ekipman kimseye teslim edilmez.** Kayıp, uygunsuz, kontrolü hiç yapılmamış ya da kontrolde "hayır" denmiş ekipman verilmez, hiçbir ekranda boşta görünmez.
2. **Belgesi geçersiz kişiye araç verilmez.** Operatör belgesi, sağlık raporu ve işe dönüş eğitimi teslimden önce bakılır; belge son gününde geçerlidir.
3. **Hasarı bildiren ya da "hayır" diyen kişi ekipmanı kendisi geri açamaz.** Kullanım dışı aracı İSG uzmanı açar.

Kuralların tam listesi ve onları yakalayan testler: `tests/bozma.json`.

## Kod nerede
- `src/cekirdek/kurallar.js` teslim kapıları ve süreler; `server/servis.js` yetki ve kayıt; `web/` arayüz.
- Kapıların sırası bilinçlidir: ekipman, belge, aynı tür ya da ikinci araç, kontrol listesi. Sırayı değiştirme.
- Telefonda iki kez basılan işlem ikinci kayıt açmamalı; yeni yazma ucunda aynı korumayı kur (`server/servis.js`, tekrar denetimi).

## Çalışma düzeni
- Yanıtlar, arayüz metni ve belgeler Türkçe. İşe başlarken hata defterinde bu projeyi ara:
  `ysfdurak.com` deposunda `grep -rn -i "Zimmet" docs/ogrenme/kitapcik/hata-defteri*`.
- Acil olmayan değişiklik projenin tek taslak "Sıradaki sürüm" PR'ında birikir. Birleştirmek canlıya almaktır: kullanıcı onayı gerekir.
- PR açma, bekleme ve birleştirme: `ysfdurak.com/araclar/claude/pr.sh`. Kırmızı kontrol atlanmaz.
- Kural değiştiren kod aynı PR'da `tests/bozma.json` satırını ve onu yakalayan testi de getirir.
- Kod değişince `docs/PROJE.md` aynı PR'da güncellenir. Ayrıntı orada; buraya yalnız her işte gereken yazılır.
