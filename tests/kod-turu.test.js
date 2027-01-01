// Ekipman kodu metin yerine dizi gönderilince beş uç 5xx "sunucu hatası" veriyordu (1 Ocak 2027).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { kodGecerli } from '../src/cekirdek/katalog.js';

test('metin olmayan ekipman kodu 404 alır; metin olan çalışır', async (t) => {
  const app = createApp({ config: loadConfig({ DEMO_MODE: 'true', DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-kod-')), APP_URL: 'http://127.0.0.1/' }) });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const kok = `http://127.0.0.1:${srv.address().port}/api/`;
  const post = (yol, g, cookie = '') => fetch(kok + yol, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(g) });
  const alan = (await post('demo', {})).headers.getSetCookie()[0].split(';')[0];
  const cerez = `${alan}; zimmet_rol=yonetici`;
  const kisi = (await (await fetch(`${kok}kalici`, { headers: { cookie: cerez } })).json()).kisiler[0].kod;
  for (const yol of ['teslim/on', 'teslim', 'iade', 'liste', 'kalici']) {
    for (const ekipman of [['T-01'], { a: 1 }, 5, null, undefined]) {
      const r = await post(yol, { ekipman, kisi, cevaplar: {} }, cerez);
      assert.deepEqual([r.status, (await r.json()).hata], [404, 'Ekipman kodu geçersiz.'], `${yol} ${JSON.stringify(ekipman)}`);
    }
  }
  assert.equal((await post('teslim/on', { ekipman: 'T-01' }, cerez)).status, 200);
  assert.ok(kodGecerli('T-01') && !kodGecerli('') && !kodGecerli(undefined));
});
