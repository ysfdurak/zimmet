// Kurum kurulumunda ekipman listesini yönetir. Türler ve kuralları (belge, kontrol listesi, periyot) src/cekirdek/katalog.js'te.
//
//   node tools/ekipman.js ekle FL-09 forklift "Forklift 9" "Şarj alanı" [son-kontrol-tarihi YYYY-AA-GG]
//   node tools/ekipman.js liste
//   node tools/ekipman.js turler
// Kod biçimi: büyük harf, rakam ve tire, en çok 20 karakter (T-01, T-100, EL-2024-0153). Ekipman silinmez; hurdaya çıkan "kullanım dışı" bırakılır
// (geçmişi ve hasar sicili kalsın). Docker'da: sudo docker exec -it zimmet node tools/ekipman.js …
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { TURLER, kodGecerli, turBul } from '../src/cekirdek/katalog.js';

const config = loadConfig({ ...process.env, DEMO_MODE: 'false', KIOSK_KODU: process.env.KIOSK_KODU || 'aracaracaracarac' });
const app = createApp({ config });
const db = app.kurumStore;
const [komut, kod, tur, ad, bolge, sonKontrol] = process.argv.slice(2);
const dur = (m) => { console.error(m); app.kapat(); process.exit(1); };

if (komut === 'ekle') {
  if (!kodGecerli(kod) || !turBul(tur) || !ad) dur('Kullanım: node tools/ekipman.js ekle <KOD> <tür> "<ad>" ["<yer>"] [son-kontrol YYYY-AA-GG]   (türler: node tools/ekipman.js turler)');
  const t = sonKontrol ? Date.parse(`${sonKontrol}T12:00:00+03:00`) : null;
  if (sonKontrol && !Number.isFinite(t)) dur('Son kontrol tarihi YYYY-AA-GG olmalı.');
  if (turBul(tur).periyotAy && !t) console.warn('Uyarı: bu tür periyodik kontrol ister; tarih girilmezse kioskta 1. kapıda durur.');
  db.run(`INSERT INTO ekipman (kod, tur, ad, bolge, durum, son_kontrol) VALUES (?, ?, ?, ?, 'uygun', ?)
    ON CONFLICT(kod) DO UPDATE SET tur = excluded.tur, ad = excluded.ad, bolge = excluded.bolge, son_kontrol = COALESCE(excluded.son_kontrol, ekipman.son_kontrol)`, kod, tur, ad, bolge || null, t);
  db.denetim('arac', 'ekipman_eklendi', kod, { tur });
  console.log(`Tamam: ${kod} (${turBul(tur).ad}).`);
} else if (komut === 'liste') {
  for (const e of db.all('SELECT kod, tur, ad, bolge, durum FROM ekipman ORDER BY tur, kod')) console.log([e.kod, turBul(e.tur)?.ad, e.ad, e.bolge ?? '-', e.durum].join('\t'));
} else if (komut === 'turler') {
  for (const t of TURLER) console.log([t.kod, t.ad, t.belge ? `belge: ${t.belge}` : 'belge yok', t.periyotAy ? `${t.periyotAy} ayda bir kontrol` : '', t.kalici ? 'kalıcı zimmet' : ''].filter(Boolean).join('\t'));
} else {
  console.log('Komutlar: ekle, liste, turler. Ayrıntı dosyanın başında.');
}
app.kapat();
process.exit(0);
