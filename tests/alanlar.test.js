// Demo alan yöneticisi: bellekte en çok ACIK_EN_COK alan açık tutulur. Yük testi (Aralık 2026, 100 eşzamanlı ziyaretçi)
// fazla alanı kapatırken o alanı az önce almış, gövdesini okuyan isteğin "database is not open" ile 500 aldığını gösterdi.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ACIK_EN_COK, alanYoneticisi, onbellegeSigmaz } from '../server/alanlar.js';

test('fazla alan kapatılırken uçuştaki isteğin elindeki veritabanı açık kalır', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'zimmet-alan-'));
  let saat = Date.now();
  const alanlar = alanYoneticisi({ config: { dataDir, demoIpSaat: 1000, demoMax: 1000, demoSaat: 24 }, simdi: () => saat });
  try {
    const ilk = alanlar.olustur('ip');
    const yanit = new EventEmitter(); // HTTP yanıtı yerine
    const store = alanlar.ac(ilk, yanit); // istek alanı aldı, gövdeyi okumayı bekliyor
    const kimlikler = [];
    for (let i = 0; i < ACIK_EN_COK + 5; i++) { saat += 1; kimlikler.push(alanlar.olustur(`ip${i}`)); } // bu sırada çok ziyaretçi daha geldi
    assert.ok(store.get('SELECT COUNT(*) n FROM ekipman').n >= 0, 'elindeki veritabanı kapanmamalı');
    assert.equal(alanlar.ac(ilk), store, 'kullanımdaki alan yeniden istenirse aynı bağlantı döner');
    assert.equal(alanlar.acikSayisi(), ACIK_EN_COK, 'boşta alan varken sınır aşılmaz; kapatılan kullanımda olmayanlardan');
    yanit.emit('close');

    // Sınırdan fazla alan aynı anda kullanımdaysa hepsi açık kalır; istekler bitince sınıra iner.
    const yanitlar = kimlikler.map((id) => { const y = new EventEmitter(); alanlar.ac(id, y); return y; });
    assert.equal(alanlar.acikSayisi(), ACIK_EN_COK + 5);
    for (const y of yanitlar) y.emit('close');
    assert.equal(alanlar.acikSayisi(), ACIK_EN_COK, 'istekler bitince fazlası kapanır (bellek sınırlı kalır)');
  } finally {
    alanlar.kapat();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

// Gece yük testi (19 Aralık 2026, komşu kipi): p95 21 → 535 ms. Test DEMO_MAX=5000 ile 1000 ziyaretçiyi aynı anda açık
// tutuyordu, bellekte 200 alan tutulur; istekler alanı diskten yeniden açtı. Canlıda DEMO_MAX 200: hepsi sığar.
test('DEMO_MAX bellekte tutulan alandan büyükse sunucu açılışta uyarır', () => {
  assert.equal(onbellegeSigmaz(200), false, 'canlı ayarı (DEMO_MAX 200 = sınır) uyarı vermez');
  assert.equal(onbellegeSigmaz(100), false);
  assert.equal(onbellegeSigmaz(5000), true, 'gece yük testinin ayarı uyarır');
});

test('TANI sayaçları alan isteğini ve diskten yeniden açılışı sayar, okununca sıfırlanır', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'zimmet-alan-'));
  let saat = Date.now();
  const alanlar = alanYoneticisi({ config: { dataDir, demoIpSaat: 1000, demoMax: 1000, demoSaat: 24 }, simdi: () => saat });
  try {
    const ilk = alanlar.olustur('ip');
    for (let i = 0; i < ACIK_EN_COK; i++) { saat += 1; alanlar.olustur(`ip${i}`); } // ilk alan bellekten düşer
    alanlar.tani();
    const y = new EventEmitter();
    alanlar.ac(ilk, y); y.emit('close'); // diskten
    const y2 = new EventEmitter();
    alanlar.ac(ilk, y2); y2.emit('close'); // bellekten
    assert.deepEqual(alanlar.tani(), { acik: ACIK_EN_COK, kullanimda: 0, istek: 2, yenidenAcilis: 1 });
    assert.deepEqual(alanlar.tani(), { acik: ACIK_EN_COK, kullanimda: 0, istek: 0, yenidenAcilis: 0 });
  } finally {
    alanlar.kapat();
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test('önbellek doluyken diskten açılan alan, az önce açıldığı için kapatılmaz', () => {
  // Eski kod: yeniden açılan alanın son kullanımı (0) kapatmadan sonra yazılıyordu; sahipsiz istekte (sahip verilmeden)
  // alan "en eski" sayılıp hemen kapanıyor, çağıran kapalı veritabanı alıyordu ("database is not open").
  const dataDir = mkdtempSync(join(tmpdir(), 'zimmet-alan-'));
  let saat = Date.now();
  const alanlar = alanYoneticisi({ config: { dataDir, demoIpSaat: 1000, demoMax: 1000, demoSaat: 24 }, simdi: () => saat });
  try {
    const ilk = alanlar.olustur('ip');
    for (let i = 0; i < ACIK_EN_COK; i++) { saat += 1; alanlar.olustur(`ip${i}`); }
    saat += 1;
    const store = alanlar.ac(ilk);
    assert.ok(store, 'alan dosyası var');
    assert.ok(store.get('SELECT COUNT(*) n FROM ekipman').n > 0, 'dönen veritabanı açık olmalı');
    assert.equal(alanlar.acikSayisi(), ACIK_EN_COK, 'sınır korunur: yerine en eski boştaki kapandı');
  } finally {
    alanlar.kapat();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
