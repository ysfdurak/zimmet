// Kurulum kılavuzundaki kullanıcı komutları gerçekten var mı? 22 Aralık 2026: kılavuz olmayan "ekle" komutunu veriyordu,
// araç da hata vermeden çıkıyordu; kurum ilk yöneticisini açamıyordu.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const KOK = new URL('..', import.meta.url).pathname;
const calistir = (dizin, ...arg) => spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'tools/kullanici.js', ...arg],
  { cwd: KOK, encoding: 'utf8', env: { ...process.env, DATA_DIR: dizin, ZIMMET_PAROLA: 'deneme-parola-2026', ZIMMET_PIN: '482913' } });

test('kılavuzdaki komutlar olduğu gibi çalışır', () => {
  const dizin = mkdtempSync(join(tmpdir(), 'zimmet-kilavuz-'));
  const satir = readFileSync(join(KOK, 'kurulum/KURULUM.md'), 'utf8').split('\n').find((s) => s.startsWith('**Kullanıcılar:**'));
  const komutlar = [...satir.matchAll(/`(?:docker exec -it zimmet node tools\/kullanici\.js|…) ((?:yonetici|amir|calisan|\w+) \d+ [^`]+)`/g)].map((m) => m[1]);
  assert.equal(komutlar.length, 3, satir);
  for (const k of komutlar) {
    const r = calistir(dizin, ...[...k.matchAll(/"([^"]+)"|(\S+)/g)].map((m) => m[1] ?? m[2]));
    assert.equal(r.status, 0, `${k}\n${r.stderr}`);
    assert.match(r.stdout, /Tamam:/, k);
  }
  assert.match(calistir(dizin, 'liste').stdout, /ayse@kurum\.com/);
});

test('bilinmeyen komut hata verir', () => {
  const r = calistir(mkdtempSync(join(tmpdir(), 'zimmet-kilavuz-')), 'ekle', 'ayse@kurum.com', 'Ayşe Koç', 'yonetici');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Bilinmeyen komut: ekle/);
});
