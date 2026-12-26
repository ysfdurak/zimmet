// Sağlık raporu geçiş süresi (Yusuf, 18 Aralık 2026: "parametrik"): kurum güncelleyince raporlar girilene kadar bütün
// forkliftler durmasın. SAGLIK_GECIS_GUN (varsayılan 30, 0 = hemen zorunlu, demoda 0). Başlangıç: kuralın bu veritabanında
// ilk devreye girdiği an (meta). Geçiş içinde eksik ya da dolmuş rapor teslimi durdurmaz, uyarı verir; süre bitince durdurur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/store.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';
import { servisOlustur } from '../server/servis.js';
import { turBul } from '../src/cekirdek/katalog.js';
import { loadConfig } from '../server/config.js';
import { createServer } from 'node:http';
import { createMcpHandler } from '../server/mcp.js';
import * as kurallar from '../src/cekirdek/kurallar.js';

const GUN = 86_400_000;
const AMIR = { rol: 'amir', kisi: 'K-AKOC' }, AMIR3 = { rol: 'amir', kisi: 'K-SARSLAN' }, YON = { rol: 'yonetici', kisi: 'K-NBOZKURT' };
const TR = (s) => Date.parse(`${s}+03:00`);
const evet = (tur) => Object.fromEntries(turBul(tur).liste.map((m) => [m, true]));

/** Kurum gibi çalışan servis (demo: false) ve sağlık raporu olmayan deneme operatörleri. */
function alan({ gecis = 30, demo = false, baslangic = TR('2026-12-18T10:00:00') } = {}) {
  let simdi = baslangic;
  const store = openStore(':memory:');
  alaniDoldur(store, simdi);
  const yeni = () => servisOlustur({ store, simdi: () => simdi, demo, saglikGecisGun: gecis });
  let servis = yeni();
  const kisi = (kod, vardiya, belgeler) => {
    store.run('INSERT INTO kisi (kod, sicil, ad, rol, vardiya) VALUES (?, ?, ?, ?, ?)', kod, String(90000 + Number(kod.slice(-2))), `Deneme ${kod}`, 'calisan', vardiya);
    for (const [tur, gun] of Object.entries(belgeler)) store.run('INSERT INTO belge (kisi, tur, baslangic, bitis, belge_no, ekleyen, tarih) VALUES (?, ?, ?, ?, NULL, ?, ?)', kod, tur, simdi - 400 * GUN, simdi + gun * GUN, 'K-NBOZKURT', simdi);
    return kod;
  };
  // Kontrolü uzun süre geçerli kalacak boştaki forklift (testte günler ilerliyor)
  const forklift = (haric = []) => {
    const e = servis.envanter(YON).ekipmanlar.find((x) => x.tur === 'forklift' && x.durum === 'uygun' && !x.kimde && !haric.includes(x.kod) && x.kontrol.durum === 'zamaninda' && x.kontrol.kalanGun > 60);
    assert.ok(e, 'boşta forklift bulunmalı');
    return e.kod;
  };
  const al = (kod, ekipman) => servis.teslimAl(kod, { ekipman, cevaplar: evet('forklift') });
  return { store, get servis() { return servis; }, yenidenBaslat: () => { servis = yeni(); }, kisi, forklift, al, ilerle: (gun) => { simdi += gun * GUN; } };
}

test('ayar: SAGLIK_GECIS_GUN kurumda varsayılan 30, 0 = hemen zorunlu, demoda her zaman 0', () => {
  const kurum = { DEMO_MODE: 'false', KIOSK_KODU: 'depokiosk2026qr' };
  assert.equal(loadConfig(kurum).saglikGecisGun, 30);
  assert.equal(loadConfig({ ...kurum, SAGLIK_GECIS_GUN: '0' }).saglikGecisGun, 0);
  assert.equal(loadConfig({ ...kurum, SAGLIK_GECIS_GUN: '45' }).saglikGecisGun, 45);
  assert.equal(loadConfig({ ...kurum, SAGLIK_GECIS_GUN: '-5' }).saglikGecisGun, 0);
  assert.equal(loadConfig({ DEMO_MODE: 'true' }).saglikGecisGun, 0, 'demo');
  assert.equal(loadConfig({ DEMO_MODE: 'true', SAGLIK_GECIS_GUN: '30' }).saglikGecisGun, 0, 'demoda ayar yok sayılır');
  assert.equal(kurallar.gecisDurumu?.(NaN, 30, Date.now())?.aktif, false);
});

