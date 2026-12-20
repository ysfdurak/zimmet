// Büyüyen tablolarda sık çağrılan sorgular tabloyu baştan sona okumaz; kurum girişi tek yazma işlemidir.
// Kalkan'da gece yük testinde (19 Aralık 2026) kurum kipinde p95 600 ms'ye çıktı: pano sayımları büyüyen tabloları tam
// tarıyordu, her girişte `DELETE FROM oturum WHERE bitis < ?` dizinsiz tam tarama yapıyordu ve silme + oturum + denetim
// üç ayrı yazma (üç diske eşitleme) idi. Zimmet'te aynı giriş kalıbı ve pano sayımları (zimmet kalici/alis, olay tur/tarih)
// vardı. Bu test giriş, pano ve envanterde geçen her SQL'in sorgu planına bakar: büyüyen tablolarda (zimmet, olay, oturum,
// denetim) tam tarama olmamalı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';

const BUYUYEN = ['zimmet', 'olay', 'oturum', 'denetim'];
const SAAT = 3_600_000;
const PAROLA = 'cok-gizli-parola-2';

async function kurum(t) {
  const config = loadConfig({ DATA_DIR: mkdtempSync(join(tmpdir(), 'zimmet-buyuk-')), APP_URL: 'http://127.0.0.1/', DEMO_MODE: 'false', KIOSK_KODU: 'depokiosk2026qr', DAKIKALIK_ISTEK: '5000' });
  assert.deepEqual(config.errors, []);
  const app = createApp({ config });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); app.kapat(); });
  const kok = `http://127.0.0.1:${srv.address().port}`;
  const db = app.kurumStore;
  db.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya, eposta, parola) VALUES (?, ?, ?, ?, ?, ?, ?)', 'K-Y10001', '10001', 'Nur Bozkurt', 'yonetici', null, 'nur@firma.test', app.parolaOzeti(PAROLA));
  const tarayici = () => {
    let cerez = '';
    return async (yol, govde) => {
      const r = await fetch(kok + yol, { method: govde === undefined ? 'GET' : 'POST', headers: { ...(cerez ? { cookie: cerez } : {}), 'content-type': 'application/json' }, body: govde === undefined ? undefined : JSON.stringify(govde) });
      for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); cerez = [...cerez.split('; ').filter((x) => x && !x.startsWith(kv.split('=')[0] + '=')), kv].join('; '); }
      await r.text();
      return { durum: r.status };
    };
  };
  return { db, tarayici };
}

/** Store üzerinden geçen her sorguyu parametresiyle kaydeder. */
function izle(store) {
  const gorulen = [];
  for (const ad of ['all', 'get', 'run']) {
    const eski = store[ad];
    store[ad] = (sql, ...p) => { gorulen.push([sql, p]); return eski(sql, ...p); };
  }
  return gorulen;
}

/** Büyüyen tabloyu tam tarayan sorgular (dizin sırasıyla ilk N satırı okuyan LIMIT'li sorgu serbest). */
function planSorunlari(store, gorulen) {
  const sorun = new Set();
  for (const [sql, p] of gorulen) {
    if (!/^\s*(SELECT|UPDATE|DELETE)/i.test(sql)) continue;
    const tablolar = BUYUYEN.filter((t) => new RegExp(`\\b${t}\\b`).test(sql));
    if (!tablolar.length) continue;
    const adlar = new Set(tablolar);
    for (const m of sql.matchAll(/\b(zimmet|olay|oturum|denetim)\s+(?:AS\s+)?([a-z])\b/gi)) adlar.add(m[2]);
    const plan = store.db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...p).map((r) => r.detail);
    for (const d of plan) {
      const m = /^SCAN (\w+)(?:.* INDEX (\w+))?/.exec(d);
      if (!m || !adlar.has(m[1])) continue;
      if (m[2] && /\bLIMIT\b/i.test(sql)) continue;
      sorun.add(`${d}  ←  ${sql.replace(/\s+/g, ' ').slice(0, 140)}`);
    }
  }
  return [...sorun];
}

test('kurum girişi oturum tablosunu taramaz ve tek yazma işlemiyle oturum açar', async (t) => {
  const s = await kurum(t);
  const db = s.db;
  const an = Date.now();
  db.islem(() => { for (let i = 0; i < 5000; i++) db.run('INSERT INTO oturum (ozet, kisi, bitis) VALUES (?, ?, ?)', `eski-${i}`, 'K-Y10001', an + (i % 2 ? 1 : -1) * SAAT); });
  const gorulen = izle(db);
  let islem = 0;
  const eskiIslem = db.islem;
  db.islem = (fn) => { islem++; return eskiIslem.call(db, fn); };
  const b = s.tarayici();
  assert.equal((await b('/api/giris', { eposta: 'nur@firma.test', parola: PAROLA })).durum, 200);
  // Süresi geçmiş oturum silme + yeni oturum + denetim satırı: üç ayrı diske yazma (fsync) yerine bir işlem
  const yazma = gorulen.filter(([sql]) => /^\s*(INSERT|UPDATE|DELETE)/i.test(sql) && /oturum/.test(sql));
  assert.ok(yazma.length === 2 && islem === 1, `giriş yazmaları tek işlemde olmalı (işlem: ${islem}, oturum yazması: ${yazma.length})`);
  assert.equal(db.get('SELECT count(*) n FROM oturum WHERE bitis < ?', an).n, 0, 'süresi geçmiş oturumlar silindi');
  assert.deepEqual(planSorunlari(db, gorulen), []);
});

test('pano ve envanter sayımları zimmet ve olay tablolarını taramaz', async (t) => {
  const s = await kurum(t);
  const b = s.tarayici();
  assert.equal((await b('/api/giris', { eposta: 'nur@firma.test', parola: PAROLA })).durum, 200);
  const gorulen = izle(s.db);
  assert.equal((await b('/api/pano')).durum, 200);
  assert.equal((await b('/api/envanter')).durum, 200);
  assert.ok(gorulen.some(([sql]) => /FROM olay WHERE tur/.test(sql)), 'pano sayımları izlendi');
  assert.deepEqual(planSorunlari(s.db, gorulen), []);
});

test('eski veritabanı açılınca oturum, zimmet ve olay dizinleri kurulur', async () => {
  const { openStore } = await import('../server/store.js');
  const dosya = join(mkdtempSync(join(tmpdir(), 'zimmet-dizin-')), 'z.db');
  let s = openStore(dosya);
  s.db.exec('DROP INDEX oturum_bitis; DROP INDEX zimmet_alis; DROP INDEX olay_tur; PRAGMA user_version = 1');   // önceki sürümün dosyası
  s.close();
  s = openStore(dosya);
  const dizinler = s.db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('oturum_bitis', 'zimmet_alis', 'olay_tur') ORDER BY name").all().map((r) => r.name);
  assert.deepEqual(dizinler, ['olay_tur', 'oturum_bitis', 'zimmet_alis']);
  s.close();
});
