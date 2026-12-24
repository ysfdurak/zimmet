// Kurum büyüyünce: uzun ekipman kodu, okuyucunun yazdığı etiket adresi, hasar sicili, vardiya saatleri (24 Aralık 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { VARDIYALAR, kodGecerli, vardiyaAyarla } from '../src/cekirdek/katalog.js';
import { vardiyaOf } from '../src/cekirdek/uretici.js';

const ORTAM = { APP_URL: 'http://127.0.0.1/', DEMO_MODE: 'false', KIOSK_KODU: 'kiosk1234567890abcd', DAKIKALIK_ISTEK: '5000' };
const tr = (s) => Date.parse(`${s}+03:00`);

/** 1.500 ekipman (dördü uzun kodlu), 600 kişi, 150.000 geçmiş teslim. */
async function buyukDepo(t) {
  const app = createApp({ config: loadConfig({ ...ORTAM, DATA_DIR: mkdtempSync(join(tmpdir(), 'zb-')) }) });
  const db = app.kurumStore, an = Date.now();
  db.run("INSERT INTO kisi (kod,sicil,ad,rol,vardiya,eposta,parola,aktif) VALUES ('K-Y1','10001','Y','yonetici',null,'y@f.test',?,1)", app.parolaOzeti('cok-gizli-parola-1'));
  const kod = ['T-100', 'EL-2024-0153', 'FL12', 'A-1'];
  for (let i = 1; kod.length < 1500; i++) kod.push(`TR-${String(i).padStart(4, '0')}`);
  db.islem(() => {
    for (let i = 0; i < 600; i++) db.run("INSERT INTO kisi (kod,sicil,ad,rol,vardiya,aktif) VALUES (?,?,?,'calisan',?,1)", `K-${i}`, String(20000 + i), `Kişi ${i}`, 1 + (i % 3));
    kod.forEach((k, i) => db.run("INSERT INTO ekipman (kod,tur,ad,bolge,durum,son_kontrol) VALUES (?,?,?,'Dolap','uygun',?)", k, ['terminal', 'telsiz'][i % 2], k, an - 864e6));
    for (let i = 0; i < 150000; i++) db.run("INSERT INTO zimmet (id,ekipman,kisi,alis,iade,iade_durumu,kalici) VALUES (?,?,?,?,?,'saglam',0)", `Z-${i}`, kod[i % kod.length], `K-${i % 600}`, an - (150000 - i) * 100000, an - (150000 - i) * 100000 + 2.5e7);
  });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const kok = `http://127.0.0.1:${srv.address().port}/api/`;
  const giris = await fetch(kok + 'giris', { method: 'POST', body: JSON.stringify({ eposta: 'y@f.test', parola: 'cok-gizli-parola-1' }) });
  const cookie = giris.headers.getSetCookie()[0].split(';')[0];
  return { db, git: (yol, govde) => fetch(kok + yol, { method: govde ? 'POST' : 'GET', headers: { cookie, 'content-type': 'application/json' }, body: govde && JSON.stringify(govde) }) };
}

test('büyük depo: uzun kodlu ekipman her kapıdan açılır, hasar sicili beklemez, 200 üstü ekipman sayılır', { timeout: 120_000 }, async (t) => {
  const { db, git } = await buyukDepo(t);
  for (const kod of ['T-100', 'EL-2024-0153', 'FL12']) {
    for (const yol of [`ekipman/${kod}`, `ekipman/${kod}/gecmis`, `qr/${kod}.svg`]) assert.equal((await git(yol)).status, 200, yol);
  }
  const plan = db.all("EXPLAIN QUERY PLAN SELECT count(*) FROM zimmet z WHERE z.ekipman = 'T-100' AND z.alis > 1").map((r) => r.detail).join();
  assert.match(plan, /USING COVERING INDEX zimmet_ekipman \(ekipman=\? AND alis>\?\)/);
  const bas = performance.now();
  assert.equal((await git('hasar')).status, 200);
  const sure = performance.now() - bas;
  assert.ok(sure < 1500, `hasar sicili ${Math.round(sure)} ms (dizinsizken saniyeler sürüyordu)`);
  const bulunan = db.all("SELECT kod FROM ekipman WHERE bolge = 'Dolap'").map((e) => e.kod);
  const sayim = await git('sayim', { bolge: 'Dolap', bulunan });
  assert.equal(sayim.status, 201, 'dolapta 200 üstü ekipman sayılabilmeli');
  assert.equal((await sayim.json()).bulunan, 1500);
});

