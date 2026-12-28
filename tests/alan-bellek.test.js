// Demo alanlarının bellek bütçesi (ortak yük testi, 24-25 Aralık 2026). Aynı kod bir koşuda p95 24 ms, ötekinde 700 ms ve
// yüzlerce düşen bağlantı verdi. Fark işlemci değil diskti: 384 MB kapta açık alanların SQLite sayfa önbellekleri (alan
// başına ~0,2-0,3 MB, dosyanın kopyası) belleği doldurunca demo dosyalarının sayfaları işletim sisteminin önbelleğinden
// düşüyor, yeniden açılan alan diskten 4 KB'lık ayrı okumalarla geliyor ve olay döngüsü okuma bitene kadar duruyordu.
// İstek uzayınca ziyaretçinin ardışık istekleri arasında alan önbellekten düşüyor, yeniden açılış %13'ten %90'a çıkıyordu
// (geri besleme döngüsü). Yerel ölçüm (384 MB cgroup, disk 1000 IOPS): p95 902 → 50 ms, hata ~2000 → 0.
// Bu test o iki koşulu korur: demo bağlantısı dosyanın kopyasını tutmaz (mmap + küçük önbellek) ve açık alan başına bellek
// bütçeyi aşmaz.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { ACIK_EN_COK, alanYoneticisi } from '../server/alanlar.js';
import { openStore } from '../server/store.js';

test('demo alanı okumayı işletim sisteminin önbelleğinden yapar; kurum dosyası varsayılan önbellekte', () => {
  const d = mkdtempSync(join(tmpdir(), 'zimmet-mmap-'));
  const alanlar = alanYoneticisi({ config: { dataDir: d, demoIpSaat: 10, demoMax: 10, demoSaat: 24 } });
  const kurum = openStore(join(d, 'kurum.db'));
  try {
    const id = alanlar.olustur('ip');
    const demo = alanlar.ac(id);
    assert.ok(demo.db.prepare('PRAGMA mmap_size').get().mmap_size >= 2 * statSync(join(d, 'demo', `${id}.db`)).size, 'mmap sınırı dosyanın büyümesine yer bırakır');
    assert.ok(demo.db.prepare('PRAGMA cache_size').get().cache_size >= -128, 'demo alanının kendi sayfa önbelleği küçük (≤128 KB)');
    assert.ok(demo.db.prepare('PRAGMA mmap_size').get().mmap_size >= 4 * 1024 * 1024, 'demo alanı bellek eşlemesiyle okunur (dosyanın tamamı sığmalı)');
    assert.equal(demo.db.prepare('PRAGMA page_size').get().page_size, 1024, 'yeni demo dosyası küçük sayfalı (dosya ~%28 küçük)');
    assert.ok(statSync(join(d, 'demo', `${id}.db`)).size <= 300 * 1024, 'örnek veriyle dolu demo dosyası ≤ 300 KB');
    assert.equal(kurum.db.prepare('PRAGMA mmap_size').get().mmap_size, 0, 'kurum dosyası mmap kullanmaz');
    assert.equal(kurum.db.prepare('PRAGMA page_size').get().page_size, 4096, 'kurum dosyası varsayılan sayfa boyunda');
    assert.equal(kurum.db.prepare('PRAGMA cache_size').get().cache_size, -2000, 'kurum dosyası varsayılan önbellekte');
  } finally { alanlar.kapat(); kurum.close(); rmSync(d, { recursive: true, force: true }); }
});

// Bütçe: ACIK_EN_COK açık alan kap sınırının (384 MB) en çok üçte biri; kalanı Node (~130 MB) ve etkin alanların dosya
// sayfaları içindir. Ölçüm (Node 26, 25 Aralık 2026, bütün ekranlar ve servis nesnesiyle): SQLite varsayılanında alan başına
// ~0,57 MB, mmap + küçük önbellekle ~0,43 MB. Önbelleği geri büyüten ya da alan başına büyük nesne ekleyen değişiklik kırmızı.
const ALAN_BASINA_MB = 0.5;
const KAP_MB = 384;

// Ölçüm ayrı süreçte: aynı süreçte alanları oluşturup kapatınca serbest kalan bellek yeniden kullanılıyor, ölçüm sıfıra iniyordu.
const OLCUM = `
  const { readFileSync } = await import('node:fs');
  const { alanYoneticisi } = await import(process.env.ALANLAR);
  const { servisOlustur } = await import(process.env.SERVIS);
  const anon = () => Number(/RssAnon:\\s+(\\d+)/.exec(readFileSync('/proc/self/status', 'utf8'))[1]) * 1024;
  const kimlikler = JSON.parse(process.env.KIMLIKLER);
  const alanlar = alanYoneticisi({ config: { dataDir: process.env.VERI, demoIpSaat: 1, demoMax: 1, demoSaat: 24 } });
  const o = { rol: 'yonetici', kisi: 'K-NBOZKURT', ad: 'Yönetici', demo: true };
  const servisler = [];
  const ekranlar = (id) => {
    const store = alanlar.ac(id);
    if (process.env.VARSAYILAN) store.db.exec('PRAGMA cache_size = -2000; PRAGMA mmap_size = 0'); // karşılaştırma: SQLite varsayılanı
    const s = servisOlustur({ store, simdi: Date.now, demo: true });
    s.kiosk(true); s.katalog(); s.benim('K-O04');
    for (const e of ['pano', 'vardiya', 'envanter', 'belgeler', 'hasarSicili', 'sayimListesi', 'kalicilar']) s[e](o);
    servisler.push(s); // uygulamadaki gibi: servis, alan açık kaldıkça yaşar
  };
  for (const id of kimlikler.slice(0, 5)) ekranlar(id); // ısınma: modül ve derleme belleği ölçüme girmesin
  gc(); gc();
  const once = anon();
  for (const id of kimlikler.slice(5)) ekranlar(id);
  gc(); gc();
  console.log(JSON.stringify({ alanBasinaMb: (anon() - once) / (kimlikler.length - 5) / 1048576 }));
`;

