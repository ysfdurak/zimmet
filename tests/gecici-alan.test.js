// Yük testi (Aralık 2026): demo alanı geçici kipte (TRUNCATE, synchronous=OFF), kurum dosyası WAL'da kalır.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SEMA_OZETI, openStore } from '../server/store.js';

test('demo alanı geçici kipte, kurum dosyası WAL ve tam eşitlemede', () => {
  const d = mkdtempSync(join(tmpdir(), 'gecici-'));
  const demo = openStore(join(d, 'demo.db'), { gecici: true });
  const kurum = openStore(join(d, 'kurum.db'));
  try {
    assert.equal(demo.db.prepare('PRAGMA journal_mode').get().journal_mode, 'truncate');
    assert.equal(demo.db.prepare('PRAGMA synchronous').get().synchronous, 0);
    assert.equal(kurum.db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
    assert.equal(kurum.db.prepare('PRAGMA synchronous').get().synchronous, 2);
  } finally { demo.close(); kurum.close(); }
});

// 15 Aralık 2026: 1000 ziyaretçide alanı yeniden açmak işlemcinin %19'uydu; her açılış bütün şemayı yeniden derliyordu.
test('şeması güncel dosyada şema yeniden çalışmaz; eski ya da sürümsüz dosyada çalışır', () => {
  const d = mkdtempSync(join(tmpdir(), 'sema-'));
  for (const gecici of [true, false]) {
    const yol = join(d, `${gecici}.db`);
    openStore(yol, { gecici }).close();
    const surum = (v) => { const h = new DatabaseSync(yol); if (v !== undefined) h.exec(`PRAGMA user_version = ${v}`); const s = h.prepare('PRAGMA user_version').get().user_version; h.close(); return s; };
    const tabloVar = (s) => !!s.get("SELECT 1 FROM sqlite_master WHERE name = 'olay_ekipman'");
    assert.equal(surum(), SEMA_OZETI);

    const ham = new DatabaseSync(yol); ham.exec('DROP INDEX olay_ekipman'); ham.close();
    let s = openStore(yol, { gecici });
    assert.equal(tabloVar(s), false, 'güncel dosyada şema atlanır');
    assert.equal(s.db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1, 'bağlantı ayarı her açılışta verilir');
    assert.equal(s.db.prepare('PRAGMA busy_timeout').get().timeout, 5000);
    s.close();

    surum(0); // önceki sürümün dosyası
    s = openStore(yol, { gecici });
    assert.equal(tabloVar(s), true, 'sürümü tutmayan dosyada şema ve göçler çalışır');
    s.close();
    assert.equal(surum(), SEMA_OZETI);
  }
});
