// HTTP katmanı: güvenlik başlıkları, demo akışı (teslim, iade, amir kararı), kurum (kiosk kodu, sicil + PIN, kilit), MCP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../server/config.js';
import { demoPin } from '../src/cekirdek/katalog.js';
import { createApp } from '../server/app.js';
import { MCP_ARAC_ADLARI } from '../server/mcp.js';

const MCP_ANAHTAR = 'k'.repeat(40);
const KIOSK = 'depokiosk2026qr';
/** Demo kimliği: kişi kodu değil, sicil + PIN. */
const kimlik = (sicil) => ({ sicil, pin: demoPin(sicil) });

async function sunucu(env, simdi) {
  const dataDir = mkdtempSync(join(tmpdir(), 'zimmet-api-'));
  const config = loadConfig({ DEMO_MODE: 'true', DATA_DIR: dataDir, APP_URL: 'http://127.0.0.1/', ...env });
  assert.deepEqual(config.errors, []);
  const app = createApp({ config, ...(simdi ? { simdi } : {}) });
  const srv = createServer(app.handle);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const kok = `http://127.0.0.1:${srv.address().port}`;
  let cerez = '';
  const istek = async (yol, { govde, yontem, basliklar = {}, ham } = {}) => {
    const r = await fetch(kok + yol, {
      method: yontem || (govde !== undefined || ham ? 'POST' : 'GET'),
      headers: { ...(cerez ? { cookie: cerez } : {}), ...(govde !== undefined ? { 'content-type': 'application/json' } : {}), ...basliklar },
      body: ham ?? (govde !== undefined ? JSON.stringify(govde) : undefined),
    });
    for (const c of r.headers.getSetCookie()) {
      const [kv] = c.split(';');
      const ad = kv.split('=')[0];
      cerez = [...cerez.split('; ').filter((x) => x && !x.startsWith(ad + '=')), kv].join('; ');
    }
    const metin = await r.text();
    let veri; try { veri = JSON.parse(metin); } catch { veri = metin; }
    return { durum: r.status, veri, basliklar: r.headers };
  };
  return { app, dataDir, istek, kapat: () => { srv.close(); app.kapat(); }, cerezSifirla: () => { cerez = ''; } };
}

test('güvenlik başlıkları ve arayüz dosyaları', async (t) => {
  const s = await sunucu({});
  t.after(s.kapat);
  const r = await s.istek('/');
  assert.equal(r.durum, 200);
  assert.match(r.basliklar.get('content-security-policy'), /default-src 'self'.*frame-ancestors 'none'/);
  assert.equal(r.basliklar.get('x-content-type-options'), 'nosniff');
  assert.equal(r.basliklar.get('x-frame-options'), 'DENY');
  assert.equal((await s.istek('/sahne/ekran-catlak.svg')).durum, 200);
  assert.equal((await s.istek('/../server/app.js')).durum, 404);
  assert.equal((await s.istek('/server/app.js')).durum, 404);
});

