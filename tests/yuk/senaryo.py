"""Zimmet yük senaryosu: vardiya başı ve sonundaki kiosk yoğunluğu.

Ağırlıklar (alan uzmanı gözüyle): çalışanlar kioskta ekipman alır, kontrol listesini cevaplar, iade eder;
vardiya amiri sahadakilere ve hasar siciline bakar, dolap sayımı yapar; İSG uzmanı onayını bekleyen araçlara,
envantere ve hasar siciline bakar (0.8.0: kullanım dışı aracı yalnız o açar); yönetici panoya arada bir bakar.
Çalıştırma: python ../ysfdurak.com/sablonlar/kurum-paketi/yuk/tarayici.py --senaryo tests/yuk/senaryo.py ...
Kurum kipi (tek veritabanı, her teslim ve iadede sicil + PIN): YUK_KURUM_PAROLA, YUK_KIOSK_KODU ve YUK_PIN verilirse
çalışan kiosku QR bağlantısıyla (?k=) açar, rastgele bir sicille (20001-21000) PIN girer; amir, İSG uzmanı ve yönetici
yuk-<rol>@firma.test ile giriş yapar (hesaplar ve PIN'ler: tools/yuk-kurum-tohum.mjs).
"""
import os
import random

ROLLER = {"calisan": 8, "amir": 2, "isg": 1, "yonetici": 1}
ROL_EKRAN = {"calisan": 800, "amir": 390}  # kiosk tableti, amirin telefonu
ANA = {"calisan": "#/kiosk", "amir": "#/vardiya", "isg": "#/onay", "yonetici": "#/pano"}
KART = {"calisan": "Çalışan (kiosk)", "amir": "Vardiya amiri", "isg": "İSG uzmanı", "yonetici": "Depo yöneticisi"}
ADRES = {}
KURUM_PAROLA = os.environ.get("YUK_KURUM_PAROLA")
KIOSK = os.environ.get("YUK_KIOSK_KODU")
PIN = os.environ.get("YUK_PIN")
SICIL = {}


def kimlik_gir(sayfa):
    """Kurumda her teslim ve iadede: sicil + PIN (ortak tablette önceki kişinin oturumu açık kalmasın)."""
    if not KURUM_PAROLA:  # demo: örnek çalışanın kimliği tek dokunuşla dolar (amir kendi adına boş bırakır)
        ornek = sayfa.locator(".ornek-kimlik button")
        if ornek.count():
            ornek.first.click()
        return
    satir = sayfa.locator(".pin-satir").first
    if satir.count():
        satir.locator("input:not(.pin)").fill(SICIL[id(sayfa)])
        satir.locator("input.pin").fill(PIN)


def basla(sayfa, adres, rol):
    ADRES[id(sayfa)] = adres
    if KURUM_PAROLA:
        if rol == "calisan":
            SICIL[id(sayfa)] = str(random.randint(20001, 21000))
            sayfa.goto(adres + f"#/kiosk?k={KIOSK}")
            sayfa.wait_for_selector("a.ekipman-kutu")
            return
        sayfa.goto(adres)
        sayfa.fill("input[type=email]", f"yuk-{rol}@firma.test")
        sayfa.fill("input[type=password]", KURUM_PAROLA)
        sayfa.get_by_role("button", name="Giriş yap").click()
        sayfa.wait_for_url("**" + ANA[rol])
        sayfa.wait_for_selector("main h1")
        return
    sayfa.goto(adres)
    sayfa.click("text=Deneme alanını aç")
    sayfa.wait_for_selector("button.rol-karti")
    # Kart başlığıyla tam eşleşme: "İSG uzmanı" amir kartının açıklamasında da geçer ("araçları İSG uzmanı açar");
    # içerik süzgeci ilk eşleşen amir kartına tıklıyor, İSG rolü hiç açılmıyordu (26 Aralık 2026).
    kartlar = sayfa.locator("button.rol-karti")
    sira = next(n for n, t in enumerate(kartlar.all_inner_texts()) if t.strip().split("\n")[0].strip() == KART[rol])
    kartlar.nth(sira).click()
    sayfa.wait_for_url("**" + ANA[rol])  # rol kartları sayfasında da başlık var: rolün sayfası açılana kadar bekle
    sayfa.wait_for_selector("main h1")