test('kod kuralı', () => {
  for (const k of ['T-01', 'T-100', 'EL-2024-0153', 'FL12']) assert.ok(kodGecerli(k), k);
  for (const k of ['', 't-01', '-T1', 'T 1', 'Ş-01', 'A'.repeat(21), "T-1' OR 1", '../x', null]) assert.ok(!kodGecerli(k), String(k));
});

test('okuyucu etiketin adresini yazınca ekipman bulunur; benzer kodla karışmaz', () => {
  const kaynak = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const govde = /function okunanKod\(metin, kodlar\) \{[\s\S]*?\n\}/.exec(kaynak)[0];
  const okunanKod = new Function(`${govde}; return okunanKod;`)();
  const kodlar = ['T-01', 'T-010', 'T-100', 'EL-2024-0153', 'TS-03', 'E-1'];
  const adres = (k) => `https://zimmet.kurum.local/#/e/${k}?k=kiosk1234567890abcd`; // server/app.js: QR'ın içeriği
  for (const k of kodlar) {
    assert.equal(okunanKod(adres(k), kodlar), k, k);
    assert.equal(okunanKod(k.toLowerCase(), kodlar), k);
    assert.equal(okunanKod(adres(k).replace(/#/g, '3').replace(/\//g, '.').replace(/-/g, '*').replace(/:/g, 'Ş').replace('?', '_'), kodlar), k, 'okuyucunun klavye dili farklı');
  }
  assert.equal(okunanKod('T-99', kodlar), 'T-99', 'listede yoksa okunan kod olduğu gibi gösterilir');
  assert.equal(okunanKod(adres('T-99'), kodlar), 'T-99', 'listede olmayanın yalnız kodu yazılır, kiosk kodu ekrana düşmez');
  assert.equal(okunanKod('  ', kodlar), '');
});

test('vardiya saatleri kurumdan gelir; gece yarısını aşan vardiya doğru güne bağlanır', () => {
  try {
    vardiyaAyarla([7, 15, 23]);
    assert.deepEqual(vardiyaOf(tr('2026-12-24T02:00')), { no: 3, bas: tr('2026-12-23T23:00'), bit: tr('2026-12-24T07:00') });
    assert.deepEqual(vardiyaOf(tr('2026-12-24T07:30')), { no: 1, bas: tr('2026-12-24T07:00'), bit: tr('2026-12-24T15:00') });
    assert.equal(vardiyaOf(tr('2026-12-24T23:00')).no, 3);
    vardiyaAyarla([7.5, 19.5]);
    assert.deepEqual(vardiyaOf(tr('2026-12-24T03:00')), { no: 2, bas: tr('2026-12-23T19:30'), bit: tr('2026-12-24T07:30') });
  } finally { vardiyaAyarla(); }
  assert.deepEqual(VARDIYALAR.map((v) => [v.bas, v.bit]), [[8, 16], [16, 24], [0, 8]]);
  assert.deepEqual(loadConfig({ ...ORTAM, VARDIYA_SAATLERI: '07:30, 15:30,23:30' }).vardiyaBaslari, [7.5, 15.5, 23.5]);
  for (const x of ['7', '07:00', '07:00,07:00', '25:00,08:00', 'a,b']) assert.ok(loadConfig({ ...ORTAM, VARDIYA_SAATLERI: x }).errors.some((h) => h.startsWith('VARDIYA_SAATLERI')), x);
});

test('kurulum örneği: istek sınırı ve ters vekil başlığı bir vardiya girişini kaldırır', () => {
  const ornek = readFileSync(new URL('../kurulum/.env.ornek', import.meta.url), 'utf8');
  assert.ok(Number(/^DAKIKALIK_ISTEK=(\d+)$/m.exec(ornek)[1]) >= 2000);
  assert.match(readFileSync(new URL('../kurulum/KURULUM.md', import.meta.url), 'utf8'), /X-Forwarded-For \$remote_addr/);
});
