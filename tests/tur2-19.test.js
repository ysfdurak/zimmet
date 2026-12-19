// Tur 2 (19 Aralık 2026): her ekran, her göz, kötü niyet dahil. Bulunan saldırı yollarının kalıcı koruması.
//   T2-1 karar 2'nin ikinci yolu: vardiya başı kontrol listesinde "hayır" diyen amir (ekipmanı o kullanım dışına aldı)
//        ekipmanı kendisi geri "uygun"a açamaz; eskiden yalnız iadedeki hasar/eksik "bildirim" sayılıyordu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';
import { turBul } from '../src/cekirdek/katalog.js';

const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, AMIR2 = { rol: 'amir', kisi: 'K-TOZTURK' };
const yanit = (tur, hayir = []) => Object.fromEntries(turBul(tur).liste.map((m, i) => [m, !hayir.includes(i)]));

function alan() {
  const simdi = Date.parse('2026-12-18T15:30:00+03:00');
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  const servis = servisOlustur({ store, simdi: () => simdi, demo: true });
  const bosta = (tur) => servis.kiosk(true).ekipmanlar.find((e) => e.tur === tur && !e.kimde && e.durum === 'uygun').kod;
  return { servis, bosta };
}

test('T2-1 kontrol listesinde "hayır" diyen amir ekipmanı kendisi geri açamaz; başka amir açar', () => {
  const { servis, bosta } = alan();
  const t = bosta('terminal');
  const r = servis.teslimAl(AMIR.kisi, { ekipman: t, cevaplar: yanit('terminal', [0]) });
  assert.equal(r.tamam, false);
  assert.equal(servis.ekipman(t, true).durum, 'kullanim_disi');
  assert.equal(servis.ekipmanDetay(AMIR, t).hasarBildiren?.sen, true, 'ekranda da "hasarı sen bildirdin"');
  assert.throws(() => servis.durumDegistir(AMIR, t, { durum: 'uygun', not: 'Baktım, çalışıyor' }), (e) => e.durum === 403 && e.kod === 'kendi_hasari');
  assert.equal(servis.durumDegistir(AMIR2, t, { durum: 'uygun', not: 'Ekran değişti, denendi' }).durum, 'uygun', 'başka amir açar');
  // Geri açıldıktan sonra eski bildirim sayılmaz: aynı amir sonraki bir sorunu başkası bildirince açabilir.
  servis.durumDegistir(AMIR2, t, { durum: 'kullanim_disi', not: 'Pil şişmiş, değişecek' });
  assert.equal(servis.durumDegistir(AMIR, t, { durum: 'uygun', not: 'Pil değişti, denendi' }).durum, 'uygun');
});
