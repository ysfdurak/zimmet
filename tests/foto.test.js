// Fotoğraf temizliği: konum ve cihaz verisi görüntünün başında, taramalar arasında ya da bitişinden sonra olabilir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eskiFotolariTemizle, fotoTemizle } from '../server/foto.js';

const p = (...x) => Buffer.from(x);
const app0 = p(0xff, 0xe0, 0, 4, 1, 2), sos = p(0xff, 0xda, 0, 4, 1, 2), dht = p(0xff, 0xc4, 0, 4, 9, 9), son = p(0xff, 0xd9);
const veri = p(0x10, 0xff, 0x00, 0x20, 0xff, 0xd0, 0x30); // FF00 kaçışı ve RST0 görüntünün parçası
const exif = Buffer.concat([p(0xff, 0xe1, 0, 15), Buffer.from('Exif GPS41.01')]);
const temiz = Buffer.concat([p(0xff, 0xd8), app0, sos, veri, dht, sos, veri, son]);
const ekli = Buffer.concat([temiz, p(0xff, 0xd8), exif, sos, veri, son, Buffer.from('MotionPhoto GPS41.0123N')]);

test('JPEG: ilk görüntünün bitişinden sonrası atılır; çok taramalı görüntü bozulmaz', () => {
  assert.deepEqual(fotoTemizle(ekli).veri, temiz);
  assert.deepEqual(fotoTemizle(temiz).veri, temiz);
  const arada = Buffer.concat([p(0xff, 0xd8), app0, sos, veri, exif, sos, veri, son]);
  assert.ok(!fotoTemizle(arada).veri.includes('GPS41'));
});

test('diskteki eski fotoğraflar açılışta bir kez temizlenir; bozuk dosya olduğu gibi kalır', () => {
  const k = mkdtempSync(join(tmpdir(), 'foto-')), isaret = join(mkdtempSync(join(tmpdir(), 'isaret-')), 'bitti');
  writeFileSync(join(k, 'F-00001.jpg'), ekli);
  writeFileSync(join(k, 'F-00002.jpg'), 'bozuk');
  assert.equal(eskiFotolariTemizle(k, isaret), 1);
  assert.deepEqual(readFileSync(join(k, 'F-00001.jpg')), temiz);
  assert.equal(readFileSync(join(k, 'F-00002.jpg'), 'utf8'), 'bozuk');
  assert.ok(existsSync(isaret));
  assert.equal(eskiFotolariTemizle(k, isaret), 0);
});
