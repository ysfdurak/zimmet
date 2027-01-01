// Kurum kurulumunda kişileri yönetir: çalışan (sicil + PIN, kioskta), amir ve yönetici (e-posta + parola, ekranda).
// PIN ve parola ekrana yazılmaz; ortam değişkeninden ya da standart girişten okunur, veritabanına yalnız scrypt özeti yazılır.
//
//   ZIMMET_PIN=482913 node tools/kullanici.js calisan 20417 "Ali Yılmaz" 1        (sicil, ad, vardiya)
//   ZIMMET_PAROLA='…' node tools/kullanici.js yonetici 10001 "Nihat Bozkurt" nihat@firma.com
//   ZIMMET_PAROLA='…' node tools/kullanici.js amir 10101 "Ayşe Koç" ayse@firma.com 1
//   ZIMMET_PAROLA='…' node tools/kullanici.js isg 10011 "Elif Şahin" elif@firma.com   (kullanım dışı aracı yalnız bu rol açar)
//   ZIMMET_PIN=… node tools/kullanici.js pin 20417          (PIN değiştir; kilidi de açar)
//   node tools/kullanici.js liste
//   node tools/kullanici.js pasif 20417                       (ayrılan kişi; geçmişi silinmez)
// Docker'da: sudo docker exec -it zimmet node tools/kullanici.js …
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { ROLLER } from '../src/cekirdek/katalog.js';

const config = loadConfig({ ...process.env, DEMO_MODE: 'false', KIOSK_KODU: process.env.KIOSK_KODU || 'aracaracaracarac' });
const app = createApp({ config });
const db = app.kurumStore;
const [komut, sicil, ad, d1, d2] = process.argv.slice(2);

async function gizliOku(ad, ortam) {
  if (process.env[ortam]) return process.env[ortam];
  process.stdout.write(`${ad} (ekranda görünmez): `);
  process.stdin.setRawMode?.(true);
  let p = '';
  for await (const parca of process.stdin) {
    for (const c of parca.toString('utf8')) {
      if (c === '\r' || c === '\n') { process.stdin.setRawMode?.(false); process.stdout.write('\n'); return p; }
      if (c === '\u0003') process.exit(1);
      p = c === '\u007f' ? p.slice(0, -1) : p + c;
    }
  }
  return p;
}
const dur = (m) => { console.error(m); app.kapat(); process.exit(1); };
const sicilGecerli = (s) => /^\d{3,10}$/.test(String(s || ''));
const kodUret = (rol, s) => (rol === 'calisan' ? `K-${s}` : `K-Y${s}`);
// Aynı kişi iki sicille kayıtlı olabilir (çalışan ve amir). Adı aynı başka biri de olabilir: kapatılmaz, söylenir.
const adAnahtari = (v) => String(v ?? '').replace(/\p{DI}/gu, '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr').replace(/ı/g, 'i');   // "ALI" da Ali'dir
const KOLAY = new Set(['000000', '111111', '123456', '654321', '121212', '112233']);

