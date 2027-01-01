// tools/kullanici.js pasif: aynı kişi iki sicille kayıtlıysa (çalışan ve amir) ikincisi açık kalıyor, söylenmiyordu (1 Ocak 2027).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('pasif komutu aynı adlı etkin ikinci sicili söyler, kapatmaz', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zimmet-kullanici-'));
  const calis = (...a) => execFileSync(process.execPath, ['tools/kullanici.js', ...a], {
    cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, DATA_DIR: dir, ZIMMET_PIN: '482913', ZIMMET_PAROLA: 'deneme-parolasi-1' } });
  try {
    calis('calisan', '20417', 'Ali Işık', '1');
    calis('amir', '10101', 'ALİ  IŞIK', 'ali@ornek.test', '1');
    calis('calisan', '20418', 'Ali Işıklı', '1');
    const c = calis('pasif', '20417');
    assert.match(c, /Pasif yapıldı/);
    assert.match(c, /aynı adlı etkin kayıt var: ALİ {2}IŞIK \(sicil 10101, [^)]+\)\. Aynı kişiyse: node tools\/kullanici\.js pasif 10101/);
    assert.doesNotMatch(c, /20418/);
    assert.doesNotMatch(calis('liste').split('\n').find((x) => x.startsWith('10101')), /PASİF/);
    assert.doesNotMatch(calis('pasif', '10101'), /Dikkat/, 'kapalı ikinci kayıt söylenmez');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