test('demo: teslim kapıları, hasarlı iade, amir kararı, roller', async (t) => {
  // Sentetik demo zimmetleri vardiyaya göre dağılır; test saatten bağımsız olsun diye bugünün gündüz vardiyasına sabitlenir
  // (gece 22:00 sonrası çalışınca T-05 gece vardiyasında birinde görünüyordu).
  const gunduz = new Date();
  gunduz.setUTCHours(7, 0, 0, 0); // TR 10:00
  const s = await sunucu({}, () => gunduz.getTime());
  t.after(s.kapat);
  assert.equal((await s.istek('/api/vardiya')).veri.kod, 'alan_yok');
  assert.equal((await s.istek('/api/demo', { govde: {}, basliklar: { origin: 'https://kotu.example' } })).durum, 403);
  assert.equal((await s.istek('/api/demo', { govde: {} })).durum, 201);
  await s.istek('/api/rol', { govde: { rol: 'calisan' } });
  assert.equal((await s.istek('/api/vardiya')).durum, 403, 'çalışan amir ekranını görmez');
  assert.equal((await s.istek('/api/teslim/on', { govde: { ekipman: 'FL-03' } })).veri.kod, 'pin');

  const engel = await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-03' } });
  assert.equal(engel.veri.kapi, 2, 'belgesi dolan alamaz');
  const e = (await s.istek('/api/ekipman/FL-03')).veri;
  const evet = Object.fromEntries(e.liste.map((m) => [m, true]));
  const t1 = await s.istek('/api/teslim', { govde: { ...kimlik('10204'), ekipman: 'FL-03', cevaplar: evet } });
  assert.equal(t1.durum, 201);
  assert.match(t1.veri.id, /^Z-\d{5}$/);
  assert.equal((await s.istek('/api/teslim', { govde: { ...kimlik('10204'), ekipman: 'FL-02', cevaplar: evet } })).veri.kapi, 3, 'ikinci forklift olmaz');
  assert.equal((await s.istek('/api/iade', { govde: { ...kimlik('10201'), ekipman: 'FL-03' } })).durum, 403, 'başkası iade edemez');
  assert.equal((await s.istek('/api/iade', { govde: { ...kimlik('10204'), ekipman: 'FL-03', durum: 'hasarli' } })).durum, 400, 'hasar notsuz olmaz');
  const iade = await s.istek('/api/iade', { govde: { ...kimlik('10204'), ekipman: 'FL-03', durum: 'hasarli', not: 'Sağ ayna kırık', fotolar: ['ekran-catlak', '../../etc/passwd'] } });
  assert.equal(iade.veri.kullanimDisi, true);
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10201'), ekipman: 'FL-03' } })).veri.kapi, 1, 'hasarlı dönen kullanım dışı');

  // Kontrol listesinde "hayır": teslim yok, ekipman kullanım dışı, engel yazıldı
  const hayir = await s.istek('/api/teslim', { govde: { ...kimlik('10201'), ekipman: 'FL-02', cevaplar: { ...evet, 'Lastiklerde hasar yok': false } } });
  assert.equal(hayir.durum, 200);
  assert.equal(hayir.veri.tamam, false);
  assert.equal(hayir.veri.kapi, 4);
  assert.equal((await s.istek('/api/ekipman/FL-02')).veri.durum, 'kullanim_disi');

  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  const v = (await s.istek('/api/vardiya')).veri;
  assert.ok(v.engeller.some((g) => g.ekipman === 'FL-02' && g.kapi === 4));
  const ts03 = v.acik.find((z) => z.ekipman === 'TS-03');
  assert.equal((await s.istek(`/api/zimmet/${ts03.id}/kayip`, { govde: { karar: 'kayip', not: '' } })).durum, 400, 'kayıp için not şart');
  assert.equal((await s.istek(`/api/zimmet/${ts03.id}/kayip`, { govde: { karar: 'kayip', not: 'Rampa ve dolaplar arandı.', fotolar: ['bos-dolap'] } })).veri.durum, 'kayip');
  assert.equal((await s.istek('/api/ekipman/TS-03')).veri.durum, 'kayip');
  assert.equal((await s.istek('/api/ekipman/FL-02/durum', { govde: { durum: 'uygun', not: 'kısa' } })).durum, 400);
  // Kullanım dışı aracı amir de yönetici de açamaz; yalnız İSG uzmanı (saha kararı, 25 Aralık 2026)
  for (const rol of ['amir', 'yonetici']) {
    await s.istek('/api/rol', { govde: { rol } });
    const r = await s.istek('/api/ekipman/FL-02/durum', { govde: { durum: 'uygun', not: 'Lastik değişti, denendi.' } });
    assert.deepEqual([r.durum, r.veri.kod], [403, 'isg_onayi'], rol);
  }
  await s.istek('/api/rol', { govde: { rol: 'isg' } });
  assert.equal((await s.istek('/api/ekipman/FL-02/durum', { govde: { durum: 'uygun', not: 'Lastik değişti, denendi.' } })).veri.durum, 'uygun');
  assert.equal((await s.istek('/api/vardiya')).durum, 403, 'İSG uzmanı kişi satırı taşıyan Vardiya ekranını görmez');
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  assert.equal((await s.istek('/api/ekipman/YK-02/durum', { govde: { durum: 'kullanim_disi', not: 'Deneme amaçlı kapatma' } })).durum, 200);
  assert.equal((await s.istek('/api/ekipman/YK-02/durum', { govde: { durum: 'uygun', not: 'Geri açılıyor ama kontrol yok' } })).veri.kod, 'kontrol', 'kontrolü geçmiş ekipman geri açılmaz');
  const bugun = new Date(gunduz.getTime() + 3 * 3600e3).toISOString().slice(0, 10); // sunucunun sabit saatiyle aynı gün (gece 21:00 UTC sonrası test kırılıyordu)
  const kontrolYanit = (ek) => s.istek('/api/ekipman/YK-02/kontrol', { govde: { tarih: bugun, uygun: true, not: 'Yıllık kontrol', ...ek } });
  assert.equal((await kontrolYanit({})).veri.kod, 'katip', 'İSG-KATİP sözleşmesi işaretlenmeden uygun rapor alınmaz');
  assert.equal((await kontrolYanit({ katip: true })).veri.kod, 'imza', 'imza türü seçilmeli');
  const yk = (await kontrolYanit({ katip: true, imza: 'e_imza', raporNo: 'PK-2026-114' })).veri;
  assert.equal(yk.kontrol.durum, 'zamaninda');
  // Kıyas (EN 365): kullanım dışına alınmış kemer, yetkili kişi muayenesi işaretlenmeden açılmaz
  assert.equal(yk.durum, 'kullanim_disi', 'uygun periyodik kontrol ekipmanı kendiliğinden açmaz');
  const muayenesiz = await s.istek('/api/ekipman/YK-02/durum', { govde: { durum: 'uygun', not: 'Kayışlar yenilendi' } });
  assert.equal(muayenesiz.veri.kod, 'muayene');
  const muayeneli = await s.istek('/api/ekipman/YK-02/durum', { govde: { durum: 'uygun', not: 'Kayışlar yenilendi', yetkiliMuayene: true } });
  assert.equal(muayeneli.durum, 200);
  assert.equal(muayeneli.veri.durum, 'uygun');
  assert.deepEqual(yk.sonRapor, { katip: true, imza: 'e_imza', imzaAd: 'Güvenli e-imza', no: 'PK-2026-114' });
  assert.equal((await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O04', sebep: 'is_kazasi', baslangic: bugun } })).durum, 403, 'eğitim şartını yönetici koyar');
  assert.equal((await s.istek('/api/belgeler', { govde: { kisi: 'K-O09', tur: 'forklift', bitis: '2031-01-01' } })).durum, 403, 'belgeyi amir değil yönetici girer');
  assert.equal((await s.istek('/api/pano')).durum, 403);
  assert.equal((await s.istek('/api/qr/FL-03.svg')).basliklar.get('content-type'), 'image/svg+xml');

  await s.istek('/api/rol', { govde: { rol: 'yonetici' } });
  assert.equal((await s.istek('/api/belgeler', { govde: { kisi: 'K-O09', tur: 'forklift', bitis: '2031-01-01' } })).durum, 201);
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-03' } })).veri.kapi, 1, 'belge yenilendi; FL-03 hâlâ kullanım dışı');
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-04' } })).veri.gecti, true);
  // İşe dönüş eğitimi şartı: açıkken belge isteyen ekipman verilmez (2. kapı), belge istemeyen verilir
  const sart = await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O09', sebep: 'is_kazasi', baslangic: bugun } });
  assert.equal(sart.durum, 201);
  assert.equal((await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O09', sebep: 'is_kazasi', baslangic: bugun } })).durum, 409, 'aynı sebeple ikinci açık şart olmaz');
  const sartEngel = (await s.istek("/api/teslim/on", { govde: { ...kimlik('10209'), ekipman: "FL-04" } })).veri;
  assert.equal(sartEngel.kapi, 2);
  assert.match(sartEngel.neden, /İş kazası sonrası işe dönüş nedeniyle ilave eğitim bekleniyor/);
  const bosTerminal = (await s.istek('/api/kiosk')).veri.ekipmanlar.find((x) => x.tur === 'terminal' && x.gorunen === 'bosta').kod; // örnek veri değişince elle kod düzeltmek gerekmesin
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: bosTerminal } })).veri.gecti, true, 'el terminali belge istemez');
  assert.ok((await s.istek('/api/belgeler')).veri.egitimSartlari.some((x) => x.kisi === 'K-O09' && x.egitim === null));
  assert.equal((await s.istek(`/api/egitim-sarti/${sart.veri.id}/verildi`, { govde: { tarih: bugun } })).durum, 200);
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-04' } })).veri.gecti, true, 'eğitim verilince kapı açılır');
  // Meslek hastalığı sonrası işe dönüş (yönetmelik m. 19, ikincil kaynaklara göre): ayrı sebep; aynı kişide iş kazası şartıyla birlikte açılabilir
  const mh = await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O09', sebep: 'meslek_hastaligi', baslangic: bugun } });
  assert.equal(mh.durum, 201, 'meslek hastalığı şartı kaydedilir');
  assert.match((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-04' } })).veri.neden, /Meslek hastalığı sonrası işe dönüş nedeniyle ilave eğitim bekleniyor/);
  assert.equal((await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O09', sebep: 'meslek_hastaligi', baslangic: bugun } })).durum, 409, 'aynı sebeple ikinci açık şart olmaz');
  const ik = await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O09', sebep: 'is_kazasi', baslangic: bugun } });
  assert.equal(ik.durum, 201, 'iş kazası ve meslek hastalığı ayrı olaylar: ikisi birden açık olabilir');
  const gecersiz = await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O09', sebep: 'grip', baslangic: bugun } });
  assert.equal(gecersiz.durum, 400);
  assert.match(gecersiz.veri.hata, /iş kazası ya da meslek hastalığı olmalı/);
  assert.deepEqual((await s.istek('/api/belgeler')).veri.egitimSartlari.filter((x) => x.kisi === 'K-O09' && x.egitim === null).map((x) => x.sebepAd).sort(),
    ['Meslek hastalığı sonrası işe dönüş', 'İş kazası sonrası işe dönüş']);
  await s.istek(`/api/egitim-sarti/${mh.veri.id}/verildi`, { govde: { tarih: bugun } });
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-04' } })).veri.kapi, 2, 'bir şart kapanınca öteki hâlâ kapatır');
  await s.istek(`/api/egitim-sarti/${ik.veri.id}/verildi`, { govde: { tarih: bugun } });
  assert.equal((await s.istek('/api/teslim/on', { govde: { ...kimlik('10209'), ekipman: 'FL-04' } })).veri.gecti, true, 'iki eğitim de verilince kapı açılır');
  assert.ok((await s.istek('/api/denetim')).veri.kayitlar.some((x) => x.eylem === 'egitim_verildi'));
  const k = await s.istek('/api/kalici', { govde: { ekipman: 'TB-03', kisi: 'K-SARSLAN', not: 'Kılıf ve şarj aleti' } });
  assert.equal(k.durum, 201);
  assert.match(k.veri.tutanak, /^ZT-\d{4}-003$/);
  assert.equal((await s.istek(`/api/tutanak/${k.veri.id}`)).veri.kisi.ad, 'Selin Arslan');
  assert.equal((await s.istek('/api/kalici', { govde: { ekipman: 'T-01', kisi: 'K-O01' } })).durum, 400, 'terminal kalıcı verilmez');
  const p = (await s.istek('/api/pano')).veri;
  assert.ok(p.teslim > 100 && p.kullanim.length === 6);
  assert.ok((await s.istek('/api/denetim')).veri.kayitlar.some((x) => x.eylem === 'kayip'));
});

test('dolap sayımı: çalışan yapamaz; eksik ve iade alınmamış ekipman bulunur, ekipman geçmişine yazılır', async (t) => {
  const gunduz = new Date();
  gunduz.setUTCHours(7, 0, 0, 0);
  const s = await sunucu({}, () => gunduz.getTime());
  t.after(s.kapat);
  assert.equal((await s.istek('/api/demo', { govde: {} })).durum, 201);
  await s.istek('/api/rol', { govde: { rol: 'calisan' } });
  assert.equal((await s.istek('/api/sayim')).durum, 403);
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  const liste = (await s.istek('/api/sayim')).veri;
  const dolap = liste.bolgeler.find((b) => b.bolge === 'Ekipman dolabı');
  assert.ok(dolap && dolap.ekipmanlar.length >= 10);
  assert.ok(!liste.bolgeler.some((b) => b.bolge === 'Ofis'), 'kalıcı zimmetli tabletler sayıma girmez');
  const sahada = dolap.ekipmanlar.filter((e) => e.kimde);
  const yerinde = dolap.ekipmanlar.filter((e) => !e.kimde && e.durum === 'uygun');
  assert.ok(sahada.length && yerinde.length >= 2, 'demo verisinde hem sahada hem dolapta ekipman olmalı');
  // Biri dolapta yok (aranacak); biri birinin üzerinde görünüyor ama dolapta (iade alınmamış)
  const bulunan = [...yerinde.slice(1).map((e) => e.kod), sahada[0].kod, 'XX-99'];
  const r = await s.istek('/api/sayim', { govde: { bolge: 'Ekipman dolabı', bulunan } });
  assert.equal(r.durum, 201, JSON.stringify(r.veri));
  assert.deepEqual(r.veri.eksik.map((x) => x.kod), [yerinde[0].kod]);
  assert.deepEqual(r.veri.fazla.map((x) => x.kod), [sahada[0].kod]);
  assert.equal(r.veri.fazla[0].kimde, sahada[0].kimde.ad);
  assert.equal(r.veri.beklenen, yerinde.length);
  assert.equal(r.veri.tamam, false);
  const gecmis = (await s.istek(`/api/ekipman/${yerinde[0].kod}/gecmis`)).veri;
  assert.ok(gecmis.olaylar.some((o) => o.tur === 'sayim_eksik'));
  const sonra = (await s.istek('/api/sayim')).veri.bolgeler.find((b) => b.bolge === 'Ekipman dolabı');
  assert.deepEqual(sonra.sonSayim.eksik, [yerinde[0].kod]);
  assert.equal((await s.istek('/api/sayim', { govde: { bolge: 'Yok böyle', bulunan: [] } })).durum, 404);
  assert.equal((await s.istek('/api/sayim', { govde: { bolge: 'Ekipman dolabı' } })).durum, 400);
});

test('demo: IP başına alan sınırı', async (t) => {
  const s = await sunucu({ DEMO_PER_IP_HOUR: '2' });
  t.after(s.kapat);
  assert.equal((await s.istek('/api/demo', { govde: {} })).durum, 201);
  assert.equal((await s.istek('/api/demo', { govde: {} })).durum, 201);
  assert.equal((await s.istek('/api/demo', { govde: {} })).durum, 429);
});

test('kurum: kiosk kodu, sicil + PIN, kilit, amir girişi, fotoğraf temizliği', async (t) => {
  const s = await sunucu({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK });
  t.after(s.kapat);
  const db = s.app.kurumStore;
  const pin = s.app.parolaOzeti('482913');
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20417', '20417', 'Ali Yılmaz', 'calisan', 1, ?)", pin);
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, eposta, parola) VALUES ('K-Y10101', '10101', 'Ayşe Koç', 'amir', 1, 'ayse@firma.test', ?)", s.app.parolaOzeti('cok-gizli-parola-2'));
  db.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum) VALUES ('T-01', 'terminal', 'El terminali 1', 'Dolap', 'uygun')");
  assert.equal((await s.istek('/api/katalog')).veri.demoKimlikler.length, 0, 'kurumda örnek kimlik verilmez');
  assert.equal((await s.istek('/api/ekipman/T-01')).durum, 403, 'kiosk kodu yoksa kapalı');
  const kart = await s.istek(`/api/ekipman/T-01?k=${KIOSK}`);
  assert.equal(kart.durum, 200);
  const evet = Object.fromEntries(kart.veri.liste.map((m) => [m, true]));
  assert.equal((await s.istek('/api/teslim', { govde: { sicil: '20417', pin: '482913', ekipman: 'T-01', cevaplar: evet } })).veri.kod, 'kiosk_kodu');
  assert.equal((await s.istek('/api/teslim', { govde: { k: KIOSK, sicil: '20417', pin: '000001', ekipman: 'T-01', cevaplar: evet } })).durum, 401);
  const t1 = await s.istek('/api/teslim', { govde: { k: KIOSK, sicil: '20417', pin: '482913', ekipman: 'T-01', cevaplar: evet } });
  assert.equal(t1.durum, 201);
  assert.equal((await s.istek(`/api/ekipman/T-01?k=${KIOSK}`)).veri.kimde.ad, undefined, 'girişsiz kioskta kimin elinde olduğu adıyla görünmez');
  // 5 yanlış PIN → kilit; doğru PIN de reddedilir
  for (let i = 0; i < 5; i++) await s.istek('/api/benim', { govde: { k: KIOSK, sicil: '20417', pin: '111112' } });
  const kilit = await s.istek('/api/benim', { govde: { k: KIOSK, sicil: '20417', pin: '482913' } });
  assert.equal(kilit.durum, 429);
  assert.equal(kilit.veri.kod, 'kilit');
  db.run('DELETE FROM pin_deneme');
  assert.equal((await s.istek('/api/benim', { govde: { k: KIOSK, sicil: '20417', pin: '482913' } })).veri.acik[0].ekipman, 'T-01');

  assert.equal((await s.istek('/api/vardiya')).durum, 401);
  assert.equal((await s.istek('/api/giris', { govde: { eposta: 'ayse@firma.test', parola: 'yanlis' } })).durum, 401);
  assert.equal((await s.istek('/api/giris', { govde: { eposta: 'Ayse@Firma.test', parola: 'cok-gizli-parola-2' } })).durum, 200);
  assert.equal((await s.istek('/api/vardiya')).veri.acik[0].ad, 'Ali Yılmaz');
  // Amir, Ali adına iade alır (sicilsiz: kendi oturumu)
  const iade = await s.istek('/api/iade', { govde: { ekipman: 'T-01', durum: 'saglam' } });
  assert.equal(iade.durum, 200);
  assert.ok(db.get("SELECT 1 FROM denetim WHERE eylem = 'adina_iade'"));

  // Fotoğraf: EXIF silinir
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0x00, 0x12]), Buffer.from('Exif\0\0GPS-KONUM!')]);
  const app0 = Buffer.concat([Buffer.from([0xff, 0xe0, 0x00, 0x10]), Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), app1, app0, Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0x10, 0x20, 0x30, 0xff, 0xd9])]);
  assert.equal((await s.istek('/api/fotograf', { ham: jpeg, basliklar: { 'content-type': 'image/jpeg' } })).durum, 201);
  const dosya = readFileSync(join(s.dataDir, 'foto', readdirSync(join(s.dataDir, 'foto'))[0]));
  assert.ok(!dosya.includes(Buffer.from('GPS-KONUM')), 'konum silindi');
  await s.istek('/api/cikis', { govde: {} });
  assert.equal((await s.istek('/api/vardiya')).durum, 401);
});

