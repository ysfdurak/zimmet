// Sıradaki kimlik (store.sonrakiId): sayaç meta tablosunda, tablo taranmaz. Doğruluk kuralları:
// boş tablo, sayaçsız eski dosya (bir kez taranır, uzunluk sırası: Z-9…9 < Z-10…0), sayaç dışı yazılan kimlik
// (atlanır), geri alınan işlem (numara yakmaz), önek bağımsızlığı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../server/store.js';

function bosDepo() {
  const s = openStore(join(mkdtempSync(join(tmpdir(), 'sira-')), 'a.db'), { gecici: true });
  s.db.exec('PRAGMA foreign_keys = OFF; PRAGMA ignore_check_constraints = ON'); // yalnız kimlik üretimi sınanır
  const ekle = (tablo, id) => {
    const zorunlu = s.db.prepare(`PRAGMA table_info(${tablo})`).all().filter((c) => c.notnull && c.name !== 'id');
    s.db.prepare(`INSERT INTO ${tablo} (id${zorunlu.map((c) => ', ' + c.name).join('')}) VALUES (?${zorunlu.map(() => ', ?').join('')})`)
      .run(id, ...zorunlu.map((c) => (/INT|REAL/i.test(c.type) ? 0 : `${c.name}-${id}`)));
  };
  return { s, ekle };
}

test('boş tablo 1 den başlar, sıra sürer', () => {
  const { s, ekle } = bosDepo();
  const a = s.sonrakiId('zimmet', 'Z-', 5); ekle('zimmet', a);
  const b = s.sonrakiId('zimmet', 'Z-', 5); ekle('zimmet', b);
  assert.deepEqual([a, b], ['Z-' + '1'.padStart(5, '0'), 'Z-' + '2'.padStart(5, '0')]);
});

test('sayaçsız eski dosya: bir kez taranır, uzun kimlik büyük sayılır', () => {
  const { s, ekle } = bosDepo();
  ekle('zimmet', 'Z-' + '9'.repeat(5));
  ekle('zimmet', 'Z-' + '1' + '0'.repeat(5)); // hane dolunca kimlik uzar; metin sırasında küçük görünür
  ekle('zimmet', 'Z-' + '5'.padStart(5, '0'));
  assert.equal(s.sonrakiId('zimmet', 'Z-', 5), 'Z-' + '1' + '0'.repeat(5 - 1) + '1');
});

test('sayaç dışında yazılmış kimlik atlanır (örnek veri üreteci gibi)', () => {
  const { s, ekle } = bosDepo();
  ekle('zimmet', s.sonrakiId('zimmet', 'Z-', 5));
  ekle('zimmet', 'Z-' + '2'.padStart(5, '0')); // sayaçtan habersiz
  assert.equal(s.sonrakiId('zimmet', 'Z-', 5), 'Z-' + '3'.padStart(5, '0'));
});

test('geri alınan işlem numara yakmaz', () => {
  const { s, ekle } = bosDepo();
  assert.throws(() => s.islem(() => { ekle('zimmet', s.sonrakiId('zimmet', 'Z-', 5)); throw new Error('kural'); }));
  assert.equal(s.sonrakiId('zimmet', 'Z-', 5), 'Z-' + '1'.padStart(5, '0'));
});

test('önekler ve tablolar birbirinin sayacını etkilemez', () => {
  const { s, ekle } = bosDepo();
  for (let i = 0; i < 3; i++) ekle('zimmet', s.sonrakiId('zimmet', 'Z-', 5));
  assert.equal(s.sonrakiId('sayim', 'S-', 4), 'S-' + '1'.padStart(4, '0'));
});
