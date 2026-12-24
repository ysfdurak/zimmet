// Saha kararı (Yusuf, 25 Aralık 2026): hasarlı forkliftin yeniden kullanımına İSG uzmanı karar verir. Önce amir tek başına
// açabiliyordu. Kural kullanım dışındaki her araç içindir (forklift, reach truck, akülü transpalet); öteki ekipmanda değişmedi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';
import { EKIPMANLAR, turBul } from '../src/cekirdek/katalog.js';
import { loadConfig } from '../server/config.js';

const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, AMIR2 = { rol: 'amir', kisi: 'K-TOZTURK' }, YON = { rol: 'yonetici', kisi: 'K-NBOZKURT' }, ISG = { rol: 'isg', kisi: 'K-ESAHIN' };
const BAS = Date.parse('2026-12-18T12:30:00Z'); // TR 15:30
function alan() {
  let simdi = BAS;
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  return { store, servis: servisOlustur({ store, simdi: () => simdi, demo: true }), ilerle: (ms) => { simdi += ms; } };
}
const bosta = (servis, tur) => servis.envanter(YON).ekipmanlar.find((e) => e.tur === tur && e.durum === 'uygun' && !e.kimde && !['gecti', 'yok', 'uygunsuz'].includes(e.kontrol.durum)).kod;
const ac = { durum: 'uygun', not: 'Onarıldı, denendi' };

test('kullanım dışı araç: amir ve yönetici açamaz, İSG uzmanı açar; onay geçmişe adıyla yazılır', () => {
  for (const tur of ['forklift', 'reach', 'transpalet']) {
    const { servis, ilerle } = alan(), kod = bosta(servis, tur);
    servis.durumDegistir(AMIR, kod, { durum: 'kullanim_disi', not: 'Fren sesi geliyor' });
    assert.equal(servis.ekipman(kod, true).isgBekliyor, true);
    assert.ok(servis.vardiya(AMIR).kullanimDisi.find((e) => e.kod === kod).isgBekliyor);
    for (const o of [AMIR, AMIR2, YON]) assert.throws(() => servis.durumDegistir(o, kod, ac), (e) => e.durum === 403 && e.kod === 'isg_onayi', `${tur} ${o.rol}`);
    assert.equal(servis.teslimKontrolu('K-O04', kod).kapi, 1, 'onaya kadar kimse alamaz');
    ilerle(60_000);
    assert.equal(servis.durumDegistir(ISG, kod, ac).durum, 'uygun');
    const o = servis.ekipmanDetay(YON, kod).olaylar.find((x) => x.tur === 'geri_acildi');
    assert.equal(o.kimAd, 'Elif Şahin');
    assert.match(o.not, /İSG uzmanı onayladı/);
  }
});

test('araç olmayan ekipmanda kural değişmedi: terminali amir açar', () => {
  const { servis } = alan(), kod = bosta(servis, 'terminal');
  servis.durumDegistir(AMIR, kod, { durum: 'kullanim_disi', not: 'Pil şişmiş' });
  assert.equal(servis.ekipman(kod, true).isgBekliyor, false);
  assert.equal(servis.durumDegistir(AMIR, kod, ac).durum, 'uygun');
});

test('arızalı araç kayıp yazılıp bulununca arıza unutulmaz: yine İSG onayı bekler', () => {
  const { servis, ilerle } = alan(), kod = bosta(servis, 'transpalet');
  const evet = Object.fromEntries(turBul('transpalet').liste.map((m) => [m, true]));
  const k = ['K-O01', 'K-O02', 'K-O03', 'K-O04', 'K-O05', 'K-O06', 'K-O07', 'K-O08'].find((x) => servis.teslimKontrolu(x, kod).alabilir);
  const z = servis.teslimAl(k, { ekipman: kod, cevaplar: evet });
  assert.equal(z.tamam, true);
  ilerle(9 * 3600_000); // vardiya değişti: liste yeniden sorulur, "Fren çalışıyor" hayır
  assert.equal(servis.listeYenile(k, { ekipman: kod, cevaplar: { ...evet, 'Fren çalışıyor': false } }).kullanimDisi, true);
  ilerle(5 * 3600_000);
  servis.kayipKarar(AMIR, z.id, { karar: 'kayip', not: 'Sahada arandı, yok', fotolar: ['bos-dolap'] });
  ilerle(3600_000);
  assert.equal(servis.durumDegistir(AMIR, kod, { durum: 'uygun', not: 'Rampada bulundu' }).durum, 'kullanim_disi');
  assert.throws(() => servis.durumDegistir(AMIR, kod, ac), (e) => e.kod === 'isg_onayi');
  ilerle(60_000);
  assert.equal(servis.durumDegistir(ISG, kod, ac).durum, 'uygun');
});

test('İSG uzmanı kişi satırı görmez, sayım ve kayıp kararı veremez', () => {
  const { servis } = alan();
  assert.equal(servis.belgeler(ISG).kisiler.length, 0);
  assert.throws(() => servis.vardiya(ISG), (e) => e.durum === 403);
  assert.throws(() => servis.kayipKarar(ISG, 'Z-00001', { karar: 'kayip', not: 'deneme notu' }), (e) => e.durum === 403);
});

test('örnek veride onarılan aracı İSG uzmanı açmış görünür', () => {
  const { store } = alan();
  const arac = new Set(EKIPMANLAR.filter((e) => turBul(e.tur).arac).map((e) => e.kod));
  const satir = store.all("SELECT ekipman, kim FROM olay WHERE tur = 'geri_acildi'").filter((o) => arac.has(o.ekipman));
  assert.ok(satir.length);
  assert.ok(satir.every((o) => o.kim === 'K-ESAHIN'));
});

test('kurum girişi: OIDC_ROLLER isg rolünü tanır', () => {
  const c = loadConfig({ DEMO_MODE: 'false', KIOSK_KODU: 'x'.repeat(24), OIDC_ISSUER: 'https://idp.example', OIDC_CLIENT_ID: 'a', OIDC_CLIENT_SECRET: 'b', OIDC_ROLLER: 'ISG=isg' });
  assert.ok(!c.errors.some((x) => /isg/.test(x)), c.errors.join(' | '));
});
