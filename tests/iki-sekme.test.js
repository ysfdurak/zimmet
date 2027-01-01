// İade ekranda görülen zimmete bağlıdır (1 Ocak 2027): amirin açık kalan "Adına iade al" formundan gönderilen hasar, ekipmanı
// o arada devralan başka kişinin adına yazılıyor, onun zimmeti kapanıyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { servisOlustur } from '../server/servis.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { turBul } from '../src/cekirdek/katalog.js';

const an = Date.parse('2026-12-18T10:00:00+03:00');
const AMIR = 'K-AKOC';

function alan() {
  let t = an;
  const store = openStore(':memory:');
  alaniDoldur(store, an);
  const servis = servisOlustur({ store, simdi: () => (t += 1000), demo: true });
  const kod = servis.kiosk(true).ekipmanlar.find((e) => e.tur === 'terminal' && !e.kimde && e.gorunen === 'bosta').kod;
  const [ilk, sonra] = store.all("SELECT kod FROM kisi k WHERE rol = 'calisan' AND aktif = 1 AND NOT EXISTS (SELECT 1 FROM zimmet z WHERE z.kisi = k.kod AND z.iade IS NULL)").map((k) => k.kod);
  const al = (kisi) => { const r = servis.teslimAl(kisi, { ekipman: kod, cevaplar: Object.fromEntries(turBul('terminal').liste.map((m) => [m, true])) }); assert.equal(r.tamam, true, JSON.stringify(r)); return servis.ekipman(kod, true).kimde.zimmet; };
  return { store, servis, kod, ilk, sonra, al };
}
const hasar = { durum: 'hasarli', not: 'Ekran köşesi çatlak', fotolar: ['ekran-catlak'] };

test('ekipman el değiştirdiyse eski ekrandan iade durur, kimin üzerinde olduğunu söyler, kimsenin adına yazılmaz', () => {
  const { store, servis, kod, ilk, sonra, al } = alan();
  const gorulen = al(ilk);
  servis.iade(ilk, 'calisan', { ekipman: kod, durum: 'saglam', zimmet: gorulen });
  const yeni = al(sonra);
  const ad = store.get('SELECT ad FROM kisi WHERE kod = ?', sonra).ad;
  for (const g of [hasar, { durum: 'saglam' }]) {
    assert.throws(() => servis.iade(AMIR, 'amir', { ekipman: kod, zimmet: gorulen, ...g }), (e) => e.durum === 409 && e.kod === 'el_degisti' && e.message.includes(ad));
  }
  assert.equal(servis.ekipman(kod, true).kimde.zimmet, yeni, 'yeni sahibin zimmeti açık kalır');
  assert.equal(servis.ekipman(kod, true).durum, 'uygun');
  assert.deepEqual(servis.benim(sonra).adinaKapanan, []);
  // Sayfa yenilenince (yeni zimmet numarası) amir iadeyi alabilir
  assert.equal(servis.iade(AMIR, 'amir', { ekipman: kod, zimmet: yeni, ...hasar }).zimmet, yeni);
});

test('yetkisiz kişiye ekipmanın kimde olduğu söylenmez', () => {
  const { store, servis, kod, ilk, sonra, al } = alan();
  const gorulen = al(ilk);
  servis.iade(ilk, 'calisan', { ekipman: kod });
  al(sonra);
  const ad = store.get('SELECT ad FROM kisi WHERE kod = ?', sonra).ad;
  assert.throws(() => servis.iade(ilk, 'calisan', { ekipman: kod, zimmet: gorulen, durum: 'saglam' }), (e) => e.durum === 403 && e.kod === 'baskasinda' && !e.message.includes(ad));
});

test('aynı kişi yeniden aldıysa eski ekran durur; numarasız (kod ile, eski önbellekli ekran) iade eskisi gibi çalışır', () => {
  const { servis, kod, ilk, al } = alan();
  const gorulen = al(ilk);
  servis.iade(ilk, 'calisan', { ekipman: kod });
  const yeni = al(ilk);
  assert.throws(() => servis.iade(ilk, 'calisan', { ekipman: kod, zimmet: gorulen }), (e) => e.kod === 'el_degisti' && e.message.includes('senin üzerinde'));
  assert.equal(servis.iade(ilk, 'calisan', { ekipman: kod }).zimmet, yeni);
  assert.throws(() => servis.iade(ilk, 'calisan', { ekipman: kod, zimmet: yeni }), (e) => e.kod === 'acik_yok');
});