test('kurum: kiosk kodu olmadan başlamaz; MCP anahtarsız açılmaz', () => {
  assert.match(loadConfig({ DEMO_MODE: 'false' }).errors.join(), /KIOSK_KODU/);
  assert.match(loadConfig({ DEMO_MODE: 'false', KIOSK_KODU: 'kisa' }).errors.join(), /KIOSK_KODU/);
  assert.match(loadConfig({ MCP_ENABLED: 'true' }).errors.join(), /MCP_ANAHTARLARI/);
});

test('MCP: anahtar ister, araçlar salt okuma, vitrin verisi döner', async (t) => {
  // Sabit saat: kayıp şüphesi sayısı örnek verinin günün saatine göre yaşına bağlı (gerçek saatle bazı saatlerde 2 çıkıyordu)
  const gunduz = new Date();
  gunduz.setUTCHours(7, 0, 0, 0); // TR 10:00
  const s = await sunucu({ MCP_ENABLED: 'true', MCP_ANAHTARLARI: MCP_ANAHTAR }, () => gunduz.getTime());
  t.after(s.kapat);
  const mcp = (govde, anahtar = MCP_ANAHTAR) => s.istek('/mcp', { govde, basliklar: { accept: 'application/json, text/event-stream', ...(anahtar ? { authorization: `Bearer ${anahtar}` } : {}) } });
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, null)).durum, 401);
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, 'y'.repeat(40))).durum, 401);
  const liste = await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const araclar = liste.veri.result.tools;
  assert.deepEqual(araclar.map((a) => a.name).sort(), [...MCP_ARAC_ADLARI].sort());
  assert.ok(araclar.every((a) => a.annotations.readOnlyHint === true));
  const cagir = async (name, args = {}) => JSON.parse((await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } })).veri.result.content[0].text);
  assert.equal((await cagir('hasar_sicili')).satirlar[0].kod, 'T-07');
  assert.equal((await cagir('teslim_kontrolu', { kisi: 'K-O09', ekipman: 'FL-03' })).kapi, 2);
  // Kayıp şüphesi ile kayıp kararı ayrı adlar (N6)
  const vd = await cagir('vardiya_durumu');
  assert.equal(vd.acik.find((z) => z.ekipman === 'TS-03').grup, 'kayip_suphesi');
  assert.deepEqual([vd.ozet.kayipSuphesi, vd.ozet.kayipEkipman, 'kayip' in vd.ozet], [1, 0, false]);
  assert.ok((await cagir('belge_durumu', { sadeceSorunlu: true })).kisiler.some((k) => k.kod === 'K-O09'));
});

