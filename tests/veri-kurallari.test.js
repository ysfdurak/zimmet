// Örnek veri uygulamanın kendi kurallarını çiğneyemez. Her hareket, o anda geçerli belge ve eğitim şartıyla yeniden oynatılır;
// gün içinde her saatte, gece yarısından hemen sonra da. (17 Aralık 2026 taraması: eğitim şartı açık Okan Güler'in üzerinde
// forklift vardı, ayrı olduğu dönemde 49 teslimi görünüyordu; belgesi dolan kişi de o gün forklift almıştı.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';
import { TURLER } from '../src/cekirdek/katalog.js';

const AY = 30 * 86_400_000;
const belgeTuru = Object.fromEntries(TURLER.map((t) => [t.kod, t.belge]));
// TR 00:01'den başlayarak yarım saat arayla bir gün; yıl başı, artık yıl ve ay sonu da var
const GUNLER = [[2026, 11, 16], [2026, 11, 31], [2028, 1, 28]];

function ihlaller(simdi) {
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  const belgeler = store.all('SELECT * FROM belge'), sartlar = store.all('SELECT * FROM egitim_sarti');
  const bulunan = [];
  for (const z of store.all('SELECT z.*, e.tur FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE z.kalici = 0')) {
    const belge = belgeTuru[z.tur];
    if (belge && !belgeler.some((b) => b.kisi === z.kisi && b.tur === belge && b.bitis >= z.alis)) bulunan.push(`${z.kisi} belgesiz ${z.ekipman} almış`);
    for (const s of sartlar.filter((x) => x.kisi === z.kisi)) {
      if (belge && z.alis >= s.baslangic && s.egitim == null) bulunan.push(`${z.kisi} eğitim şartı açıkken ${z.ekipman} almış`);
      if (s.sebep === 'uzun_ayrilik' && z.alis < s.baslangic && z.alis > s.baslangic - 6 * AY) bulunan.push(`${z.kisi} ayrı olduğu dönemde ${z.ekipman} almış`);
      if (belge && z.iade == null) bulunan.push(`${z.kisi} eğitim beklerken üzerinde ${z.ekipman} var`);
    }
  }
  // Bir kişi aynı anda tek sürülen araç kullanır (geçmişte de)
  const aracli = store.all("SELECT z.kisi, z.ekipman, z.alis, z.iade FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE e.tur IN ('forklift', 'reach', 'transpalet') ORDER BY z.kisi, z.alis");
  aracli.forEach((z, i) => { const o = aracli[i - 1]; if (o?.kisi === z.kisi && (o.iade ?? Infinity) > z.alis) bulunan.push(`${z.kisi} aynı anda ${o.ekipman} ve ${z.ekipman}`); });
  const servis = servisOlustur({ store, simdi: () => simdi, demo: true });
  // 3 dakikalık denemenin adımları günün her saatinde yazdığı kapıda durmalı
  for (const [kisi, ekipman, kapi] of [['K-O09', 'FL-03', 2], ['K-O14', 'FL-03', 2], ['K-O04', 'FL-03', null]]) {
    const k = servis.teslimKontrolu(kisi, ekipman).kapi;
    if (k !== kapi) bulunan.push(`deneme turu: ${kisi} + ${ekipman} ${kapi} yerine ${k}. kapı`);
  }
  store.close();
  return bulunan;
}

test('örnek veri kapıları çiğnemez: belge, işe dönüş eğitimi, ayrılık; deneme turu her saatte tutar', () => {
  for (const [y, a, g] of GUNLER) {
    for (let dk = 1; dk < 24 * 60; dk += 30) {
      const simdi = Date.UTC(y, a, g, -3, dk);
      const b = ihlaller(simdi);
      assert.deepEqual([...new Set(b)].slice(0, 5), [], `${new Date(simdi).toISOString()}: ${b.length} ihlal`);
    }
  }
});

test('örnek veride kimse yedi gün üst üste çalışmaz (hafta tatili, İş Kanunu md. 46)', () => {
  const GUN = 86_400_000;
  for (const [y, a, g] of GUNLER) {
    const store = openStore(':memory:');
    alaniDoldur(store, Date.UTC(y, a, g, 9));
    const gunler = new Map();
    for (const z of store.all('SELECT kisi, alis FROM zimmet WHERE kalici = 0')) {
      if (!gunler.has(z.kisi)) gunler.set(z.kisi, new Set());
      gunler.get(z.kisi).add(Math.floor((z.alis + 3 * 3_600_000) / GUN)); // Türkiye günü
    }
    for (const [kisi, s] of gunler) {
      const d = [...s].sort((x, w) => x - w);
      let ard = 1;
      for (let i = 1; i < d.length; i++) { ard = d[i] === d[i - 1] + 1 ? ard + 1 : 1; assert.ok(ard <= 6, `${kisi} ${ard} gün üst üste`); }
    }
  }
});
