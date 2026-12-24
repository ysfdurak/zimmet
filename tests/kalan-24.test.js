// 24 Aralık 2026 denetimi, ikinci tur. Yanıtı kaybolan ya da iki kez basılan teslim: ekipman kişinin üzerindeyken ekran
// "teslim edilmedi" diyor, amirin "kim neden alamadı" listesine engel düşüyordu. ZIM-09: README'de dil çelişkisi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';

function kur() {
  const saat = { an: Date.parse('2026-12-24T09:00:00+03:00') };
  const store = openStore(join(mkdtempSync(join(tmpdir(), 'zimmet-k24-')), 'a.db'));
  alaniDoldur(store, saat.an);
  const servis = servisOlustur({ store, simdi: () => saat.an });
  /** Kontrol listesi olan, boşta bir araç ve onu alabilen kişi */
  const cift = () => {
    for (const e of servis.kiosk(true).ekipmanlar.filter((x) => x.liste.length && !x.kimde && x.durum === 'uygun')) {
      for (const k of store.all("SELECT kod FROM kisi WHERE rol = 'calisan'")) if (servis.teslimKontrolu(k.kod, e.kod).alabilir) return { kisi: k.kod, e, cevaplar: Object.fromEntries(e.liste.map((m) => [m, true])) };
    }
    throw new Error('uygun çift yok');
  };
  const say = (t) => store.get(`SELECT count(*) n FROM ${t}`).n;
  return { saat, store, servis, cift, say };
}

test('aynı teslim iki kez gönderilirse tek kayıt olur, ikinci yanıt da "teslim edildi" der, engel yazılmaz', () => {
  const { saat, servis, cift, say } = kur(), { kisi, e, cevaplar } = cift();
  const ilk = servis.teslimAl(kisi, { ekipman: e.kod, cevaplar });
  assert.equal(ilk.tamam, true);
  const once = [say('zimmet'), say('engel'), say('denetim')];
  saat.an += 40_000;
  const ikinci = servis.teslimAl(kisi, { ekipman: e.kod, cevaplar });
  assert.deepEqual({ ...ikinci, tekrar: undefined }, { ...ilk, tekrar: undefined });
  assert.equal(ikinci.tekrar, true);
  assert.equal(servis.teslimOn(kisi, e.kod).gecti, false, 'ikinci kez alınamaz');
  assert.deepEqual([say('zimmet'), say('engel'), say('denetim')], once);
});

test('tekrar koruması kuralları gevşetmez: başkası alamaz, "hayır" ve eski teslim tekrar sayılmaz, iade sonrası yeni kayıt açılır', () => {
  const { saat, store, servis, cift, say } = kur(), { kisi, e, cevaplar } = cift();
  const id = servis.teslimAl(kisi, { ekipman: e.kod, cevaplar }).id;
  const baska = store.get("SELECT kod FROM kisi WHERE rol = 'calisan' AND kod != ?", kisi).kod, engel = say('engel');
  const r = servis.teslimAl(baska, { ekipman: e.kod, cevaplar });
  assert.deepEqual([r.tamam, r.kapi, say('engel')], [false, 1, engel + 1], 'başkasının denemesi hâlâ engeldir');
  assert.equal(servis.teslimAl(kisi, { ekipman: e.kod, cevaplar: { ...cevaplar, [e.liste[0]]: false } }).tamam, false);
  saat.an += 11 * 60_000;
  const gec = servis.teslimAl(kisi, { ekipman: e.kod, cevaplar });
  assert.deepEqual([gec.tamam, gec.neden.includes('zaten sende')], [false, true]);
  servis.iade(kisi, 'calisan', { ekipman: e.kod, durum: 'saglam' });
  const yeni = servis.teslimAl(kisi, { ekipman: e.kod, cevaplar });
  assert.ok(yeni.tamam && yeni.id !== id && !yeni.tekrar);
});

test('ZIM-09: README arayüz dilini tek biçimde söyler', () => {
  const m = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.ok(!/Arayüz Türkçedir/.test(m) && /Arayüz Türkçe ve İngilizce/.test(m));
});