test('MCP anahtarı kişiye bağlı: amir kendi vardiyasını görür, çalışan okuyamaz, kurumda bağsız anahtar reddedilir', async (t) => {
  // 19 Aralık 2026 MCP turu: MCP her zaman yönetici kapsamındaydı (amir arayüzde 5, MCP'de 14 kişi görüyordu).
  const AMIR = 'a'.repeat(40), YON = 'b'.repeat(40), ISCI = 'c'.repeat(40);
  const s = await sunucu({ MCP_ENABLED: 'true', MCP_ANAHTARLARI: `K-AKOC=${AMIR},K-NBOZKURT=${YON},K-O04=${ISCI}` });
  t.after(s.kapat);
  const mcp = (govde, anahtar) => s.istek('/mcp', { govde, basliklar: { accept: 'application/json, text/event-stream', authorization: `Bearer ${anahtar}` } });
  const cagir = async (anahtar, name, args = {}) => JSON.parse((await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }, anahtar)).veri.result.content[0].text);
  const amirKisi = (await cagir(AMIR, 'belge_durumu')).kisiler.length, yonKisi = (await cagir(YON, 'belge_durumu')).kisiler.length;
  assert.ok(amirKisi > 0 && amirKisi < yonKisi, `amir ${amirKisi}, yönetici ${yonKisi}`);
  assert.equal((await cagir(AMIR, 'vardiya_durumu')).kapsam.tumu, false);
  assert.equal((await cagir(YON, 'vardiya_durumu')).kapsam.tumu, true);
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, ISCI)).durum, 403);
  assert.match(loadConfig({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK, MCP_ENABLED: 'true', MCP_ANAHTARLARI: YON }).errors.join(), /kişiye bağlı/);
  assert.deepEqual(loadConfig({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK, MCP_ENABLED: 'true', MCP_ANAHTARLARI: `K-AKOC=${AMIR}` }).errors, []);
});

