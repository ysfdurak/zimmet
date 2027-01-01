// Güvenlik kuralı (1 Ocak 2027): açık hasarı olan ekipman hangi yoldan gelirse gelsin onarım (araçta İSG onayı) olmadan "uygun"
// olmaz; hasarı bildiren kendisi açamaz. Ana dalda "bulundu, hasarlı" iadesi bildireni unutturuyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStore } from '../server/store.js';
import { servisOlustur } from '../server/servis.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { TURLER } from '../src/cekirdek/katalog.js';

const an = Date.parse('2026-12-18T10:00:00+03:00'), SAAT = 3_600_000;
const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, YONETICI = { rol: 'yonetici', kisi: 'K-NBOZKURT' }, ISG = { rol: 'isg', kisi: 'K-ESAHIN' };
const ac = { durum: 'uygun', not: 'Onarıldı, denendi', yetkiliMuayene: true };

/** Türden boşta bir ekipman; saat yalnız ilerle() ile değişir (aynı milisaniyede yazılan olaylar da denenir). */
function alan(tur) {
  let t = an, no = 99000;
  const store = openStore(':memory:');
  alaniDoldur(store, an);
  const servis = servisOlustur({ store, simdi: () => t, demo: true });
  const kod = store.get("SELECT kod FROM ekipman e WHERE tur = ? AND durum = 'uygun' AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.ekipman = e.kod AND z.iade IS NULL) ORDER BY kod", tur)?.kod;
  const ilerle = (ms) => { t += ms; };
  if (kod) store.run('UPDATE ekipman SET son_kontrol = ?, son_uygunsuz = NULL WHERE kod = ?', an, kod);
  return { store, servis, kod, ilerle, durum: () => store.get('SELECT durum FROM ekipman WHERE kod = ?', kod).durum,
    ver: () => { const id = `Z-${no++}`; store.run("INSERT INTO zimmet (id, ekipman, kisi, alis) VALUES (?, ?, 'K-O04', ?)", id, kod, t); ilerle(13 * SAAT); return id; } };
}
const kayipYaz = (a, z) => { a.servis.kayipKarar(AMIR, z, { karar: 'kayip', not: 'Her yerde arandı', fotolar: ['bos-dolap'] }); a.ilerle(1000); };
const SAHNE = ['ekran-catlak', 'anten-kirik', 'catal-catlak', 'kemer-yipranma'];
const turler = TURLER.map((t) => t.kod).filter((k) => alan(k).kod);

test('her türde denenecek ekipman var', () => assert.ok(turler.length >= 6, turler.join()));

for (const tur of turler) {
  const arac = ['forklift', 'reach', 'transpalet'].includes(tur);
  test(`${tur}: açık hasar kayıp → bulundu yoluyla kapanmaz, onarımla kapanır`, () => {
    for (const olay of ['hasar', 'eksik', 'kullanim_disi']) {
      const a = alan(tur), z = a.ver();
      a.store.run('INSERT INTO olay (tarih, ekipman, tur, not_metni, kim) VALUES (?, ?, ?, ?, ?)', an + SAAT, a.kod, olay, 'Çatlak', YONETICI.kisi);
      kayipYaz(a, z);
      a.servis.durumDegistir(AMIR, a.kod, { durum: 'uygun', not: 'Dolabın arkasında bulundu' });
      assert.equal(a.durum(), 'kullanim_disi', olay);
      a.ilerle(1000);
      if (olay !== 'kullanim_disi' && !arac) assert.throws(() => a.servis.durumDegistir(YONETICI, a.kod, ac), (e) => e.kod === 'kendi_hasari', 'bulunmak bildireni unutturmaz');
      if (arac) assert.throws(() => a.servis.durumDegistir(AMIR, a.kod, ac), (e) => e.kod === 'isg_onayi');
      a.servis.durumDegistir(arac ? ISG : AMIR, a.kod, ac);
      assert.equal(a.durum(), 'uygun');
      // Onarımdan sonra yeniden kaybolup bulunan ekipman bekletilmez
      a.ilerle(1000); kayipYaz(a, a.ver());
      a.servis.durumDegistir(AMIR, a.kod, { durum: 'uygun', not: 'Rampada bulundu' });
      assert.equal(a.durum(), 'uygun');
    }
  });

  test(`${tur}: "bulundu, hasarlı" iadesini alan kendisi açamaz; başkası açar`, () => {
    const a = alan(tur), z = a.ver();
    a.servis.kayipKarar(AMIR, z, { karar: 'bulundu', durum: 'hasarli', not: 'Köşesi çatlak', fotolar: SAHNE.slice(0, 3) });
    assert.equal(a.durum(), 'kullanim_disi');
    a.ilerle(1000);
    assert.throws(() => a.servis.durumDegistir(AMIR, a.kod, ac), (e) => e.kod === (arac ? 'isg_onayi' : 'kendi_hasari'));
    a.servis.durumDegistir(arac ? ISG : YONETICI, a.kod, ac);
    assert.equal(a.durum(), 'uygun');
  });
}

test('ekipman durumunu yalnız durumYaz yazar', () => {
  const s = readFileSync(new URL('../server/servis.js', import.meta.url), 'utf8');
  assert.equal(s.match(/UPDATE\s+ekipman\s+SET\s+durum\b/gi).length, 1);
});
