"""Tarayıcı duman testi: demo alanı açılır, üç rolün ana sayfaları dolar, kioskta bir teslim ve iade yapılır;
CSP ihlali, konsol hatası ve yatay taşma yok. Ekran görüntüleri docs/ekranlar/'a.
Kullanım: python3 tests/tarayici/duman_test.py [chrome-yolu] [adres]   (sunucu önceden çalışıyor olmalı: npm run start:dev)"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

chrome = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] else None
adres = (sys.argv[2] if len(sys.argv) > 2 else "http://localhost:8080/").rstrip("/") + "/"
cikti = Path(__file__).resolve().parents[2] / "docs" / "ekranlar"
cikti.mkdir(parents=True, exist_ok=True)
SAYFALAR = [("calisan", "#/kiosk", "Ekipman al"), ("calisan", "#/benim", "Üzerimdekiler"), ("amir", "#/vardiya", "Vardiya"), ("amir", "#/envanter", "Envanter"),
            ("amir", "#/hasar", "Hasar sicili"), ("amir", "#/ekipman/T-07", "T-07"), ("amir", "#/sayim", "Dolap sayımı"), ("isg", "#/onay", "Araç onayı"), ("yonetici", "#/pano", "Pano"), ("yonetici", "#/belgeler", "Yetki belgeleri")]

import json as _json
import re as _re
_KOK = Path(__file__).resolve().parents[2]
_KAT = (_KOK / "web" / "i18n-en.js").read_text(encoding="utf-8")
_KAT = _json.loads(_KAT[_KAT.index("{"):_KAT.rindex("}") + 1])
_AD = r"[A-ZÇĞİÖŞÜ][a-zçğıöşü]+"
# İzinli: i18n.json turkce_izin ve örnek verideki "Ad Soyad" değerlerinden katalogda karşılığı olmayanlar (kişi adları)
IZINLI = sorted(set(_json.loads((_KOK / "i18n.json").read_text(encoding="utf-8")).get("turkce_izin", []))
                | {x for f in ("katalog.js", "uretici.js")
                   for tam in _re.findall(rf"'({_AD} {_AD})'", (_KOK / "src" / "cekirdek" / f).read_text(encoding="utf-8"))
                   if tam not in _KAT for x in (tam, *tam.split())}, key=len, reverse=True)
# Örnek kişiler ortak evrenden gelir (sablonlar/evren): adları ve ad parçaları özel addır, çevrilmez.
IZINLI = sorted(set(IZINLI) | {x for k in _json.loads((_KOK / "src/evren/evren.json").read_text(encoding="utf-8"))["kisiler"]
                               for x in (k["ad"], *k["ad"].split())}, key=len, reverse=True)
GORUNEN_JS = """(izin) => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { if (n.parentElement.closest('[translate=no], script, style, textarea, .gizli')) continue;
    let t = n.textContent; for (const k of izin) t = t.split(k).join(''); if (/[çğıöşüÇĞİÖŞÜ]/.test(t)) out.push(n.textContent.trim().slice(0, 120)); }
  return out; }"""

with sync_playwright() as p:
    tarayici = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
    hatalar = []
    for ad, boyut, koyu in [("masaustu", {"width": 1350, "height": 900}, False), ("koyu", {"width": 1350, "height": 900}, True), ("telefon", {"width": 390, "height": 844}, False)]:
        sayfa = tarayici.new_context(viewport=boyut, color_scheme="dark" if koyu else "light").new_page()
        sayfa.on("console", lambda m, ad=ad: hatalar.append(f"{ad}: {m.text}") if m.type in ("error", "warning") else None)
        sayfa.on("pageerror", lambda e, ad=ad: hatalar.append(f"{ad}: {e}"))
        sayfa.goto(adres)
        sayfa.click("text=Deneme alanını aç")
        sayfa.wait_for_selector("button.rol-karti")
        for rol, yol, baslik in SAYFALAR:
            sayfa.evaluate("r => fetch('api/rol', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({rol: r})})", rol)
            sayfa.goto(adres + yol)
            sayfa.reload()
            sayfa.wait_for_selector("main h1, main .kod")
            ilk = (sayfa.query_selector("main h1") or sayfa.query_selector("main .kod")).inner_text()
            assert baslik in ilk, f"{ad}{yol}: başlık yok ({ilk})"
            sayfa.wait_for_function("b => document.title.includes(b) && document.title.endsWith(' · Zimmet')", arg=baslik, timeout=5000)  # sekme adı sayfayı söyler (ZIM-10)
            assert sayfa.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, f"{ad}{yol}: yatay taşma"
            # Denetim 2026-12-02: menünün her kalemi ekranda görünür; yana kayan tablolar klavyeyle odaklanabilir
            gizli = sayfa.evaluate("[...document.querySelectorAll('#menu a')].filter(a => a.getBoundingClientRect().right > innerWidth + 1).map(a => a.innerText)")
            assert not gizli, f"{ad}{yol}: ekran dışında kalan menü kalemi: {gizli}"
            assert sayfa.evaluate("[...document.querySelectorAll('.tablo-sar')].every(t => t.tabIndex === 0)"), f"{ad}{yol}: odaklanamayan kaydırmalı tablo"
            sayfa.screenshot(path=str(cikti / f"{yol.strip('#/').replace('/', '-')}-{ad}.png"), full_page=False)
        # "İçeriğe geç" (31 Aralık 2026): klavyeyle basınca açık ekrandan ana sayfaya dönülüyordu.
        onceki = (sayfa.url, sayfa.locator("main h1").first.inner_text())
        sayfa.locator("a.atla").focus()
        sayfa.keyboard.press("Enter")
        sayfa.wait_for_timeout(500)
        assert (sayfa.url, sayfa.locator("main h1").first.inner_text()) == onceki, f"{ad}: İçeriğe geç ekrandan çıkardı: {sayfa.url}"
        assert sayfa.evaluate("document.activeElement.id") == "icerik", f"{ad}: İçeriğe geç odağı taşımadı"
        # Kıyas (Aralık 2026): dolap sayımı, kör sayım (20 Aralık 2026). Biri okutulmaz → "aranacak" listesinde çıkar
        sayfa.evaluate("() => fetch('api/rol', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({rol: 'amir'})})")
        sayfa.goto(adres + "#/sayim")
        sayfa.reload()
        sayfa.wait_for_selector("input.okut")
        assert sayfa.locator(".liste.sayim input[type=checkbox]").count() == 0, f"{ad}: kör sayımda liste görünüyor"
        kodlar = sayfa.evaluate("async () => (await (await fetch('api/sayim')).json()).bolgeler[0].ekipmanlar"
                                ".filter(e => !e.kimde && e.durum === 'uygun').map(e => e.kod)")
        for kod in kodlar[1:]:
            sayfa.fill("input.okut", kod)
            sayfa.press("input.okut", "Enter")
        sayfa.click("button:has-text('Sayımı kaydet')")
        sayfa.wait_for_selector("text=Yerinde değil (aranacak)")
        if ad == "masaustu":
            sayfa.screenshot(path=str(cikti / "sayim-masaustu.png"), full_page=True)
        # Kiosk: Kemal FL-03'ü alır, sağlam iade eder
        sayfa.evaluate("() => fetch('api/rol', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({rol: 'calisan'})})")
        sayfa.goto(adres + "#/e/FL-03")
        sayfa.reload()
        # Kör test 2026-12-17: kişi listesi yok, kimlik boş gelir (kimliksiz isteğin reddi tests/api.test.js'te)
        assert sayfa.locator("main select").count() == 0, f"{ad}: kioskta kişi listesi"
        assert sayfa.input_value(".pin-satir input.pin") == "", f"{ad}: kimlik dolu geldi"
        sayfa.click("button.cip:has-text('Kemal Aksoy')")
        sayfa.click("text=FL-03 teslim al")
        sayfa.wait_for_selector(".evet-hayir")
        for b in sayfa.query_selector_all(".evet-hayir .evet"):
            b.click()
        sayfa.screenshot(path=str(cikti / f"kontrol-listesi-{ad}.png"), full_page=True)
        sayfa.click("form button[type=submit]")
        sayfa.wait_for_selector(".buyuk-sonuc.iyi")
        # Denetim 2026-12-02: işlemden sonra baştaki ekipman kartı da güncellenir (önce "Boşta" kalıyordu)
        sayfa.wait_for_function("document.querySelector('.ekipman-bas').innerText.includes('Zimmetli')", timeout=5000)
        sayfa.reload()
        sayfa.wait_for_selector("button:has-text('FL-03 iade et')")
        # Hasarlı iade: forklift için yalnız ona uygun örnek görseller çıkar (önce terminal ekranı ve telsiz anteni çıkıyordu)
        sayfa.click(".cipler button[data-k=hasarli]")
        sahneler = sayfa.eval_on_selector_all(".sahne-sec button span", "els => els.map(e => e.innerText)")
        assert sahneler and not any("terminal" in s.lower() or "telsiz" in s.lower() for s in sahneler), f"{ad}: forklift için ilgisiz görsel: {sahneler}"
        assert any("çatal" in s.lower() for s in sahneler), f"{ad}: forklift hasar görseli yok: {sahneler}"
        # Hasar seçicisinde "Sağlam ekipman" görseli (onay işaretli) seçili gibi görünüyordu (ön test 18 Aralık 2026)
        assert not any("sağlam" in s.lower() for s in sahneler), f"{ad}: hasar fotoğrafında sağlam görseli: {sahneler}"
        sayfa.fill("form textarea", "Sol çatal ucunda çatlak")
        sayfa.click(".sahne-sec button:has-text('Çatalda çatlak')")
        sayfa.click("button.cip:has-text('Kemal Aksoy')")
        sayfa.click("button:has-text('FL-03 iade et')")
        sayfa.wait_for_selector(".buyuk-sonuc.kotu")
        sayfa.wait_for_function("document.querySelector('.ekipman-bas').innerText.includes('Kullanım dışı')", timeout=5000)
        sayfa.close()
    # Amirin iade formu açıkken ekipman el değiştirir (1 Ocak 2027): hasar yeni sahibin adına yazılmaz, yazılan not formda kalır
    sayfa = tarayici.new_context(viewport={"width": 1350, "height": 900}).new_page()
    sayfa.goto(adres)
    sayfa.click("text=Deneme alanını aç")
    sayfa.wait_for_selector("button.rol-karti")
    ISTEK = "async ([y, g]) => { const r = await fetch('api/' + y, g ? {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(g)} : undefined); return r.json(); }"
    istek = lambda y, g=None: sayfa.evaluate(ISTEK, [y, g])
    istek("rol", {"rol": "yonetici"})
    kimler = {k["ad"]: {"sicil": k["sicil"], "pin": k["pin"]} for k in istek("katalog")["demoKimlikler"]}
    e = next(e for e in istek("kiosk")["ekipmanlar"] if not e["kimde"] and e["gorunen"] == "bosta" and e["tur"] == "terminal")
    alanlar_ = []
    for ad, kim in kimler.items():   # o an elinde terminal olmayan iki kişi
        r = istek("teslim", {**kim, "ekipman": e["kod"], "cevaplar": {m: True for m in e["liste"]}})
        if r.get("tamam"):
            alanlar_.append(ad)
            assert istek("iade", {**kim, "ekipman": e["kod"], "durum": "saglam"})["tamam"]
    ilk, sonra = alanlar_[:2]
    al = lambda ad: istek("teslim", {**kimler[ad], "ekipman": e["kod"], "cevaplar": {m: True for m in e["liste"]}})
    assert al(ilk)["tamam"]
    istek("rol", {"rol": "amir"})
    sayfa.goto(adres + f"#/e/{e['kod']}?adina=1")
    sayfa.reload()
    sayfa.wait_for_selector(f"text={ilk} adına iade alıyorsun")
    assert istek("iade", {**kimler[ilk], "ekipman": e["kod"], "durum": "saglam"})["tamam"] and al(sonra)["tamam"]
    sayfa.click(".cipler button[data-k=hasarli]")
    sayfa.fill("form textarea", "Ekran köşesi çatlak")
    sayfa.locator(".sahne-sec button").first.click()
    sayfa.click(f"button:has-text('{e['kod']} iade et')")
    sayfa.wait_for_selector(f"text=şimdi {sonra} üzerinde")
    assert sayfa.input_value("form textarea") == "Ekran köşesi çatlak", "yazılan not silindi"
    assert istek(f"ekipman/{e['kod']}")["kimde"]["ad"] == sonra and not istek("benim", kimler[sonra])["adinaKapanan"], "hasar yeni sahibin adına yazıldı"
    sayfa.close()
    # Öteki sekmede hesap (demoda rol) değişir ve araya giren sayfa 200 ile HTML döndürür (1 Ocak 2027): ikisinde de iş
    # yazılmış gibi görünmez, yazılan not formda kalır
    bag = tarayici.new_context(viewport={"width": 390, "height": 844})
    A, B = bag.new_page(), bag.new_page()
    for x in (A, B):
        x.set_default_timeout(10000)
        x.on("pageerror", lambda e: hatalar.append(f"hesap: {e}"))
    A.goto(adres)
    A.click("text=Deneme alanını aç")
    A.wait_for_selector("button.rol-karti")
    istek = lambda y, g=None: A.evaluate(ISTEK, [y, g])
    istek("rol", {"rol": "yonetici"})
    bos = next(e["kod"] for e in istek("kiosk")["ekipmanlar"] if not e["kimde"] and e["gorunen"] == "bosta" and e["tur"] == "telsiz")
    B.goto(adres + f"#/ekipman/{bos}")
    form = B.locator("form:has(button:has-text('Kullanım dışı'))").first
    form.locator("textarea, input[type=text]").first.fill("Anteni kırık, servise gidecek")
    sayfa_yaniti = lambda yol: yol.fulfill(status=200, content_type="text/html", body="<html>Ağ girişi</html>") if yol.request.method == "POST" else yol.fallback()
    B.route("**/api/**", sayfa_yaniti)
    form.locator("button[type=submit]").click()
    B.wait_for_selector("text=kaydedildiği doğrulanamadı")
    B.unroute("**/api/**")
    assert istek(f"ekipman/{bos}")["durum"] == "uygun"
    istek("rol", {"rol": "amir"})
    form.locator("button[type=submit]").click()
    B.wait_for_selector("#hesap-uyari")
    assert form.locator("textarea, input[type=text]").first.input_value() == "Anteni kırık, servise gidecek", "yazılan not silindi"
    assert istek(f"ekipman/{bos}")["durum"] == "uygun", "iş öteki hesabın adına yazıldı"
    assert B.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, "hesap uyarısı: yatay taşma"
    B.evaluate("() => document.querySelector('#hesap-uyari').remove()")
    B.evaluate("() => { location.hash = '#/envanter'; }")   # yalnız gezinince de söyler
    B.wait_for_selector("#hesap-uyari")
    B.click("#hesap-uyari button")
    B.wait_for_function("() => document.querySelector('#rol-kutu select')?.value === 'amir' && !document.querySelector('#hesap-uyari')")
    # Rolü aynı sekmede değiştiren kişi uyarı görmez
    B.select_option("#rol-kutu select", "yonetici")
    B.wait_for_function("() => location.hash === '#/pano' && document.querySelector('main h1')?.textContent === 'Pano'")
    assert B.locator("#hesap-uyari").count() == 0
    # Sonradan bulunan hasar: amir ekipman sayfasından yazar, olaylarda ve hasar sicilinde görünür, ekipman kullanım dışına geçer
    B.evaluate("() => { location.hash = '#/envanter'; }")
    B.evaluate("k => { location.hash = '#/ekipman/' + k; }", bos)
    kart = B.locator("details:has(summary:has-text('Sonradan bulunan hasarı yaz'))")
    kart.locator("summary").click()
    kart.locator("textarea").fill("Anten dibinden kırık")
    kart.locator(".sahne-sec button").first.click()
    kart.locator("button[type=submit]").click()
    B.wait_for_selector("main li:has-text('Sonradan bulunan hasar'):has-text('Anten dibinden kırık') img")
    assert "Kullanım dışı" in B.locator(".ekipman-bas").inner_text()
    assert B.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, "sonradan hasar formu: yatay taşma"
    B.evaluate("() => { location.hash = '#/hasar'; }")
    B.wait_for_selector("main tr:has-text('Anten dibinden kırık')")
    # Geciken eski yanıt, rol bu sekmede değiştikten sonra gelirse yanlış uyarı çıkmaz
    bekleyen = []
    B.route("**/api/hasar", lambda yol: bekleyen.append((yol, yol.fetch())))
    B.evaluate("() => { window.eski = api('hasar').catch(() => 0); }")
    while not bekleyen:
        B.wait_for_timeout(50)
    B.evaluate("() => rolSec('amir')")
    bekleyen[0][0].fulfill(response=bekleyen[0][1])
    B.evaluate("async () => { await window.eski; }")
    assert B.locator("#hesap-uyari").count() == 0, "geciken eski yanıt yanlış uyarı çıkardı"
    bag.close()
    # İngilizce sürüm (Aralık 2026): her rol sayfasında ve kiosk engel akışında çevrilmemiş metin kalmamalı
    # (kaynak denetimi: tools/i18n/i18n_kontrol.py; burada i18nEksik() ve ekranda kalan Türkçe harf yakalanır)
    sayfa = tarayici.new_context(viewport={"width": 1350, "height": 900}).new_page()
    sayfa.on("pageerror", lambda e: hatalar.append(f"en: {e}"))
    eksik = set()
    sayfa.goto(adres + "?lang=en#/")
    sayfa.click("text=Open a sandbox")
    sayfa.wait_for_selector("button.rol-karti")
    eksik |= set(sayfa.evaluate("i18nEksik()")) | set(sayfa.evaluate(GORUNEN_JS, IZINLI))
    for rol, yol, _ in SAYFALAR + [("yonetici", "#/kalici", ""), ("yonetici", "#/denetim", ""), ("calisan", "#/e/FL-03", "")]:
        sayfa.evaluate("r => fetch('api/rol', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({rol: r})})", rol)
        sayfa.goto(adres + "?lang=en" + yol)
        sayfa.reload()
        sayfa.wait_for_selector("main h1, main .kod")
        sayfa.wait_for_timeout(400)
        if yol == "#/pano":
            sayfa.screenshot(path=str(cikti / "pano-en.png"))
        eksik |= set(sayfa.evaluate("i18nEksik()")) | set(sayfa.evaluate(GORUNEN_JS, IZINLI))
    # Belgesi dolmuş kişiyle forklift: sunucudan gelen engel iletisi de İngilizce olmalı
    sayfa.click("button.cip:has-text('Dan Roberts')")
    sayfa.locator("main button", has_text="Check out").first.click()
    sayfa.wait_for_selector("text=not checked out")
    sayfa.wait_for_timeout(300)
    sayfa.screenshot(path=str(cikti / "kiosk-engel-en.png"))
    eksik |= set(sayfa.evaluate("i18nEksik()")) | set(sayfa.evaluate(GORUNEN_JS, IZINLI))
    assert not eksik, f"İngilizce ekranda çevrilmemiş metin: {sorted(eksik)[:20]}"
    assert sayfa.locator("#dil").inner_text() == "Türkçe"
    sayfa.close()
    # Hoyrat (ön test, 18 Aralık 2026): boşluksuz uzun gerekçe telefonda ekranı yana taşırıyordu; bağlantı yokken rol
    # seçimi yakalanmayan hata verip sessiz kalıyordu.
    bag = tarayici.new_context(viewport={"width": 390, "height": 844})
    sayfa = bag.new_page()
    hoyrat_hata = []
    sayfa.on("pageerror", lambda e: hoyrat_hata.append(str(e)))
    sayfa.goto(adres)
    sayfa.click("text=Deneme alanını aç")
    sayfa.wait_for_selector("button.rol-karti")
    uzun = sayfa.evaluate("""async () => { await fetch('api/rol', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({rol: 'amir'})});
      const k = (await (await fetch('api/kiosk')).json()).ekipmanlar.find((e) => e.durum === 'uygun' && !e.kimde && e.tur === 'forklift');
      const r = await fetch(`api/ekipman/${k.kod}/durum`, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({durum: 'kullanim_disi', not: 'W'.repeat(290)})});
      if (!r.ok) throw new Error('uzun gerekçe kaydedilmedi: ' + r.status); return k.kod; }""")
    for yol in [f"#/ekipman/{uzun}", "#/vardiya", "#/envanter", "#/e/" + uzun]:
        sayfa.goto(adres + yol)
        sayfa.reload()
        sayfa.wait_for_selector("main h1, main .kod")
        sayfa.wait_for_timeout(300)
        assert sayfa.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, f"uzun gerekçe {yol}: yatay taşma"
    # ZIM-07 (24 Aralık 2026): telefonda üst bölüm 210-250 px'ti; dil ve geri bildirim menüde, deneme bandı tek satır
    sayfa.set_viewport_size({"width": 360, "height": 640})
    ust = sayfa.evaluate("document.querySelector('main').getBoundingClientRect().top + scrollY")
    assert ust <= 165, f"telefonda içerik {ust:.0f} px'te başlıyor"
    assert not sayfa.locator("#dil").is_visible()
    sayfa.click("#menu-dugme")
    assert sayfa.locator("#dil").is_visible() and sayfa.evaluate("document.querySelector('#dil').offsetHeight >= 48")
    assert sayfa.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0
    sayfa.keyboard.press("Escape")
    assert not sayfa.locator("#dil").is_visible()
    sayfa.set_viewport_size({"width": 390, "height": 844})
    bag.set_offline(True)
    sayfa.select_option("#rol-kutu select", "yonetici")
    sayfa.wait_for_timeout(500)
    bag.set_offline(False)
    assert not hoyrat_hata, f"bağlantısız rol seçimi: {hoyrat_hata}"
    assert sayfa.input_value("#rol-kutu select") == "amir", "bağlantısız rol seçimi geri alınmadı"
    # Ek tur (19 Aralık 2026): başlangıçtaki rol kartları da bağlantı yokken yakalanmayan hata verip sessiz kalıyordu.
    sayfa.goto(adres + "#/")
    sayfa.wait_for_selector("button.rol-karti")
    bag.set_offline(True)
    sayfa.click("button.rol-karti >> nth=2")
    sayfa.wait_for_timeout(500)
    bag.set_offline(False)
    assert not hoyrat_hata, f"bağlantısız rol kartı: {hoyrat_hata}"
    assert "Bağlantı yok" in sayfa.locator("body").inner_text(), "bağlantısız rol kartı kullanıcıya söylenmedi"
    # Okuyucu (24 Aralık 2026, ZIM-01): el terminali etiketteki adresi yazıp Enter'a basar; alan odakta olmasa da açılır.
    sayfa.goto(adres + "#/kiosk")
    sayfa.reload()
    sayfa.wait_for_selector("input.okut")
    sayfa.click("main h1")
    sayfa.keyboard.type("https://zimmet.kurum.test/#/e/T-02?k=duman1234test5678")
    sayfa.keyboard.press("Enter")
    sayfa.wait_for_function("location.hash.startsWith('#/e/T-02')", timeout=5000)
    bag.close()
    tarayici.close()
    if hatalar:
        print("\n".join(hatalar))
        sys.exit(1)
    print("Duman testi geçti; ekran görüntüleri:", cikti)