test('kurum: bağlanmamış fotoğraf bir gün sonra silinir', async () => {
  let an = Date.now();
  const s = await sunucu({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK }, () => an);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from([0, 0, 0, 0]), Buffer.from('tEXt'), Buffer.from([0, 0, 0, 0]), Buffer.from([0, 0, 0, 0]), Buffer.from('IEND'), Buffer.from([0xae, 0x42, 0x60, 0x82])]);
  assert.equal((await s.istek(`/api/fotograf?k=${KIOSK}`, { ham: png, basliklar: { 'content-type': 'image/png' } })).durum, 201);
  const dosyalar = () => readdirSync(join(s.dataDir, 'foto'));
  assert.equal(dosyalar().length, 1);
  s.app.bakim();
  assert.equal(dosyalar().length, 1, 'bir gün dolmadan silinmez');
  an += 2 * 86_400_000;
  s.app.bakim();
  assert.equal(dosyalar().length, 0, 'bağlanmamış yükleme silindi');
  s.kapat();
});
test('yük testi anahtarı: yalnız doğru anahtar sınırları atlar, anahtar tanımlı değilse başlık etkisiz', async (t) => {
  const ANAHTAR = 'y'.repeat(40);
  const s = await sunucu({ DAKIKALIK_ISTEK: '10', DEMO_PER_IP_HOUR: '1', YUK_TESTI_ANAHTARI: ANAHTAR });
  t.after(s.kapat);
  const yuk = { basliklar: { 'x-yuk-testi': ANAHTAR } };
  for (let i = 0; i < 3; i++) assert.equal((await s.istek('/api/demo', { govde: {}, ...yuk })).durum, 201, 'IP başına alan sınırı atlanır');
  for (let i = 0; i < 15; i++) assert.equal((await s.istek('/api/oturum', yuk)).durum, 200, 'dakikalık sınır atlanır');
  const yanlis = [];
  for (let i = 0; i < 12; i++) yanlis.push((await s.istek('/api/oturum', { basliklar: { 'x-yuk-testi': 'z'.repeat(40) } })).durum);
  assert.ok(yanlis.includes(429), 'yanlış anahtar sınıra girer');

  const kapali = await sunucu({ DAKIKALIK_ISTEK: '10' });
  t.after(kapali.kapat);
  const sonuc = [];
  for (let i = 0; i < 12; i++) sonuc.push((await kapali.istek('/api/oturum', { basliklar: { 'x-yuk-testi': ANAHTAR } })).durum);
  assert.ok(sonuc.includes(429), 'anahtar tanımlı değilken başlık işe yaramaz');
});

test('yük testi anahtarı: kısa ya da geçersiz anahtar kabul edilmez', () => {
  assert.ok(loadConfig({ DATA_DIR: tmpdir(), YUK_TESTI_ANAHTARI: 'kisa' }).errors.some((e) => e.startsWith('YUK_TESTI_ANAHTARI')));
});

test('dışa aktarma: envanter ve hasar sicili Excel CSV olarak iner; çalışan (kiosk) alamaz', async (t) => {
  const s = await sunucu({});
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  await s.istek('/api/rol', { govde: { rol: 'calisan' } });
  assert.equal((await s.istek('/api/disa/envanter.csv')).durum, 403, 'kiosk envanteri indirmez');
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  for (const [yol, baslik, ad] of [['/api/disa/envanter.csv', 'Kod;Ekipman;Tür;Bölge', /zimmet-envanter-\d{4}-\d{2}-\d{2}\.csv/], ['/api/disa/hasar.csv', 'Kod;Ekipman;Tür;Durum', /zimmet-hasar-sicili-\d{4}-\d{2}-\d{2}\.csv/]]) {
    const r = await s.istek(yol);
    assert.equal(r.durum, 200, yol);
    assert.match(r.basliklar.get('content-type'), /^text\/csv; charset=utf-8/);
    assert.match(r.basliklar.get('content-disposition'), ad);
    assert.ok(String(r.veri).replace(/^﻿/, '').startsWith(baslik), `${yol}: başlık`);
    assert.ok(String(r.veri).split('\r\n').length > 3, `${yol}: satırlar`);
  }
  // İngilizce ekrandan inen dosya: bağlantı dili adreste taşır, ayraç virgül, ad İngilizce
  const en = await s.istek('/api/disa/envanter.csv?lang=en');
  const ilk = String(en.veri).replace(/^\ufeff/, '').split('\r\n')[0];
  assert.ok(!ilk.includes(';') && ilk.split(',').length > 4 && !/[çğışöüİ]/.test(ilk), ilk);
  assert.match(en.basliklar.get('content-disposition'), /zimmet-inventory-/);
});

