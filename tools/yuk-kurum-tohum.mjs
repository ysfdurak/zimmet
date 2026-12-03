// Yalnız yük testi kabında: kurum veritabanını gerçekçi bir geçmişle doldurur, çalışanlara PIN ve amir/yöneticiye
// giriş hesabı verir. Kurum kipi testinde (tek veritabanı, her teslimde sicil + PIN) veri boş kalırsa ölçüm iyimser çıkar.
//   YUK_KURUM_TOHUM=1 YUK_KURUM_PAROLA='…' YUK_PIN=482913 node tools/yuk-kurum-tohum.mjs
// Güvenlik: YUK_KURUM_TOHUM=1 ve YUK_TESTI_ANAHTARI olmadan çalışmaz; içinde kişi olan bir veritabanına dokunmaz.
import { loadConfig } from '../server/config.js';
import { createApp } from '../server/app.js';
import { alaniDoldur } from '../src/cekirdek/uretici.js';

const parola = process.env.YUK_KURUM_PAROLA || '';
const pin = process.env.YUK_PIN || '';
if (process.env.YUK_KURUM_TOHUM !== '1' || !process.env.YUK_TESTI_ANAHTARI || parola.length < 12 || !/^\d{6}$/.test(pin)) {
  console.error('Yalnız yük testi kabında: YUK_KURUM_TOHUM=1, YUK_TESTI_ANAHTARI, en az 12 karakterlik YUK_KURUM_PAROLA ve 6 haneli YUK_PIN gerekli.');
  process.exit(1);
}
const config = loadConfig({ ...process.env, DEMO_MODE: 'false' });
const app = createApp({ config });
const db = app.kurumStore;
if (db.get('SELECT COUNT(*) AS n FROM kisi').n > 0) {
  console.error('Bu veritabanında kişi var: dokunulmadı.');
  process.exit(1);
}
alaniDoldur(db, Date.now());
const pinOzeti = app.parolaOzeti(pin);
db.run("UPDATE kisi SET pin = ? WHERE rol = 'calisan'", pinOzeti);
// Sentetik veride 14 çalışan var; 1000 kişilik testte sicil başına çakışma gerçekçi olmasın diye 600 çalışan daha
// (sicil 20001-20600, üç vardiya). Ekipman sayısı aynı kalır: kalabalık vardiya başında boş ekipman bulmak zorlaşır.
for (let i = 1; i <= 600; i++) {
  db.run("INSERT INTO kisi (kod, sicil, ad, rol, vardiya, pin, aktif) VALUES (?, ?, ?, 'calisan', ?, ?, 1)", `K-Y${i}`, String(20000 + i), `Yük Çalışan ${i}`, (i % 3) + 1, pinOzeti);
}
db.run("UPDATE kisi SET eposta = 'yuk-amir@firma.test', parola = ? WHERE kod = 'K-AKOC'", app.parolaOzeti(parola));
db.run("UPDATE kisi SET eposta = 'yuk-yonetici@firma.test', parola = ? WHERE kod = 'K-NBOZKURT'", app.parolaOzeti(parola));
const n = db.get("SELECT COUNT(*) AS n FROM kisi WHERE rol = 'calisan'").n;
console.log(`Kurum yük testi verisi hazır: ${n} çalışana PIN, amir ve yönetici hesabı.`);
app.kapat();
process.exit(0);
