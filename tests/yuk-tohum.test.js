// Kurum yük testi tohumu (tools/yuk-kurum-tohum.mjs). 26 Aralık 2026: tohum sabit 600 çalışan açıyordu, ortak yük testi 1000
// sanal kullanıcıyı bu sicillere dağıtıyordu. Aynı sicili paylaşan iki sanal kullanıcı aynı teslimi kendi teslimi sayıp ikisi de
// iade etti (komşu kipinde POST /api/iade 57 hata: 409 "zaten iade edilmiş", 403 "senin üzerinde değil").
// Tohum çalışan aralığını ortak yük testinin kaydından alır (projeler.json "kisi" → YUK_KISI); verilmezse 1000 kişi.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';

const BETIK = new URL('../tools/yuk-kurum-tohum.mjs', import.meta.url).pathname;
const tohum = (ek = {}) => {
  const d = mkdtempSync(join(tmpdir(), 'zimmet-tohum-'));
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', BETIK], {
    encoding: 'utf8',
    env: { ...process.env, DATA_DIR: d, YUK_KURUM_TOHUM: '1', YUK_TESTI_ANAHTARI: 'test', YUK_KURUM_PAROLA: 'yuk-kurum-parola-2026', YUK_PIN: '482913', KIOSK_KODU: 'testkiosk2026', ...ek },
  });
  return { d, r };
};
const siciller = (d) => {
  const db = new DatabaseSync(join(d, 'zimmet.db'), { readOnly: true });
  try { return db.prepare("SELECT sicil FROM kisi WHERE kod LIKE 'K-Y%' ORDER BY CAST(sicil AS INTEGER)").all().map((k) => Number(k.sicil)); } finally { db.close(); }
};

test('tohum varsayılanda 1000 sanal kullanıcının her birine ayrı sicil açar (20001-21000)', () => {
  const { d, r } = tohum();
  try {
    assert.equal(r.status, 0, r.stderr);
    const s = siciller(d);
    assert.equal(s.length, 1000);
    assert.equal(s[0], 20001);
    assert.equal(s.at(-1), 21000);
    assert.equal(new Set(s).size, s.length, 'siciller tekil');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('tohum aralığı YUK_KISI\'dan alır; bozuk aralıkta durur', () => {
  const { d, r } = tohum({ YUK_KISI: 'sicil=30001-30005' });
  try {
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(siciller(d), [30001, 30002, 30003, 30004, 30005]);
  } finally { rmSync(d, { recursive: true, force: true }); }
  const bozuk = tohum({ YUK_KISI: 'sicil=21000-20001' });
  try { assert.notEqual(bozuk.r.status, 0, 'ters aralık kabul edilmemeli'); } finally { rmSync(bozuk.d, { recursive: true, force: true }); }
});