test('sağlık denetimi: sürüm ve çalışma süresi (izleme aracı için)', async (t) => {
  const s = await sunucu({});
  t.after(s.kapat);
  const r = await s.istek('/healthz');
  assert.equal(r.durum, 200);
  assert.equal(r.veri.ok, true);
  assert.match(r.veri.surum, /^\d+\.\d+\.\d+$/);
  assert.ok(Number.isInteger(r.veri.calismaSn) && r.veri.calismaSn >= 0);
});

/** Web kancası alıcısı: imzayı doğrular, olayları toplar (kurumun sistemi yerine). */
test('kurum: tek IP (NAT, ortak kiosk) — doğru PIN sınırsız, yanlış PIN IP başına 300 (karar 19 Aralık 2026)', async (t) => {
  // Kioskun dakikalık işlem sınırı (120) ayrı bir sınırdır: saat her 100 istekte bir dakika ilerletilir.
  let an = Date.parse('2026-12-18T10:00:00+03:00');
  const s = await sunucu({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK }, () => an);
  t.after(s.kapat);
  const db = s.app.kurumStore;
  const pin = s.app.parolaOzeti('482913');
  for (let i = 0; i < 60; i++) db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES (?, ?, ?, 'calisan', 1, ?)", `K-${30000 + i}`, String(30000 + i), `Çalışan ${i}`, pin);
  // Vardiya başı: 60 kişi aynı tabletten (aynı IP) PIN girer; önceden 31. kişide 429 dönüyordu.
  for (let i = 0; i < 60; i++) {
    const r = await s.istek('/api/benim', { govde: { k: KIOSK, sicil: String(30000 + i), pin: '482913' } });
    assert.equal(r.durum, 200, `${i + 1}. kişi`);
  }
  // Kaba kuvvet: farklı sicillere yanlış PIN (sicil kilidini aşmak için, her sicile 5) → 300 yanlıştan sonra IP kapanır.
  for (let i = 0; i < 300; i++) {
    if (i % 100 === 0) an += 61_000;   // 15 dakikalık pencerede kalır (toplam ~4 dk)
    assert.equal((await s.istek('/api/benim', { govde: { k: KIOSK, sicil: String(30000 + (i % 60)), pin: '000000' } })).durum, 401, `${i + 1}. yanlış`);
  }
  assert.equal((await s.istek('/api/benim', { govde: { k: KIOSK, sicil: '30059', pin: '000000' } })).durum, 429);
});

