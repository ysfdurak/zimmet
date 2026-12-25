// Sık çağrılan uçların SQL sayısı veriden bağımsızdır ve bir bütçeyi aşmaz.
//
// 24 Aralık 2026 gece ortak yük testi (koşu 51675879626): demo tek kipte p95 11 ms → 433 ms, 521 bağlantı hatası, ajanın dört
// personası da sayfayı 30 sn'de açamadı. İşlemci profili SQL'deydi (store.js get/run/all %45). Belge iptali (#75) geçerli
// belgeyi kişi × tür başına ayrı sorguyla okuyordu: teslimde 8, vardiya ve belge ekranında kişi sayısının 4-5 katı sorgu;
// kiosk ızgarası da ekipman başına bir açık zimmet sorgusu atıyordu. İşlemci doyunca istekler uzadı, 200 alanlık önbellek
// istek ortasında boşaldı (alan yeniden açılışı %12 → %21, tepede %69) ve gecikme kendini besledi. Bu test sorgu sayısını
// iki veri büyüklüğünde sayar: ekipman, açık zimmet, kişi ve belge çoğalınca sayı artarsa ya da bütçeyi aşarsa kırmızı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../server/store.js';
import { servisOlustur } from '../server/servis.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';

const AN = Date.UTC(2026, 11, 24, 9, 0); // 12:00 Türkiye, 1. vardiya
const AMIR = { rol: 'amir', kisi: 'K-AKOC' };
const YONETICI = { rol: 'yonetici', kisi: 'K-NBOZKURT' };
const CALISAN = 'K-O04';

/** Demo alanı; buyuk: 60 ek ekipman (30'u açık zimmette), 120 ek çalışan, her birine her türden iki belge. */
function alan(buyuk) {
  const store = openStore(join(mkdtempSync(join(tmpdir(), 'zimmet-sorgu-')), 'a.db'), { gecici: true });
  alaniDoldur(store, AN);
  if (buyuk) {
    store.islem(() => {
      for (let i = 0; i < 120; i++) {
        const kod = `K-B${String(i).padStart(3, '0')}`;
        store.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya) VALUES (?, ?, ?, 'calisan', ?)", kod, String(90000 + i), `Deneme ${i}`, (i % 3) + 1);
        for (const tur of ['forklift', 'transpalet', 'yuksekte', 'saglik']) {
          for (const k of [0, 1]) store.run('INSERT INTO belge (kisi, tur, baslangic, bitis, tarih) VALUES (?, ?, ?, ?, ?)', kod, tur, AN - 400 * 86_400_000, AN + (k ? 20 : 200) * 86_400_000, AN - (k ? 1 : 2) * 86_400_000);
        }
      }
      for (let i = 0; i < 60; i++) {
        const kod = `T-${100 + i}`;
        store.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum, son_kontrol) VALUES (?, 'terminal', ?, 'A', 'uygun', ?)", kod, `El terminali ${i}`, AN - 86_400_000);
        if (i < 30) store.run('INSERT INTO zimmet (id, ekipman, kisi, alis, kalici) VALUES (?, ?, ?, ?, 0)', `Z-9${String(i).padStart(4, '0')}`, kod, `K-B${String(i).padStart(3, '0')}`, AN - 3_600_000);
      }
    });
  }
  let n = 0;
  const say = (ad) => (...a) => { n++; return store[ad](...a); };
  const sayan = { ...store, all: say('all'), get: say('get'), run: say('run'), meta: say('meta') };
  const servis = servisOlustur({ store: sayan, simdi: () => AN, demo: true });
  const olc = (fn) => { const once = n; fn(); return n - once; };
  return { store, servis, olc };
}

/** Bir uç: [ad, çağrı, bütçe]. Bütçe bugünkü sayının biraz üstü; yeni bir N+1 onu hemen aşar. */
const UCLAR = [
  ['kiosk', (s) => s.kiosk(false), 3],
  ['kiosk (tam)', (s) => s.kiosk(true), 3],
  ['envanter', (s) => s.envanter(AMIR), 6],
  ['vardiya', (s) => s.vardiya(AMIR), 20],
  ['belgeler', (s) => s.belgeler(YONETICI), 6],
  ['benim', (s) => s.benim(CALISAN), 8],
];

