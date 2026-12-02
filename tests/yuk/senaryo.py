"""Zimmet yük senaryosu: vardiya başı ve sonundaki kiosk yoğunluğu.

Ağırlıklar (alan uzmanı gözüyle): çalışanlar kioskta ekipman alır, kontrol listesini cevaplar, iade eder;
vardiya amiri sahadakilere ve hasar siciline bakar, dolap sayımı yapar; yönetici panoya arada bir bakar.
Çalıştırma: python ../ysfdurak.com/sablonlar/kurum-paketi/yuk/tarayici.py --senaryo tests/yuk/senaryo.py ...
"""
import random

ROLLER = {"calisan": 8, "amir": 2, "yonetici": 1}
ROL_EKRAN = {"calisan": 800, "amir": 390}  # kiosk tableti, amirin telefonu
ANA = {"calisan": "#/kiosk", "amir": "#/vardiya", "yonetici": "#/pano"}
KART = {"calisan": "Çalışan (kiosk)", "amir": "Vardiya amiri", "yonetici": "Depo yöneticisi"}
ADRES = {}


def basla(sayfa, adres, rol):
    ADRES[id(sayfa)] = adres
    sayfa.goto(adres)
    sayfa.click("text=Deneme alanını aç")
    sayfa.wait_for_selector("button.rol-karti")
    sayfa.locator("button.rol-karti").filter(has_text=KART[rol]).first.click()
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
    git(sayfa, "#/kiosk", "a.ekipman-kutu")
    bos = sayfa.locator("a.ekipman-kutu:not(.kotu):not(.dolu):not(.sende)")
    if not bos.count():
        return
    kutu = bos.nth(random.randrange(bos.count()))
    kod = kutu.locator("b").inner_text()
    kutu.click()
    sayfa.wait_for_selector(".ekipman-bas")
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
    git(sayfa, f"#/e/{kod}", f"button:has-text('{kod} iade et')")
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
    git(sayfa, "#/sayim", ".liste.sayim input[type=checkbox]")
    for k in sayfa.query_selector_all(".liste.sayim li:not(:has(.rozet)) input[type=checkbox]"):
        k.check()
    sayfa.click("button:has-text('Sayımı kaydet')")
    sayfa.wait_for_selector("text=Sayım kaydedildi")


def pano(sayfa):
    git(sayfa, "#/pano")


def belgeler(sayfa):
    git(sayfa, "#/belgeler")


ADIMLAR = {
    "calisan": [("al_iade", al_iade), ("al_iade", al_iade), ("uzerimdekiler", uzerimdekiler)],
    "amir": [("vardiya", vardiya), ("envanter", envanter), ("hasar", hasar), ("sayim", sayim)],
    "yonetici": [("pano", pano), ("envanter", envanter), ("belgeler", belgeler)],
}
