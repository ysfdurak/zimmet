// Yapıştırılan sıfır genişlikli boşluk (U+200B) trim() ile silinmez: zorunlu gerekçe görünmez karakterle geçiyordu
// (Ocak turu, türdeş tarama; 1 Ocak 2027). Bu testler eski kodda kırmızıydı.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { servisOlustur } from '../server/servis.js';
import { iadeSonucu, kontrolRaporu } from '../src/cekirdek/kurallar.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';

const an = Date.parse('2026-12-18T10:00:00+03:00');
const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, YONETICI = { rol: 'yonetici', kisi: 'K-NBOZKURT' };
const GORUNMEZ = ['\u200b'.repeat(5), ' \u2060\ufeff\u200d \u00ad\u202e ', 'a\u200b\u200b\u200b\u200b', 'öçş'.normalize('NFD')];

test('zorunlu gerekçe ve hasar notu görünmez karakterle geçmez, hiçbir şey yazılmaz', () => {
  let t = an;
  const store = openStore(':memory:');
  alaniDoldur(store, an);
  const servis = servisOlustur({ store, simdi: () => (t += 1000), demo: true });
  const say = () => ['olay', 'denetim'].map((x) => store.get(`SELECT COUNT(*) n FROM ${x}`).n);
  const kod = servis.kiosk(true).ekipmanlar.find((e) => e.tur === 'terminal' && !e.kimde && e.gorunen === 'bosta').kod;
  const arac = store.get("SELECT kod FROM ekipman WHERE tur = 'forklift' AND durum = 'uygun'").kod;
  const belge = store.get('SELECT kisi, tur FROM belge WHERE iptal IS NULL');
  const once = say();
  for (const g of GORUNMEZ) {
    assert.throws(() => servis.hasarEkle(AMIR, kod, { not: g }), /Hasarı kısaca yaz/);
    assert.throws(() => servis.belgeIptal(YONETICI, { ...belge, gerekce: g }), /İptal gerekçesini yaz/);
    assert.throws(() => servis.kontrolKaydet(AMIR, arac, { tarih: '2026-12-18', uygun: false, not: g }), /Uygunsuzluğu kısaca yaz/);
    assert.throws(() => iadeSonucu('hasarli', g), /kısaca yaz/);
  }
  assert.deepEqual(say(), once);
  assert.equal(kontrolRaporu({ katip: true, imza: 'e_imza', raporNo: '\u200b' }).no, null);
  // Görünen metnin içindeki birleştirici (emoji) olduğu gibi saklanır
  const not = 'Ekran çatlak 👩‍🔧';
  servis.hasarEkle(AMIR, kod, { not });
  assert.equal(servis.ekipmanDetay(AMIR, kod).olaylar.find((o) => o.tur === 'hasar').not, not);
});