async function kancaAlicisi(sir) {
  const { createServer: sunucuKur } = await import("node:http");
  const { createHmac } = await import("node:crypto");
  const olaylar = [];
  const srv = sunucuKur(async (req, res) => {
    let govde = "";
    for await (const p of req) govde += p;
    const beklenen = "sha256=" + createHmac("sha256", sir).update(govde).digest("hex");
    olaylar.push({ imzaDogru: req.headers["x-imza"] === beklenen, tur: req.headers["x-olay"], kimlik: req.headers["x-olay-kimligi"], ...JSON.parse(govde) });
    res.writeHead(204); res.end();
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const bekle = async (n) => { for (let i = 0; i < 100 && olaylar.length < n; i++) await new Promise((r) => setTimeout(r, 20)); return olaylar; };
  return { url: `http://127.0.0.1:${srv.address().port}/kanca`, olaylar, bekle, kapat: () => srv.close() };
}

test('web kancası: ekipman kullanım dışına düşünce imzalı olay gider (kontrol listesi ve hasarlı iade)', async (t) => {
  const SIR = 'k'.repeat(40);
  const alici = await kancaAlicisi(SIR);
  t.after(alici.kapat);
  const s = await sunucu({ KANCA_URL: alici.url, KANCA_SIRRI: SIR });
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  await s.istek('/api/rol', { govde: { rol: 'calisan' } });
  const e = (await s.istek('/api/ekipman/FL-03')).veri;
  const evet = Object.fromEntries(e.liste.map((m) => [m, true]));
  const hayir = await s.istek('/api/teslim', { govde: { ...kimlik('10201'), ekipman: 'FL-02', cevaplar: { ...evet, 'Lastiklerde hasar yok': false } } });
  assert.equal(hayir.veri.kapi, 4);
  assert.equal((await s.istek('/api/teslim', { govde: { ...kimlik('10204'), ekipman: 'FL-03', cevaplar: evet } })).durum, 201);
  assert.equal((await s.istek('/api/iade', { govde: { ...kimlik('10204'), ekipman: 'FL-03', durum: 'hasarli', not: 'Sağ ayna kırık' } })).durum, 200);
  // Kayıp şüphesinden "bulundu" ile hasarlı alınan ekipman da aynı olayı gönderir (N1)
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  const ts03 = (await s.istek('/api/ekipman/TS-03')).veri.kimde.zimmet;
  assert.equal((await s.istek(`/api/zimmet/${ts03}/kayip`, { govde: { karar: 'bulundu', durum: 'hasarli', not: 'Anteni kırık bulundu', fotolar: ['anten-kirik'] } })).veri.kullanimDisi, true);
  const olaylar = await alici.bekle(3);
  assert.deepEqual(olaylar.map((o) => [o.tur, o.veri.ekipman, o.veri.neden]), [['ekipman_kullanim_disi', 'FL-02', 'kontrol_listesi'], ['ekipman_kullanim_disi', 'FL-03', 'hasarli'], ['ekipman_kullanim_disi', 'TS-03', 'hasarli']]);
  assert.ok(olaylar.every((o) => o.imzaDogru && o.proje === 'zimmet'));
});

test('MCP varsayılan kapalı: demo ve kurum kipinde /mcp 404 (kurum kurulumu yapay zekâ bağlantısını kendisi açar)', async () => {
  for (const env of [{}, { DEMO_MODE: 'false', KIOSK_KODU: 'kurum2026abcdef' }]) {
    const { istek, kapat } = await sunucu(env);
    try {
      assert.equal((await istek('/mcp', { govde: {} })).durum, 404);
    } finally { kapat(); }
  }
});

test('İngilizce CSV: durum, tür ve bölge de İngilizce (N7)', async (t) => {
  const s = await sunucu({});
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  for (const yol of ['/api/disa/envanter.csv', '/api/disa/hasar.csv']) {
    const oku = async (dil) => (await s.istek(yol, { basliklar: { 'x-dil': dil } })).veri.trim().split('\r\n').map((x) => x.split(';'));
    const en = await oku('en'), tr = await oku('tr');
    assert.equal(en.length, tr.length);
    for (const ad of ['Type', 'Area', 'Status', 'Permanent assignment', 'Equipment']) {
      const i = en[0].indexOf(ad);
      if (i < 0) continue;
      for (const r of en.slice(1)) assert.doesNotMatch(r[i], /[çğıöşüÇĞİÖŞÜ]|Zimmetli|Telsiz|hay|evet/, `${yol} ${ad}: ${r[i]}`);
    }
    assert.ok(tr.slice(1).some((r) => r.includes('Boşta')), 'Türkçesi değişmez');
  }
});

test('kurum: aynı anda gönderilen PIN denemeleri de tek tek sayılır (kilit yarışla aşılamaz)', async (t) => {
  // PIN özeti arka planda hesaplanır; 17 Aralık 2026'ya kadar eşzamanlı 99 yanlış tek deneme sayılıyor, 100. istekteki
  // doğru PIN kabul ediliyordu. Doğru PIN en sonda: beş yanlıştan sonra sonucu söylenmemeli.
  const s = await sunucu({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK });
  t.after(s.kapat);
  s.app.kurumStore.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin) VALUES ('K-20417', '20417', 'Ali Yılmaz', 'calisan', 1, ?)", s.app.parolaOzeti('482913'));
  const pinler = [...Array.from({ length: 60 }, (_, i) => String(100000 + i)), '482913'];
  const durumlar = (await Promise.all(pinler.map((pin) => s.istek('/api/benim', { govde: { k: KIOSK, sicil: '20417', pin } })))).map((r) => r.durum);
  assert.equal(durumlar.filter((d) => d === 401).length, 5, 'yalnız 5 yanlış değerlendirilir');
  assert.equal(durumlar.filter((d) => d === 200).length, 0, 'doğru PIN kilitten geçmez');
  assert.equal(durumlar.at(-1), 429);
});

test('kurum: aynı anda gönderilen parola denemeleri de tek tek sayılır; hesap başına sınır var', async (t) => {
  const s = await sunucu({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK });
  t.after(s.kapat);
  s.app.kurumStore.run("INSERT INTO kisi (kod, sicil, ad, rol, eposta, parola) VALUES ('K-A1', '901', 'Amir', 'amir', 'amir@firma.test', ?)", s.app.parolaOzeti('cok-gizli-parola-1'));
  const dene = (parola) => s.istek('/api/giris', { govde: { eposta: 'amir@firma.test', parola } });
  const durumlar = (await Promise.all([...Array.from({ length: 40 }, (_, i) => `yanlis-${i}`), 'cok-gizli-parola-1'].map(dene))).map((r) => r.durum);
  assert.equal(durumlar.filter((d) => d === 401).length, 10);
  assert.equal(durumlar.filter((d) => d === 200).length, 0);
});

// Kullanıcının kör testi (17 Aralık 2026): forklift üzerindeyken reach truck alınabiliyordu; kioskta kalabalık listeden
// herhangi biri seçilip onun adına işlem yapılabiliyordu.
test('kör test: bir kişi aynı anda tek araç alır; kimse başkasının adına işlem yapamaz', async (t) => {
  const s = await sunucu({}, () => Date.parse('2026-12-17T09:00:00Z'));
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  const bos = (await s.istek('/api/kiosk')).veri.ekipmanlar.filter((e) => !e.kimde && e.durum === 'uygun' && !['gecti', 'yok', 'uygunsuz'].includes(e.kontrol.durum));
  await s.istek('/api/rol', { govde: { rol: 'calisan' } });
  const al = async (kisi, tur) => {
    const e = (await s.istek(`/api/ekipman/${bos.find((x) => x.tur === tur && !x.alindi).kod}`)).veri;
    const r = await s.istek('/api/teslim', { govde: { ...kisi, ekipman: e.kod, cevaplar: Object.fromEntries(e.liste.map((m) => [m, true])) } });
    if (r.veri.tamam) bos.find((x) => x.kod === e.kod).alindi = true;
    return { ...r.veri, http: r.durum, kod: e.kod };
  };
  const kemal = kimlik('10204');
  const f = await al(kemal, 'forklift');
  assert.equal(f.tamam, true);
  const ikinci = await al(kemal, 'reach');
  assert.equal(ikinci.kapi, 3);
  assert.equal(ikinci.neden, `Üzerinde ${f.kod} var. Aynı anda tek araç kullanılır; önce onu iade et.`);
  // Aynı anda gelen iki istekten yalnız biri geçer
  assert.equal((await s.istek('/api/iade', { govde: { ...kemal, ekipman: f.kod, durum: 'saglam' } })).durum, 200);
  const [a, b] = await Promise.all([al(kemal, 'forklift'), al(kemal, 'reach')]);
  assert.equal([a, b].filter((x) => x.tamam).length, 1, 'aynı anda iki araç');

  const katalog = (await s.istek('/api/katalog')).veri;
  assert.equal(katalog.kisiler, undefined, 'kişi listesi dışarı verilmez');
  // Kişi kodu kimlik sayılmaz; sicil PIN'siz ya da yanlış PIN'le geçmez; oturumdaki çalışan adına sessizce işlem yapılmaz
  assert.equal((await al({ kisi: 'K-O01' }, 'telsiz')).http, 400);
  assert.equal((await al({ sicil: '10201' }, 'telsiz')).http, 400);
  assert.equal((await al({ sicil: '10201', pin: kemal.pin }, 'telsiz')).http, 401);
  assert.equal((await s.istek('/api/benim', { govde: { sicil: '10201', pin: kemal.pin } })).durum, 401, 'başkasının listesi açılmaz');
  // Amir sicilsiz işlemde yalnız kendi adına alır; gönderilen kişi kodu dikkate alınmaz
  await s.istek('/api/rol', { govde: { rol: 'amir' } });
  assert.equal((await al({ kisi: 'K-O01' }, 'telsiz')).ad, 'Ayşe Koç');
});

// Ön test (18 Aralık 2026): pano, kullanım oranını katalogdaki örnek ekipman sayısına bölüyordu; kurumda tek forklift
// varken "8 adet" yazıp tam gün kullanılan aracı %12 gösteriyordu. Kurumda olmayan tür (telsiz) panoda %0 diye çıkıyordu.
test('ön test: pano kullanım oranı kurumun kendi ekipman sayısıyla hesaplanır', async (t) => {
  const an = Date.parse('2026-12-18T09:00:00Z');
  const s = await sunucu({ DEMO_MODE: 'false', KIOSK_KODU: KIOSK }, () => an);
  t.after(s.kapat);
  const db = s.app.kurumStore;
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, eposta, parola) VALUES ('K-Y1', '10001', 'Yönetici', 'yonetici', 'yon@firma.test', ?)", s.app.parolaOzeti('cok-gizli-parola-3'));
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya) VALUES ('K-20417', '20417', 'Ali Yılmaz', 'calisan', 1)");
  db.run("INSERT INTO ekipman (kod, tur, ad, bolge, durum, son_kontrol) VALUES ('FL-01', 'forklift', 'Forklift 1', 'Şarj', 'uygun', ?)", an - 30 * 86_400_000);
  // 30 gün boyunca hep birinin üzerinde: kullanım %100 olmalı
  db.run("INSERT INTO zimmet (id, ekipman, kisi, alis, kalici) VALUES ('Z-00001', 'FL-01', 'K-20417', ?, 0)", an - 31 * 86_400_000);
  assert.equal((await s.istek('/api/giris', { govde: { eposta: 'yon@firma.test', parola: 'cok-gizli-parola-3' } })).durum, 200);
  const k = (await s.istek('/api/pano')).veri.kullanim;
  assert.deepEqual(k.map((x) => [x.tur, x.adet, x.oran]), [['forklift', 1, 100]], 'yalnız kurumdaki tür, kendi adediyle');
});