test('açık demo alanı başına bellek bütçeyi aşmaz (bütün ekranlar açıldıktan sonra)', { skip: process.platform !== 'linux' && 'RssAnon yalnız Linux\'ta' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'zimmet-butce-'));
  const N = 155;
  let saat = Date.now();
  const alanlar = alanYoneticisi({ config: { dataDir: d, demoIpSaat: 1000, demoMax: 1000, demoSaat: 24 }, simdi: () => saat });
  try {
    const kimlikler = [];
    for (let i = 0; i < N; i++) { saat += 1; kimlikler.push(alanlar.olustur(`ip${i}`)); }
    alanlar.kapat();
    const olc = (varsayilan) => {
      const r = spawnSync(process.execPath, ['--expose-gc', '--disable-warning=ExperimentalWarning', '--input-type=module', '-e', OLCUM], {
        encoding: 'utf8',
        env: { ...process.env, VERI: d, KIMLIKLER: JSON.stringify(kimlikler), VARSAYILAN: varsayilan ? '1' : '', ALANLAR: new URL('../server/alanlar.js', import.meta.url).href, SERVIS: new URL('../server/servis.js', import.meta.url).href },
      });
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(r.stdout.trim().split('\n').pop()).alanBasinaMb;
    };
    const alanBasina = olc(false), varsayilanda = olc(true);
    if (process.env.OLCUM) console.log('alan basina MB', alanBasina.toFixed(3), 'varsayilanda', varsayilanda.toFixed(3));
    // Göreli: Node sürümünden bağımsız (Node 22'de JS nesneleri daha büyük). Dosyanın kopyası tutulmuyorsa fark ~0,14 MB.
    assert.ok(varsayilanda - alanBasina >= 0.07, `demo bağlantısı SQLite varsayılanından yalnız ${(varsayilanda - alanBasina).toFixed(2)} MB az bellek kullanıyor: sayfa önbelleği dosyanın kopyasını tutuyor olabilir`);
    // Mutlak bütçe Node 26'da (sunucu imajı ve CI): ölçüm 0,43 MB, eski hâli 0,57 MB.
    if (Number(process.versions.node.split('.')[0]) >= 26) assert.ok(alanBasina <= ALAN_BASINA_MB, `açık alan başına ${alanBasina.toFixed(2)} MB (bütçe ${ALAN_BASINA_MB} MB)`);
    assert.ok(ACIK_EN_COK * ALAN_BASINA_MB <= KAP_MB / 3, `ACIK_EN_COK (${ACIK_EN_COK}) × ${ALAN_BASINA_MB} MB kap sınırının üçte birini aşıyor`);
  } finally { alanlar.kapat(); rmSync(d, { recursive: true, force: true }); }
});

// 28 Aralık 2026: 1000 ziyaretçinin demo dosyaları 384 MB kaba sığmayınca alanlar diskten yeniden açılıyordu (komşu kipte p95
// 26-603 ms, iki kararlı durum). Bütçe dosya sayfalarını da sayar: 1000 dosya + açık alanların belleği kabın içinde kalmalı.
// Demo şeması kurumun büyük-veri dizinlerinden ikisini kurmaz; kurum dosyası hepsini kurar.
const DOSYA_BUTCESI_KB = 235;
test('demo dosyası küçük: iki büyük-veri dizini yok, 1000 dosya + açık alanlar kaba sığar; kurum dosyası bütün dizinlerle', () => {
  const d = mkdtempSync(join(tmpdir(), 'zimmet-dosya-'));
  const alanlar = alanYoneticisi({ config: { dataDir: d, demoIpSaat: 10, demoMax: 10, demoSaat: 24 } });
  const kurum = openStore(join(d, 'kurum.db'));
  try {
    const id = alanlar.olustur('ip');
    const demo = alanlar.ac(id);
    const dizinler = (s) => new Set(s.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'zimmet_%'").all().map((r) => r.name));
    assert.deepEqual([...dizinler(demo)].sort(), ['zimmet_acik', 'zimmet_ekipman']);
    assert.deepEqual([...dizinler(kurum)].sort(), ['zimmet_acik', 'zimmet_alis', 'zimmet_ekipman', 'zimmet_kisi']);
    alanlar.kapat();
    const kb = statSync(join(d, 'demo', `${id}.db`)).size / 1024;
    assert.ok(kb <= DOSYA_BUTCESI_KB, `demo dosyası ${kb.toFixed(0)} KB (bütçe ${DOSYA_BUTCESI_KB} KB)`);
    assert.ok((1000 * kb) / 1024 + ACIK_EN_COK * ALAN_BASINA_MB <= KAP_MB * 0.9, '1000 demo dosyası + açık alanların belleği kabın %90\'ını aşıyor');
  } finally { alanlar.kapat(); kurum.close(); rmSync(d, { recursive: true, force: true }); }
});