def git(sayfa, yol, bekle="main h1"):
    hedef = ADRES[id(sayfa)] + yol
    if sayfa.url == hedef:  # aynı #/adrese goto hashchange doğurmaz
        sayfa.reload()
    else:
        sayfa.goto(hedef)
    sayfa.wait_for_selector(bekle)


def al_iade(sayfa):
    git(sayfa, f"#/kiosk?k={KIOSK}" if KURUM_PAROLA else "#/kiosk", "a.ekipman-kutu")
    bos = sayfa.locator("a.ekipman-kutu:not(.kotu):not(.dolu):not(.sende)")
    if not bos.count():
        return
    kutu = bos.nth(random.randrange(bos.count()))
    kod = kutu.locator("b").inner_text()
    kutu.click()
    sayfa.wait_for_selector(".ekipman-bas")
    kimlik_gir(sayfa)
    al = sayfa.locator(f"button:has-text('{kod} teslim al')")
    if not al.count():  # belge eksik ya da başka engel: ekranda nedeni yazar, kullanıcı geri döner
        return
    al.click()
    # Ön kapılar (ekipman uygun, belge, aynı türden üzerinde yok) geçmezse sonuç hemen gelir: gerçek bir ret.
    sayfa.wait_for_selector(".evet-hayir, .buyuk-sonuc, form button[type=submit]")
    if sayfa.locator(".buyuk-sonuc").count():
        return
    for b in sayfa.query_selector_all(".evet-hayir .evet"):
        b.click()
    sayfa.click("form button[type=submit]")
    sayfa.wait_for_selector(".buyuk-sonuc")
    if sayfa.locator(".buyuk-sonuc.kotu").count():
        return
    git(sayfa, f"#/e/{kod}" + (f"?k={KIOSK}" if KURUM_PAROLA else ""), f"button:has-text('{kod} iade et')")
    kimlik_gir(sayfa)
    sayfa.click(f"button:has-text('{kod} iade et')")
    sayfa.wait_for_selector(".buyuk-sonuc")


def uzerimdekiler(sayfa):
    git(sayfa, "#/benim")


def vardiya(sayfa):
    git(sayfa, "#/vardiya")


def envanter(sayfa):
    git(sayfa, "#/envanter")


def hasar(sayfa):
    git(sayfa, "#/hasar")


def sayim(sayfa):
    """Kör sayım (20 Aralık 2026): liste gösterilmez; amir dolaptaki her ekipmanı okutur (okuyucu kodu yazıp Enter'a basar).
    Hangi kodların dolapta olduğunu senaryo sunucudan alır (sahada amir dolaba bakar)."""
    git(sayfa, "#/sayim", "input.okut")
    kodlar = sayfa.evaluate("async () => (await (await fetch('api/sayim')).json()).bolgeler[0].ekipmanlar"
                            ".filter(e => !e.kimde && ['uygun'].includes(e.durum)).map(e => e.kod)")
    for kod in kodlar:
        sayfa.fill("input.okut", kod)
        sayfa.press("input.okut", "Enter")
    sayfa.click("button:has-text('Sayımı kaydet')")
    sayfa.wait_for_selector("text=Sayım kaydedildi")


def onay(sayfa):
    """İSG uzmanının ana ekranı: onayını bekleyen araçlar (kullanım dışı forklift, reach truck, transpalet)."""
    git(sayfa, "#/onay")


def pano(sayfa):
    git(sayfa, "#/pano")


def belgeler(sayfa):
    git(sayfa, "#/belgeler")


ADIMLAR = {
    "calisan": [("al_iade", al_iade), ("al_iade", al_iade), ("uzerimdekiler", uzerimdekiler)],
    "amir": [("vardiya", vardiya), ("envanter", envanter), ("hasar", hasar), ("sayim", sayim)],
    "isg": [("onay", onay), ("envanter", envanter), ("hasar", hasar)],
    "yonetici": [("pano", pano), ("envanter", envanter), ("belgeler", belgeler)],
}