test('sık uçların sorgu sayısı veri büyüyünce artmaz ve bütçede kalır', () => {
  const kucuk = alan(false), buyuk = alan(true);
  for (const [ad, fn, butce] of UCLAR) {
    const a = kucuk.olc(() => fn(kucuk.servis)), b = buyuk.olc(() => fn(buyuk.servis));
    assert.equal(b, a, `${ad}: küçük alanda ${a}, büyük alanda ${b} sorgu (sayı veriyle büyüyor: satır başına sorgu var)`);
    if (process.env.SORGU_YAZ) console.log(ad, a, b);
    assert.ok(a <= butce, `${ad}: ${a} sorgu, bütçe ${butce}`);
  }
});

test('teslim ön kontrolü, teslim ve iade belge türü başına sorgu atmaz', () => {
  for (const buyuk of [false, true]) {
    const { servis, store, olc } = alan(buyuk);
    // Örnek veride çalışanın üzerinde zaten bir terminal var (kapı 3): önce o iade edilir.
    for (const z of store.all('SELECT ekipman FROM zimmet WHERE kisi = ? AND iade IS NULL AND kalici = 0', CALISAN)) servis.iade(CALISAN, 'calisan', { ekipman: z.ekipman, durum: 'saglam' });
    const bos = store.all("SELECT e.kod, e.tur FROM ekipman e WHERE e.durum = 'uygun' AND e.tur = 'terminal' AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.ekipman = e.kod AND z.iade IS NULL)")[0];
    assert.ok(bos, 'boşta el terminali yok');
    let liste;
    const on = olc(() => { liste = servis.teslimOn(CALISAN, bos.kod).liste; });
    assert.ok(on <= 10, `teslimOn: ${on} sorgu (bütçe 10)`);
    let r;
    const teslim = olc(() => { r = servis.teslimAl(CALISAN, { ekipman: bos.kod, cevaplar: Object.fromEntries(liste.map((m) => [m, true])) }); });
    assert.equal(r.tamam, true, JSON.stringify(r));
    assert.ok(teslim <= 14, `teslimAl: ${teslim} sorgu (bütçe 14)`);
    const iade = olc(() => servis.iade(CALISAN, 'calisan', { ekipman: bos.kod, durum: 'saglam' }));
    assert.ok(iade <= 8, `iade: ${iade} sorgu (bütçe 8)`);
    if (process.env.SORGU_YAZ) console.log({ buyuk, on, teslim, iade });
  }
});

test('geçerli belge tek sorguda da iptal edilmemiş SON kayıttır (ZIM-02 kuralı korunur)', () => {
  const { servis, store } = alan(false);
  const kisi = 'K-O04';
  store.run('DELETE FROM belge WHERE kisi = ?', kisi);
  const ekle = (tur, bitisGun, tarihGun, iptal = null) => store.run('INSERT INTO belge (kisi, tur, baslangic, bitis, tarih, iptal) VALUES (?, ?, ?, ?, ?, ?)', kisi, tur, AN - 86_400_000, AN + bitisGun * 86_400_000, AN + tarihGun * 86_400_000, iptal);
  ekle('forklift', 3000, -10);       // yanlış yılla girilmiş, eski
  ekle('forklift', 30, -5);          // doğrusu, sonra girilmiş: geçerli bu
  ekle('saglik', 100, -3);
  ekle('saglik', 900, -1, AN);       // iptal edilmiş son kayıt sayılmaz
  const b = Object.fromEntries(servis.benim(kisi).belgeler.map((x) => [x.tur, x.bitis]));
  assert.equal(b.forklift, AN + 30 * 86_400_000);
  assert.equal(b.saglik, AN + 100 * 86_400_000);
  assert.equal(b.transpalet, null);
  const tablo = servis.belgeler(YONETICI).kisiler.find((k) => k.kod === kisi).belgeler;
  assert.equal(tablo.forklift.bitis, AN + 30 * 86_400_000);
  assert.equal(tablo.saglik.bitis, AN + 100 * 86_400_000);
});