if (komut === 'calisan') {
  if (!sicilGecerli(sicil) || !ad) dur('Kullanım: node tools/kullanici.js calisan <sicil> "<ad soyad>" [vardiya]');
  const pin = await gizliOku('6 haneli PIN', 'ZIMMET_PIN');
  if (!/^\d{6}$/.test(pin) || KOLAY.has(pin) || /^(\d)\1{5}$/.test(pin)) dur('PIN 6 rakam olmalı; 123456 gibi kolay PIN kabul edilmez.');
  const vardiya = d1 ? Number(d1) : null;
  db.run(`INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin, aktif) VALUES (?, ?, ?, 'calisan', ?, ?, 1)
    ON CONFLICT(sicil) DO UPDATE SET ad = excluded.ad, vardiya = excluded.vardiya, pin = excluded.pin, aktif = 1`, kodUret('calisan', sicil), sicil, ad, vardiya, app.parolaOzeti(pin));
  db.run('DELETE FROM pin_deneme WHERE sicil = ?', sicil);
  db.denetim('arac', 'kisi_eklendi', sicil, { rol: 'calisan' });
  console.log(`Tamam: ${ad} (sicil ${sicil}, çalışan).`);
} else if (komut === 'amir' || komut === 'isg' || komut === 'yonetici') {
  const eposta = String(d1 || '').trim().toLowerCase();
  if (!sicilGecerli(sicil) || !ad || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(eposta)) dur(`Kullanım: node tools/kullanici.js ${komut} <sicil> "<ad soyad>" <e-posta>${komut === 'amir' ? ' [vardiya]' : ''}`);
  const parola = await gizliOku('Parola (en az 12 karakter)', 'ZIMMET_PAROLA');
  if (parola.length < 12) dur('Parola en az 12 karakter olmalı.');
  const pin = process.env.ZIMMET_PIN; // amir de kioskta kendi adına işlem yapacaksa
  db.run(`INSERT INTO kisi (kod, sicil, ad, rol, vardiya, eposta, parola, pin, aktif) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(sicil) DO UPDATE SET ad = excluded.ad, rol = excluded.rol, vardiya = excluded.vardiya, eposta = excluded.eposta, parola = excluded.parola, pin = COALESCE(excluded.pin, kisi.pin), aktif = 1`,
  kodUret(komut, sicil), sicil, ad, komut, d2 ? Number(d2) : null, eposta, app.parolaOzeti(parola), pin && /^\d{6}$/.test(pin) ? app.parolaOzeti(pin) : null);
  db.denetim('arac', 'kisi_eklendi', sicil, { rol: komut });
  console.log(`Tamam: ${ad} (${eposta}, ${ROLLER[komut].ad}).`);
} else if (komut === 'pin') {
  if (!sicilGecerli(sicil) || !db.get('SELECT 1 FROM kisi WHERE sicil = ?', sicil)) dur('Böyle bir sicil yok.');
  const pin = await gizliOku('Yeni 6 haneli PIN', 'ZIMMET_PIN');
  if (!/^\d{6}$/.test(pin) || KOLAY.has(pin) || /^(\d)\1{5}$/.test(pin)) dur('PIN 6 rakam olmalı; kolay PIN kabul edilmez.');
  db.run('UPDATE kisi SET pin = ? WHERE sicil = ?', app.parolaOzeti(pin), sicil);
  db.run('DELETE FROM pin_deneme WHERE sicil = ?', sicil);
  db.denetim('arac', 'pin_degisti', sicil);
  console.log('PIN değişti, kilit açıldı.');
} else if (komut === 'liste') {
  for (const k of db.all('SELECT sicil, ad, rol, vardiya, eposta, aktif, pin IS NOT NULL AS pinli FROM kisi ORDER BY rol, sicil')) {
    console.log([k.sicil, k.ad, ROLLER[k.rol]?.ad, k.vardiya ?? '-', k.eposta ?? '-', k.pinli ? 'PIN var' : 'PIN yok', k.aktif ? '' : 'PASİF'].join('\t'));
  }
} else if (komut === 'pasif') {
  const k = db.get('SELECT kod, ad FROM kisi WHERE sicil = ?', String(sicil));
  if (!k) dur('Böyle bir sicil yok.');
  const acik = db.get('SELECT count(*) n FROM zimmet WHERE kisi = ? AND iade IS NULL', k.kod).n;
  if (acik) dur(`Bu kişinin üzerinde ${acik} açık zimmet var; önce iade alın.`);
  db.run('UPDATE kisi SET aktif = 0, pin = NULL, parola = NULL WHERE kod = ?', k.kod);
  db.run('DELETE FROM oturum WHERE kisi = ?', k.kod);
  db.denetim('arac', 'kisi_pasif', String(sicil));
  console.log('Pasif yapıldı (geçmiş kayıtlar duruyor).');
  for (const x of db.all('SELECT kod, sicil, ad, rol FROM kisi WHERE aktif = 1 ORDER BY sicil')) {
    if (x.kod === k.kod || adAnahtari(x.ad) !== adAnahtari(k.ad)) continue;
    console.log(`Dikkat: aynı adlı etkin kayıt var: ${x.ad} (sicil ${x.sicil}, ${ROLLER[x.rol]?.ad ?? x.rol}). Aynı kişiyse: node tools/kullanici.js pasif ${x.sicil}`);
  }
} else {
  if (komut) dur(`Bilinmeyen komut: ${komut}. Komutlar: calisan, amir, yonetici, pin, liste, pasif. Ayrıntı dosyanın başında.`);
  console.log('Komutlar: calisan, amir, yonetici, pin, liste, pasif. Ayrıntı dosyanın başında.');
}
app.kapat();
process.exit(0);
