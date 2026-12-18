// Sentetik veri: tekrarlanabilir, tutarlı (çakışma yok, geleceğe kayıt yok) ve hikâyeler yerinde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';

const AMIR = { rol: 'amir', kisi: 'K-AKOC' };

function alan(simdi) {
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  return { store, servis: servisOlustur({ store, simdi: () => simdi, demo: true }) };
}

test('aynı an aynı veri; günün her saatinde tutarlı', () => {
  const a = alan(Date.UTC(2026, 10, 27, 11)), b = alan(Date.UTC(2026, 10, 27, 11));
  assert.deepEqual(a.store.all('SELECT * FROM zimmet'), b.store.all('SELECT * FROM zimmet'));
  for (let saat = 0; saat < 24; saat += 2) {
    const simdi = Date.UTC(2026, 10, 27, saat, 17);
    const { store } = alan(simdi);
    const z = store.all('SELECT * FROM zimmet ORDER BY ekipman, alis');
    for (let i = 1; i < z.length; i++) {
      if (z[i].ekipman !== z[i - 1].ekipman) continue;
      assert.ok(z[i - 1].iade != null && z[i - 1].iade <= z[i].alis, `${saat}: ${z[i].ekipman} üst üste zimmet`);
    }
    assert.equal(store.get('SELECT count(*) n FROM zimmet WHERE alis > ? OR iade > ?', simdi, simdi).n, 0, `${saat}: gelecekte kayıt`);
    assert.equal(store.all("SELECT z.kisi, e.tur, count(*) n FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE z.iade IS NULL AND z.kalici = 0 GROUP BY 1, 2 HAVING n > 1").length, 0, `${saat}: 3. kapıyı ihlal eden açık zimmet`);
    assert.equal(store.get("SELECT count(*) n FROM zimmet z JOIN ekipman e ON e.kod = z.ekipman WHERE z.iade IS NULL AND e.durum != 'uygun'").n, 0, `${saat}: kullanım dışı ekipman birinin üzerinde`);
  }
});

test('hikâyeler: T-07 hasar sicili, TS-03 kayıp şüphesi, Volkan ve Kemal belgeleri, FL-07 ve YK-02', () => {
  const simdi = Date.UTC(2026, 10, 27, 11);
  const { servis } = alan(simdi);
  const h = servis.hasarSicili(AMIR);
  assert.equal(h.satirlar[0].kod, 'T-07');
  assert.equal(h.satirlar[0].hasar, 3);
  const v = servis.vardiya(AMIR);
  assert.ok(v.acik.some((z) => z.ekipman === 'TS-03' && z.grup === 'kayip'));
  // Volkan 2. vardiyada: 1. vardiyanın amiri onun belge satırını görmez, yönetici görür (18 Aralık 2026 kararı)
  assert.ok(!v.belgeUyari.some((b) => b.kisi === 'K-O09'));
  assert.ok(servis.vardiya({ rol: 'yonetici', kisi: 'K-NBOZKURT' }).belgeUyari.some((b) => b.kisi === 'K-O09' && b.durum === 'doldu'));
  assert.ok(v.belgeUyari.some((b) => b.kisi === 'K-O04' && b.durum === 'yaklasiyor'));
  assert.deepEqual(v.kullanimDisi.map((e) => e.kod).sort(), ['FL-07', 'T-07']);
  assert.ok(v.kontrolUyari.some((k) => k.kod === 'YK-02' && k.durum === 'gecti'));
  assert.equal(servis.teslimKontrolu('K-O09', 'FL-03').kapi, 2, 'Volkan forklift alamaz');
  assert.equal(servis.teslimKontrolu('K-O04', 'FL-03').alabilir, true, 'Kemal (demo turu) alabilir');
});
