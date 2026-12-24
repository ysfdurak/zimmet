// 24 Aralık 2026 denetimi, ikinci bölüm. ZIM-06: bütün depo için saatte 30 fotoğraf sınırı dolunca hasarlı iade yapılamıyordu.
// ZIM-08: örnek hasar notları İngilizcede Türkçe kalmasın.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { mcpTalimati } from '../server/mcp.js';
import { dilde } from '../server/i18n.js';

const KOD = 'kiosk1234567890abcd', PAROLA = 'cok-gizli-parola-1';
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 4, 1, 2]), Buffer.from('x'.repeat(16)), Buffer.from([0xff, 0xd9])]);

async function kur(t, ek = {}) {
  let an = Date.parse('2026-12-24T10:00:00+03:00');
  const config = loadConfig({ APP_URL: 'http://127.0.0.1/', DEMO_MODE: 'false', KIOSK_KODU: KOD, DAKIKALIK_ISTEK: '5000', DATA_DIR: mkdtempSync(join(tmpdir(), 'zd-')), ...ek });
  assert.deepEqual(config.errors, []);
  const app = createApp({ config, simdi: () => an }), db = app.kurumStore;
  for (const [kod, sicil, rol, v, e] of [['K-Y1', '10001', 'yonetici', null, 'y@f.test'], ['K-A1', '10101', 'amir', 1, 'a@f.test']]) db?.run('INSERT INTO kisi (kod,sicil,ad,rol,vardiya,eposta,parola,aktif) VALUES (?,?,?,?,?,?,?,1)', kod, sicil, kod, rol, v, e, app.parolaOzeti(PAROLA));
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  /** Bir tarayıcı: çerezlerini tutar. Hepsi aynı ağdan (127.0.0.1) gelir. */
  const tarayici = () => {
    const c = new Map();
    return async (yol, govde) => {
      const r = await fetch(`http://127.0.0.1:${srv.address().port}${yol}`, { method: govde === undefined ? 'GET' : 'POST', body: govde === undefined || Buffer.isBuffer(govde) ? govde : JSON.stringify(govde), headers: { cookie: [...c].map((x) => x.join('=')).join('; ') } });
      for (const x of r.headers.getSetCookie()) c.set(...x.split(';')[0].split(/=(.*)/s, 2));
      return { durum: r.status, veri: await r.json().catch(() => null) };
    };
  };
  return { tarayici, db, ilerlet: (ms) => { an += ms; } };
}
const SAAT = 3_600_000, FOTO = `/api/fotograf?k=${KOD}`;
const doldur = async (b, n) => { let gecen = 0; for (let i = 0; i < n; i++) if ((await b(FOTO, JPG)).durum === 201) gecen++; return gecen; };

test('ZIM-06: etiket kodunu bilen biri sınırı doldursa da girişli amir ve öteki kiosk fotoğraf yükler', async (t) => {
  const { tarayici, ilerlet } = await kur(t);
  const kiosk = tarayici(), kotu = tarayici(), amir = tarayici();
  await kiosk('/api/oturum'); await kotu('/api/oturum');
  assert.equal((await amir('/api/giris', { eposta: 'a@f.test', parola: PAROLA })).durum, 200);
  ilerlet(2 * SAAT); // iki tarayıcı da tanınan cihaz
  assert.equal(await doldur(kotu, 70), 60, 'bir cihaz saatte en çok 60');
  assert.equal((await kiosk(FOTO, JPG)).durum, 201, 'öteki kiosk etkilenmez');
  assert.equal((await amir('/api/fotograf', JPG)).durum, 201);
  ilerlet(SAAT + 1000);
  assert.equal((await kotu(FOTO, JPG)).durum, 201, 'bir saat sonra açılır');
});

test('ZIM-06: çerez atan saldırgan ağ payının yarısını doldurur; tanınan kiosk ve girişli kişi devam eder', async (t) => {
  const { tarayici, ilerlet } = await kur(t, { SAATLIK_FOTO_AG: '40' });
  const kiosk = tarayici(), amir = tarayici();
  await kiosk('/api/oturum'); await amir('/api/giris', { eposta: 'a@f.test', parola: PAROLA });
  ilerlet(2 * SAAT);
  let gecen = 0;
  for (let i = 0; i < 40; i++) if ((await tarayici()(FOTO, JPG)).durum === 201) gecen++;
  assert.equal(gecen, 20);
  assert.equal(await doldur(kiosk, 25), 20, 'kalan pay tanınan cihaza');
  assert.equal((await amir('/api/fotograf', JPG)).durum, 201, 'girişli kişi ağ payından yemez, ona takılmaz');
});

test('ZIM-06: tutmayan yükleme paydan yemez; uydurma çerez tanınmaz; kodsuz yükleme yine kapalı', async (t) => {
  const { tarayici } = await kur(t, { SAATLIK_FOTO: '3', SAATLIK_FOTO_AG: '10' });
  const b = tarayici(); await b('/api/oturum');
  for (let i = 0; i < 6; i++) assert.equal((await b(FOTO, Buffer.from('resim değil'))).durum, 400);
  assert.equal(await doldur(b, 5), 3);
  assert.equal((await tarayici()('/api/fotograf', JPG)).durum, 403);
});

test('ZIM-08: örnek alandaki her hasar, onarım ve kullanım dışı notunun İngilizcesi var', async (t) => {
  const { tarayici } = await kur(t, { DEMO_MODE: 'true', KIOSK_KODU: '' });
  const b = tarayici();
  await b('/api/demo', {}); await b('/api/rol', { rol: 'yonetici' });
  const notlar = new Set();
  for (const e of (await b('/api/envanter')).veri.ekipmanlar) {
    if (e.durumNotu) notlar.add(e.durumNotu);
    const g = (await b(`/api/ekipman/${e.kod}/gecmis`)).veri;
    for (const x of [...(g.olaylar ?? []), ...(g.zimmetler ?? [])]) for (const n of [x.not, x.teslimNotu]) if (n) notlar.add(n);
  }
  assert.ok(notlar.size >= 8, `yalnız ${notlar.size} not okundu`);
  const eksik = [...notlar].filter((n) => dilde('en', () => __d(n)) === n);
  assert.deepEqual(eksik, []);
});

test('MCP talimatı kurumda kurgusal şirketi anlatmaz (Arıza Defteri AD-09 türdeşi)', () => {
  assert.match(mcpTalimati(true), /Yıldız Ev & Yaşam/);
  assert.doesNotMatch(mcpTalimati(false), /Yıldız Ev/);
});