// Ön test (18 Aralık 2026): demoda "Çalışan" rolü kiosk ızgarasında her ekipmanın kimde olduğunu adıyla görüyordu; kurumdaki
// girişsiz kiosk adı göstermez. Demo, kimlik ve yetkide kurumun aynısıdır (hata defteri: "Demoda kimlik listeden seçiliyordu").
test('ön test: demoda çalışan kioskta, kurumdaki gibi, ekipmanın kimde olduğunu adıyla görmez', async (t) => {
  const s = await sunucu({}, () => Date.parse('2026-12-17T09:00:00Z'));
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  const adli = async () => (await s.istek('/api/kiosk')).veri.ekipmanlar.filter((e) => e.kimde?.ad || e.kimde?.kisi);
  assert.ok((await adli()).length > 0, 'amir adları görür');
  await s.istek('/api/rol', { govde: { rol: 'calisan' } });
  assert.deepEqual(await adli(), [], 'çalışan rolü kioskta ad görmez');
  const dolu = (await s.istek('/api/kiosk')).veri.ekipmanlar.find((e) => e.kimde);
  assert.equal((await s.istek(`/api/ekipman/${dolu.kod}`)).veri.kimde.ad, undefined);
});

// Ön test (18 Aralık 2026, hoyrat): sözlüğe doğrudan bakılınca "__proto__" gibi girdiler "tanımlı" sayılıyordu; takvimde
// olmayan gün (30 Şubat) Date.parse ile sessizce 2 Mart'a dönüyordu.
test('ön test: "__proto__" gibi girdiler ve takvimde olmayan gün reddedilir; kayıt bozulmaz, 500 olmaz', async (t) => {
  const s = await sunucu({}, () => Date.parse('2026-12-17T09:00:00Z'));
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  assert.equal((await s.istek('/api/rol', { govde: { rol: 'constructor' } })).durum, 400, 'bilinmeyen rol');
  assert.equal((await s.istek('/api/kiosk')).durum, 200);
  const bos = (await s.istek('/api/kiosk')).veri.ekipmanlar.find((e) => e.tur === 'terminal' && e.gorunen === 'bosta');
  const evet = Object.fromEntries(bos.liste.map((m) => [m, true]));
  const al = await s.istek('/api/teslim', { govde: { ...kimlik('10209'), ekipman: bos.kod, cevaplar: evet } });
  assert.equal(al.durum, 201, JSON.stringify(al.veri));
  for (const durum of ['__proto__', 'constructor', 'toString']) {
    assert.equal((await s.istek('/api/iade', { govde: { ...kimlik('10209'), ekipman: bos.kod, durum, not: 'Kasa çatlak görünüyor' } })).durum, 400, `iade durumu ${durum}`);
  }
  assert.ok((await s.istek(`/api/ekipman/${bos.kod}`)).veri.kimde, 'zimmet açık kaldı');
  const kontrol = (imza, tarih = '2026-12-01') => s.istek('/api/ekipman/FL-01/kontrol', { govde: { tarih, uygun: true, katip: true, imza } });
  assert.equal((await kontrol('__proto__')).durum, 400, 'imza türü');
  assert.equal((await kontrol('e_imza', '2026-02-30')).durum, 400, '30 Şubat kontrol tarihi');
  await s.istek('/api/rol', { govde: { rol: 'yonetici' } });
  assert.equal((await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O01', sebep: '__proto__', baslangic: '2026-12-01' } })).durum, 400, 'eğitim sebebi');
  assert.equal((await s.istek('/api/egitim-sarti', { govde: { kisi: 'K-O01', sebep: 'is_kazasi', baslangic: '2026-11-31' } })).durum, 400, '31 Kasım');
  const belge = await s.istek('/api/belgeler', { govde: { kisi: 'K-O09', tur: 'forklift', bitis: '2027-02-30' } });
  assert.equal(belge.durum, 400, '30 Şubat bitiş');
  assert.match(belge.veri.hata, /geçersiz/);
  assert.equal((await s.istek('/api/belgeler', { govde: { kisi: 'K-O09', tur: 'forklift', bitis: '2028-02-29' } })).durum, 201, 'artık yıl 29 Şubat geçerli');
});

test('İngilizce demoda kişi adları İngilizcedir; Türkçe istekte ad değişmez', async (t) => {
  const s = await sunucu({});
  t.after(s.kapat);
  await s.istek('/api/demo', { govde: {} });
  const al = async (basliklar) => JSON.stringify((await s.istek('/api/oturum', { basliklar })).veri) + JSON.stringify((await s.istek('/api/belgeler', { basliklar })).veri);
  const tr = await al({}), en = await al({ 'x-dil': 'en' });
  assert.match(tr, /Kemal Aksoy/); assert.doesNotMatch(tr, /Steve Clark/);
  assert.match(en, /Steve Clark/); assert.doesNotMatch(en, /Kemal Aksoy/);
});
