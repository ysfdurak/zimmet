// Meslek hastalığı sonrası işe dönüş (yöntem uygunluğu denetimi, 17 Aralık 2026).
// Çalışanların İSG Eğitimlerinin Usul ve Esasları Hakkında Yönetmelik (RG 02.04.2026, 33212) iş kazası geçiren VEYA
// meslek hastalığına yakalanan çalışana işe dönüşünde ilave eğitim ister (ikincil kaynaklara göre m. 19; ÇSGB Uygulama
// Rehberi, Nisan 2026, s. 11). Zimmet eskiden yalnız iş kazasını tanıyordu; şart açılamadığı için meslek hastalığından
// dönen forklift operatörüne 2. kapı forklifti veriyordu.
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { EGITIM_SEBEPLERI, turBul } from '../src/cekirdek/katalog.js';
import { teslimKapilari } from '../src/cekirdek/kurallar.js';
import { openStore } from '../server/store.js';

const GUN = 86_400_000;
const FIKSTUR = new URL('./veri/surum-0.2.0.db', import.meta.url).pathname;
const checkListesi = (db) => {
  const sql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'egitim_sarti'").get().sql;
  return [...sql.match(/CHECK \(sebep IN \(([^)]*)\)\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
};

test('meslek hastalığı ayrı bir işe dönüş sebebi; eğitimi ilave eğitim (m. 19)', () => {
  assert.deepEqual(Object.keys(EGITIM_SEBEPLERI).sort(), ['is_kazasi', 'meslek_hastaligi', 'uzun_ayrilik']);
  assert.equal(EGITIM_SEBEPLERI.meslek_hastaligi.ad, 'Meslek hastalığı sonrası işe dönüş');
  assert.equal(EGITIM_SEBEPLERI.meslek_hastaligi.egitim, 'ilave eğitim');
  assert.equal(EGITIM_SEBEPLERI.is_kazasi.egitim, 'ilave eğitim', 'iş kazası değişmedi');
});

test('2. kapı: meslek hastalığından dönen operatöre ilave eğitim girilmeden forklift verilmez', () => {
  const simdi = Date.UTC(2026, 11, 17, 9);
  const ortak = { kisi: { kod: 'K-O01', ad: 'Ali' }, belgeler: [{ tur: 'forklift', bitis: simdi + 400 * GUN }, { tur: 'saglik', bitis: simdi + 200 * GUN }], acikZimmetler: [], simdi };
  const fl = { kod: 'FL-01', tur: 'forklift', durum: 'uygun', son_kontrol: simdi - 10 * GUN };
  const s = teslimKapilari({ ...ortak, ekipman: fl, tur: turBul('forklift'), egitimSartlari: [{ sebep: 'meslek_hastaligi', baslangic: simdi }] });
  assert.equal(s.gecti, false);
  assert.equal(s.kapi, 2);
  assert.match(s.neden, /^Meslek hastalığı sonrası işe dönüş nedeniyle ilave eğitim bekleniyor; eğitim kaydı girilmeden Forklift/);
});

test('yeni dosyada CHECK kısıtı katalogdaki sebeplerle aynı', () => {
  const kok = mkdtempSync(join(tmpdir(), 'zimmet-mh-'));
  const st = openStore(join(kok, 'yeni.db'));
  assert.deepEqual(checkListesi(st.db), Object.keys(EGITIM_SEBEPLERI).sort(), 'store.js CHECK ile katalog.js EGITIM_SEBEPLERI ayrışmasın');
  st.close();
});

test('göç: eski CHECK kısıtlı dosyadaki şartlar korunur, meslek hastalığı yazılabilir hâle gelir', () => {
  const kok = mkdtempSync(join(tmpdir(), 'zimmet-mh-'));
  const dosya = join(kok, 'zimmet.db');
  copyFileSync(FIKSTUR, dosya);
  // Eski sürümün dosyası: 1 açık uzun ayrılık şartı (fikstür) + 1 kapalı, 1 açık iş kazası şartı; bir de silinmiş satır
  // (AUTOINCREMENT sayacı en büyük id'den ileride: göçten sonra silinen numara yeniden verilmemeli).
  const eski = new DatabaseSync(dosya);
  assert.deepEqual(checkListesi(eski), ['is_kazasi', 'uzun_ayrilik'], 'fikstür eski kısıtla');
  assert.throws(() => eski.prepare("INSERT INTO egitim_sarti (kisi, sebep, baslangic, ekleyen, tarih) VALUES ('K-O09', 'meslek_hastaligi', 1, 'x', 1)").run(), /CHECK constraint failed/, 'eski kısıt meslek hastalığını reddeder');
  const ekle = eski.prepare('INSERT INTO egitim_sarti (kisi, sebep, baslangic, egitim, ekleyen, kapatan, tarih) VALUES (?, ?, ?, ?, ?, ?, ?)');
  ekle.run('K-O09', 'is_kazasi', 1_795_000_000_000, 1_795_500_000_000, 'K-NBOZKURT', 'K-NBOZKURT', 1_795_000_000_000);
  ekle.run('K-O04', 'is_kazasi', 1_796_000_000_000, null, 'K-NBOZKURT', null, 1_796_000_000_000);
  ekle.run('K-O04', 'uzun_ayrilik', 1_796_000_000_000, null, 'K-NBOZKURT', null, 1_796_000_000_000);
  eski.exec('DELETE FROM egitim_sarti WHERE id = 4');
  const once = eski.prepare('SELECT * FROM egitim_sarti ORDER BY id').all();
  const sayacOnce = eski.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'egitim_sarti'").get().seq;
  eski.close();
  assert.equal(once.length, 3);
  assert.equal(sayacOnce, 4);

  const st = openStore(dosya); // yeni kod: şema + göçler
  assert.deepEqual(st.all('SELECT * FROM egitim_sarti ORDER BY id'), once, 'eski şartlar aynen durur (sebep değişmez)');
  assert.deepEqual(checkListesi(st.db), ['is_kazasi', 'meslek_hastaligi', 'uzun_ayrilik']);
  assert.ok(st.get("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'egitim_sarti_kisi'"), 'dizin yeniden kuruldu');
  assert.equal(st.get('PRAGMA integrity_check').integrity_check, 'ok');
  assert.deepEqual(st.all('PRAGMA foreign_key_check'), []);
  const r = st.run("INSERT INTO egitim_sarti (kisi, sebep, baslangic, ekleyen, tarih) VALUES ('K-O09', 'meslek_hastaligi', 1, 'x', 1)");
  assert.equal(Number(r.lastInsertRowid), 5, 'silinen 4 numarası yeniden verilmez');
  assert.throws(() => st.run("INSERT INTO egitim_sarti (kisi, sebep, baslangic, ekleyen, tarih) VALUES ('K-O09', 'grip', 1, 'x', 1)"), /CHECK constraint failed/, 'kısıt hâlâ çalışır');
  assert.throws(() => st.run("INSERT INTO egitim_sarti (kisi, sebep, baslangic, ekleyen, tarih) VALUES ('YOK-1', 'meslek_hastaligi', 1, 'x', 1)"), /FOREIGN KEY/, 'kişi bağı korunur');
  st.close();
  // İkinci açılış göçü tekrar çalıştırmaz, veri yine aynı
  const st2 = openStore(dosya);
  assert.equal(st2.get('SELECT COUNT(*) n FROM egitim_sarti').n, 4);
  st2.close();
});