/** MCP kapısını verilen servisle açar; araç çağrısının JSON sonucunu döner. */
async function mcpCagir(servis, name, args = {}, ham = false) {
  const mcp = createMcpHandler({ servis: () => servis, demo: false });
  const srv = createServer(async (req, res) => { let g = ''; for await (const p of req) g += p; await mcp.handle(req, res, JSON.parse(g), { rol: 'yonetici', kisi: 'K-NBOZKURT', ad: 'Yönetici' }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
    const y = (await r.json()).result; return ham ? y : JSON.parse(y.content[0].text);
  } finally { srv.close(); }
}

test('MCP: tanınmayan alan reddedilir ve geçerli alanlar söylenir (24 Aralık 2026)', async () => {
  const { MCP_ARAC_ADLARI } = await import('../server/mcp.js');
  for (const name of MCP_ARAC_ADLARI) { const y = await mcpCagir({}, name, { boyle_bir_alan_yok: 1 }, true); assert.match(JSON.stringify(y), /boyle_bir_alan_yok.*Geçerli alanlar/, name); }
});

test('geçiş içinde: sağlık raporu eksik ya da dolmuş operatöre forklift verilir, sonuçta uyarı; amir listesi, belgeler ve MCP işaretli', async () => {
  const a = alan();
  const eksik = a.kisi('K-G01', 1, { forklift: 400 });
  const dolmus = a.kisi('K-G02', 1, { forklift: 400, saglik: -10 });
  const fl1 = a.forklift();
  const r = a.al(eksik, fl1);
  assert.equal(r.tamam, true, 'eksik raporla teslim durmaz');
  assert.match(r.uyari, /Periyodik sağlık raporu eksik \(geçiş: 30 gün kaldı\)/);
  assert.deepEqual(r.gecis, { tur: 'saglik', ad: 'Periyodik sağlık raporu', durum: 'yok', kalanGun: 30 });
  const r2 = a.al(dolmus, a.forklift([fl1]));
  assert.equal(r2.tamam, true, 'dolmuş raporla teslim durmaz');
  assert.match(r2.uyari, /süresi dolmuş \(geçiş: 30 gün kaldı\)/);
  // Denetim kaydı
  assert.equal(a.store.get("SELECT count(*) n FROM denetim WHERE eylem = 'gecis_teslim'").n, 2);
  // Amirin listesi (kendi vardiyası) ve yönetici
  const v = a.servis.vardiya(AMIR);
  assert.deepEqual(v.acik.find((z) => z.kisi === eksik).saglikGecis, { durum: 'yok', kalanGun: 30 });
  assert.deepEqual(v.acik.find((z) => z.kisi === dolmus).saglikGecis, { durum: 'doldu', kalanGun: 30 });
  assert.ok(v.belgeUyari.some((b) => b.kisi === eksik && b.tur === 'saglik' && b.durum === 'yok' && b.gecisKalanGun === 30));
  assert.ok(v.belgeUyari.some((b) => b.kisi === dolmus && b.tur === 'saglik' && b.gecisKalanGun === 30));
  assert.equal(v.saglikGecisi.aktif, true);
  assert.equal(v.saglikGecisi.kalanGun, 30);
  // Başka vardiyanın amiri kişinin belge durumunu görmez (karar 1: kişi satırı yalnız kendi vardiyası için)
  const v3 = a.servis.vardiya(AMIR3);
  assert.equal(v3.acik.find((z) => z.kisi === eksik).saglikGecis, null);
  assert.ok(!v3.belgeUyari.some((b) => b.kisi === eksik));
  // Belgeler ekranı
  const b = a.servis.belgeler(YON);
  assert.equal(b.kisiler.find((k) => k.kod === eksik).belgeler.saglik.gecisKalanGun, 30);
  assert.equal(b.saglikGecisi.gun, 30);
  // MCP'nin kullandığı "alabilir mi?" sorusu uyarıyı da söyler
  const fl3 = a.forklift([fl1]);
  const yeni = a.kisi('K-G03', 2, { forklift: 400 });
  const k = a.servis.teslimKontrolu(yeni, fl3);
  assert.equal(k.alabilir, true);
  assert.match(k.uyari, /geçiş: 30 gün kaldı/);
  // MCP (yönetici okuyucusu)
  const vd = await mcpCagir(a.servis, 'vardiya_durumu');
  assert.deepEqual(vd.acik.find((z) => z.id === r.id).saglikRaporuGecis, { durum: 'eksik', kalanGun: 30 });
  assert.deepEqual(vd.acik.find((z) => z.id === r2.id).saglikRaporuGecis, { durum: 'suresi_dolmus', kalanGun: 30 });
  const bd = await mcpCagir(a.servis, 'belge_durumu', { sadeceSorunlu: true });
  assert.equal(bd.saglikRaporuGecisi.kalanGun, 30);
  assert.equal(bd.kisiler.find((x) => x.kod === eksik).belgeler.saglik.gecisKalanGun, 30);
  assert.match((await mcpCagir(a.servis, 'teslim_kontrolu', { kisi: yeni, ekipman: fl3 })).uyari, /geçiş: 30 gün kaldı/);
});

test('geçiş içinde bile operatör belgesi (ehliyet) eksikse teslim durur; öteki belgeler değişmez', () => {
  const a = alan();
  const ehliyetsiz = a.kisi('K-G04', 1, { forklift: -3 });
  const r = a.al(ehliyetsiz, a.forklift());
  assert.equal(r.tamam, false);
  assert.equal(r.kapi, 2);
  assert.match(r.neden, /Forklift operatör belgesi/);
});

test('süre bitince teslim durur; başlangıç bir kez yazılır (yeniden başlatma süreyi uzatmaz)', () => {
  const a = alan();
  const bas = Number(a.store.meta('saglik_gecis_baslangic'));
  assert.equal(bas, TR('2026-12-18T10:00:00'), 'başlangıç ilk açılışta kaydedildi');
  const eksik = a.kisi('K-G05', 1, { forklift: 400 });
  a.ilerle(10);
  a.yenidenBaslat();
  assert.equal(Number(a.store.meta('saglik_gecis_baslangic')), bas, 'yeniden başlatma başlangıcı değiştirmez');
  assert.equal(a.servis.belgeler(YON).saglikGecisi.kalanGun, 20);
  const fl = a.forklift();
  const r = a.al(eksik, fl);
  assert.equal(r.tamam, true);
  assert.match(r.uyari, /geçiş: 20 gün kaldı/);
  a.servis.iade(eksik, 'calisan', { ekipman: fl, durum: 'saglam' });
  a.ilerle(20); // başlangıçtan 30 gün sonra
  const r2 = a.al(eksik, a.forklift());
  assert.equal(r2.tamam, false, 'süre bitti: teslim durur');
  assert.equal(r2.kapi, 2);
  assert.match(r2.neden, /Periyodik sağlık raporu gerekli/);
  assert.equal(a.servis.vardiya(YON).saglikGecisi.aktif, false);
  assert.ok(!a.servis.vardiya(YON).belgeUyari.some((b) => b.gecisKalanGun != null));
});

test('SAGLIK_GECIS_GUN=0: eksik raporla hemen durur; demoda da geçiş yok', () => {
  for (const ayar of [{ gecis: 0 }, { gecis: 0, demo: true }]) {
    const a = alan(ayar);
    const eksik = a.kisi('K-G06', 1, { forklift: 400 });
    const r = a.al(eksik, a.forklift());
    assert.equal(r.tamam, false, JSON.stringify(ayar));
    assert.equal(r.kapi, 2);
    assert.equal(a.servis.belgeler(YON).saglikGecisi.aktif, false);
  }
  // Demoda demo alanına geçiş başlangıcı yazılmaz
  const d = alan({ gecis: 0, demo: true });
  assert.equal(d.store.meta('saglik_gecis_baslangic'), null);
});
