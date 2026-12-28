// SQLite deposu (Node'un yerleşik node:sqlite modülü; ek paket yok). Her SQL parametrelidir.
// Bir dosya = bir çalışma alanı: kurum kurulumunda tek dosya (zimmet.db), demoda her ziyaretçiye ayrı dosya.
//
//   ekipman      paylaşımlı ekipman: durum (uygun / kullanim_disi / kayip), son uygun periyodik kontrol ve raporu
//                (son_rapor, JSON); son_uygunsuz: ondan sonraki uygunsuz kontrol (yeni uygun kontrol girilince boşalır)
//   kisi         çalışan, amir, yönetici; kurumda PIN ya da parola özeti
//   belge        yetki belgeleri (kişi × tür × bitiş)
//   zimmet       teslim ve iade hareketi; liste_tarihi: son vardiya başı kontrol listesinin anı (NULL: teslimdeki, alış anı);
//                kontrol_cevabi teslimdeki ve vardiya değişince yeniden doldurulan kontrol listesi cevapları (tarih: yeniden dolduruluş)
//   engel        geçmeyen teslim denemeleri (hangi kapı, neden)
//   olay         ekipmanın başına gelenler: hasar, eksik, kayıp, bulundu, kullanım dışı, geri açıldı
//   fotograf     hasar fotoğrafları: demoda hazır sahne kodu, kurumda diskteki dosya
//   oturum       amir ve yönetici oturumları (yalnız kurum); pin_deneme yanlış PIN sayacı
//   denetim      kim, ne zaman, neyi değiştirdi (yalnız eklenir)
//   egitim_sarti işe dönüş eğitimi şartı (6 aydan uzun ayrılık, iş kazası, meslek hastalığı); egitim NULL ise açık, 2. kapıyı kapatır
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

// egitim_sarti.sebep kısıtı src/cekirdek/katalog.js › EGITIM_SEBEPLERI ile aynı olmalı (tests/meslek-hastaligi.test.js).
const EGITIM_SARTI = `
  CREATE TABLE IF NOT EXISTS egitim_sarti (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kisi TEXT NOT NULL REFERENCES kisi(kod), sebep TEXT NOT NULL CHECK (sebep IN ('uzun_ayrilik', 'is_kazasi', 'meslek_hastaligi')),
    baslangic INTEGER NOT NULL, egitim INTEGER, ekleyen TEXT NOT NULL, kapatan TEXT, tarih INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS egitim_sarti_kisi ON egitim_sarti (kisi, egitim);`;

const SEMA = `
  CREATE TABLE IF NOT EXISTS meta (anahtar TEXT PRIMARY KEY, deger TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS ekipman (
    kod TEXT PRIMARY KEY, tur TEXT NOT NULL, ad TEXT NOT NULL, bolge TEXT,
    durum TEXT NOT NULL CHECK (durum IN ('uygun', 'kullanim_disi', 'kayip')), durum_notu TEXT, son_kontrol INTEGER,
    son_rapor TEXT, son_uygunsuz INTEGER, uygunsuz_rapor TEXT);
  CREATE TABLE IF NOT EXISTS kisi (
    kod TEXT PRIMARY KEY, sicil TEXT NOT NULL UNIQUE, ad TEXT NOT NULL, rol TEXT NOT NULL, vardiya INTEGER,
    eposta TEXT UNIQUE, pin TEXT, parola TEXT, aktif INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE IF NOT EXISTS belge (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kisi TEXT NOT NULL REFERENCES kisi(kod), tur TEXT NOT NULL,
    baslangic INTEGER NOT NULL, bitis INTEGER NOT NULL, belge_no TEXT, ekleyen TEXT, tarih INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS belge_kisi ON belge (kisi, tur);
  CREATE TABLE IF NOT EXISTS zimmet (
    id TEXT PRIMARY KEY, ekipman TEXT NOT NULL REFERENCES ekipman(kod), kisi TEXT NOT NULL REFERENCES kisi(kod),
    alis INTEGER NOT NULL, iade INTEGER, iade_durumu TEXT, iade_notu TEXT, iade_eden TEXT, kalici INTEGER NOT NULL DEFAULT 0, tutanak TEXT, veren TEXT, teslim_notu TEXT, liste_tarihi INTEGER);
  CREATE INDEX IF NOT EXISTS zimmet_acik ON zimmet (iade, ekipman);
  CREATE INDEX IF NOT EXISTS zimmet_kisi ON zimmet (kisi, alis);
  CREATE INDEX IF NOT EXISTS zimmet_alis ON zimmet (kalici, alis);   -- pano: son 30 gün ve haftalık teslim sayımı
  CREATE INDEX IF NOT EXISTS zimmet_ekipman ON zimmet (ekipman, alis);   -- hasar sicili: ekipman başına teslim sayısı (ZIM-04)
  CREATE TABLE IF NOT EXISTS kontrol_cevabi (zimmet TEXT NOT NULL REFERENCES zimmet(id), madde TEXT NOT NULL, cevap INTEGER NOT NULL, tarih INTEGER);
  CREATE TABLE IF NOT EXISTS engel (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tarih INTEGER NOT NULL, ekipman TEXT NOT NULL, kisi TEXT NOT NULL, kapi INTEGER NOT NULL, neden TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS engel_tarih ON engel (tarih);
  CREATE TABLE IF NOT EXISTS sayim (
    id TEXT PRIMARY KEY, tarih INTEGER NOT NULL, kim TEXT NOT NULL, bolge TEXT NOT NULL, beklenen INTEGER NOT NULL,
    bulunan INTEGER NOT NULL, eksik TEXT NOT NULL DEFAULT '[]', fazla TEXT NOT NULL DEFAULT '[]');
  CREATE INDEX IF NOT EXISTS sayim_tarih ON sayim (bolge, tarih);
  CREATE TABLE IF NOT EXISTS olay (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tarih INTEGER NOT NULL, ekipman TEXT NOT NULL, tur TEXT NOT NULL, not_metni TEXT, kim TEXT NOT NULL, zimmet TEXT);
  CREATE INDEX IF NOT EXISTS olay_ekipman ON olay (ekipman, tarih);
  CREATE INDEX IF NOT EXISTS olay_tur ON olay (tur, tarih);          -- pano ve envanter: hasar / eksik / kayıp sayımı
  CREATE TABLE IF NOT EXISTS fotograf (
    id TEXT PRIMARY KEY, sahip_tur TEXT NOT NULL, sahip_id TEXT NOT NULL, sahne TEXT, dosya TEXT, tarih INTEGER NOT NULL, yukleyen TEXT);
  CREATE TABLE IF NOT EXISTS oturum (ozet TEXT PRIMARY KEY, kisi TEXT NOT NULL, bitis INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS oturum_bitis ON oturum (bitis);         -- her girişte süresi geçmiş oturum silme
  CREATE TABLE IF NOT EXISTS pin_deneme (sicil TEXT PRIMARY KEY, sayi INTEGER NOT NULL, son INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS denetim (
    id INTEGER PRIMARY KEY AUTOINCREMENT, tarih INTEGER NOT NULL, kim TEXT NOT NULL, eylem TEXT NOT NULL, nesne TEXT, ayrinti TEXT);
  ${EGITIM_SARTI}
`;

/** Eski dosyalara sonradan eklenen sütunlar (CREATE TABLE IF NOT EXISTS var olan tabloya sütun eklemez). */
function gocler(db) {
  const sutunlar = (t) => new Set(db.prepare(`PRAGMA table_info(${t})`).all().map((s) => s.name));
  const ekipman = sutunlar('ekipman');
  if (!ekipman.has('son_rapor')) db.exec('ALTER TABLE ekipman ADD COLUMN son_rapor TEXT');
  if (!ekipman.has('son_uygunsuz')) {
    db.exec('ALTER TABLE ekipman ADD COLUMN son_uygunsuz INTEGER; ALTER TABLE ekipman ADD COLUMN uygunsuz_rapor TEXT;');
    // Eski sürüm uygunsuz sonucu yalnız olay metnine, kontrolün gerçek tarihini denetim kaydına yazıyordu: hâlâ kullanım
    // dışı olan ekipmanda ikisinden geri kurulur. Olayın tarihi kaydın GİRİLDİĞİ gündür; denetim satırı yoksa (örnek veri) o
    // kullanılır. Sonradan girilen, tarihi daha eski olmayan uygun kontrol uygunsuzluğu kapatır. Uygunsuz çıkıp eski sürümde
    // onarım notuyla geri açılmış ekipman burada kapatılmaz (kullanıcı kararı bekliyor; docs/PROJE.md §9b).
    const ogle = (t) => Math.floor((t + 10_800_000) / 86_400_000) * 86_400_000 + 32_400_000; // o günün Türkiye öğlesi, formdaki gibi
    const kontrolGunu = (o) => {
      const d = db.prepare("SELECT ayrinti FROM denetim WHERE nesne = ? AND eylem = 'kontrol_girildi' AND tarih = ?").get(o.ekipman, o.tarih);
      let t = NaN;
      try { t = Date.parse(`${JSON.parse(d.ayrinti).tarih}T09:00:00Z`); } catch { /* denetim satırı yok ya da okunmuyor */ }
      return Number.isFinite(t) ? t : ogle(o.tarih);
    };
    for (const { kod } of db.prepare("SELECT kod FROM ekipman WHERE durum = 'kullanim_disi'").all()) {
      let uygunsuz = null;
      for (const o of db.prepare("SELECT ekipman, tarih, tur, not_metni FROM olay WHERE ekipman = ? AND tur IN ('kontrol', 'geri_acildi', 'kullanim_disi') ORDER BY tarih, id").all(kod)) {
        if (o.tur === 'geri_acildi') uygunsuz = null;
        else if (o.tur === 'kontrol') { if (uygunsuz && kontrolGunu(o) >= uygunsuz) uygunsuz = null; }
        else if (String(o.not_metni).startsWith('Periyodik kontrol uygunsuz:')) uygunsuz = Math.max(uygunsuz ?? 0, kontrolGunu(o));
      }
      if (uygunsuz) db.prepare('UPDATE ekipman SET son_uygunsuz = ? WHERE kod = ?').run(uygunsuz, kod);
    }
  }
  if (!sutunlar('zimmet').has('teslim_notu')) {
    db.exec('ALTER TABLE zimmet ADD COLUMN teslim_notu TEXT');
    // Kalıcı zimmetin teslim notu eskiden iade_notu sütunundaydı (iadede üstüne yazılıyordu); açık olanlarınki taşınır.
    db.exec('UPDATE zimmet SET teslim_notu = iade_notu, iade_notu = NULL WHERE kalici = 1 AND iade IS NULL');
  }
  // 0.4.0: vardiya sınırını aşan araç zimmetinde yeniden kontrol listesi (liste_tarihi; NULL ise alış anı geçerlidir)
  // 24 Aralık 2026 (ZIM-02): iptal edilen belge silinmez, kapıda sayılmaz.
  if (!sutunlar('belge').has('iptal')) db.exec('ALTER TABLE belge ADD COLUMN iptal INTEGER; ALTER TABLE belge ADD COLUMN iptal_eden TEXT; ALTER TABLE belge ADD COLUMN iptal_gerekce TEXT');
  if (!sutunlar('zimmet').has('liste_tarihi')) db.exec('ALTER TABLE zimmet ADD COLUMN liste_tarihi INTEGER');
  if (!sutunlar('kontrol_cevabi').has('tarih')) db.exec('ALTER TABLE kontrol_cevabi ADD COLUMN tarih INTEGER');
  // 0.3.3: meslek hastalığı sonrası işe dönüş (yönetmelik RG 02.04.2026; ikincil kaynaklara göre m. 19). SQLite CHECK
  // kısıtını yerinde değiştiremez: tablo yeni kısıtla kurulur, satırlar id'leriyle aynen taşınır (sebepler değişmez),
  // AUTOINCREMENT sayacı korunur (silinmiş numara yeniden verilmesin), dizin yeniden kurulur. Hepsi tek işlemde.
  const egitimSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'egitim_sarti'").get()?.sql || '';
  if (!egitimSql.includes("'meslek_hastaligi'")) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const sayac = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'egitim_sarti'").get()?.seq;
      db.exec(`ALTER TABLE egitim_sarti RENAME TO egitim_sarti_eski; DROP INDEX IF EXISTS egitim_sarti_kisi; ${EGITIM_SARTI}
        INSERT INTO egitim_sarti (id, kisi, sebep, baslangic, egitim, ekleyen, kapatan, tarih)
          SELECT id, kisi, sebep, baslangic, egitim, ekleyen, kapatan, tarih FROM egitim_sarti_eski;
        DROP TABLE egitim_sarti_eski;`);
      if (sayac != null) db.prepare("UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = 'egitim_sarti'").run(sayac);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

// Bağlantı ayarları her açılışta verilir (dosyada kalıcı olan yalnız WAL). Demo alanları geçicidir (saatler içinde silinir):
// WAL yerine TRUNCATE ve synchronous=OFF. Yük testi (Aralık 2026): 1000 eşzamanlı ziyaretçide alanlar sürekli açılıp
// kapanıyor; WAL'da her açılış -wal/-shm dosyası kurup her kapanış checkpoint ve fsync yapıyordu (işlemcinin üçte biri).
// Geçici kipte açılış+sorgu+kapanış 1,4 ms → 0,14 ms. Kurum dosyası ve vitrin WAL + tam eşitlemede kalır (veri kaybı olmasın).
const AYAR = 'PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;';
const AYAR_KALICI = `PRAGMA journal_mode = WAL; ${AYAR}`;
// Demo alanında okuma işletim sisteminin sayfa önbelleğinden, bellek eşlemesiyle (mmap) yapılır; SQLite'ın kendi sayfa
// önbelleği küçük tutulur (25 Aralık 2026). Varsayılanda her açık alan dosyasının bir kopyasını da kendi önbelleğinde
// tutuyordu (alan başına ~0,2-0,3 MB, 200 alanda ~50 MB): aynı sayfalar iki kez bellekteydi ve kabın 384 MB sınırında
// işletim sisteminin önbelleğinden düşüyordu. Önbellekten düşen sayfa yeniden açılışta diskten okunur ve olay döngüsünü
// bloklar: SQLite'ın kendi okuması 4 KB'lık ayrı istekler, mmap'te eksik sayfa komşularıyla tek okumada gelir. Yerel ölçüm
// (ortak yük testinin zimmet kaydı, 384 MB cgroup, disk 1000 IOPS): eski p95 902 ms, yalnız küçük önbellek 345 ms, küçük
// önbellek + mmap 50 ms. Kurum dosyası ve vitrin varsayılanda kalır (tek dosya, önbellek sığar).
// Yeni demo dosyası 1 KB'lık sayfalarla kurulur (page_size yalnız boş dosyada etkili): 25 tablo ve dizinin çoğu birkaç
// satırlık, her biri en az bir sayfa tutuyordu. Dosya ~372 → ~268 KB, ekran sorguları aynı hızda (Node 26, 3 ölçüm).
// Ortak yük testinde 1000 etkin ziyaretçinin dosyaları belleğe ne kadar sığarsa o kadar az disk okunur: aynı gece Kalkan
// (~200 KB'lık dosya) disk beklemesi 6-8 ile yeşil, Zimmet (~372 KB) 3-18 arasında gidip geliyordu.
const AYAR_GECICI = `PRAGMA page_size = 1024; PRAGMA journal_mode = TRUNCATE; PRAGMA synchronous = OFF; PRAGMA cache_size = -64; PRAGMA mmap_size = 8388608; ${AYAR}`;

// Demo alanının şeması iki büyük-veri dizinini kurmaz (28 Aralık 2026): zimmet_alis (pano: son 30 gün ve haftalık sayım)
// ve zimmet_kisi ("üzerimdekiler"). İkisi kurumun yıllarca biriken zimmet tablosu içindir; demo alanında ~1200 satır var ve
// iki dizin dosyanın ~40 KB'ıydı (~264 → ~224 KB). Ortak yük testinde 1000 ziyaretçinin dosyaları 384 MB kaba sığmayınca
// alanlar diskten yeniden açılıyor, komşu kipte p95 26 ile 603 ms arasında gidip geliyordu (iki kararlı durum, 25-27 Aralık;
// hata defteri). Yerel ölçüm (Node 22, 300 çağrı): "üzerimdekiler" ~0,17 → ~0,30 ms, pano ~3,1 → ~3,9 ms; öteki ekranlar aynı.
// zimmet_ekipman kalır (hasar sicili dizinsiz 0,3 → 2,2 ms), zimmet_acik kalır (kiosk, teslim, iade). Ekranlar ve sonuçlar aynı.
const DEMODA_YOK = ['zimmet_kisi', 'zimmet_alis'];
export const SEMA_DEMO = SEMA.split('\n').filter((s) => !DEMODA_YOK.some((d) => s.includes(`INDEX IF NOT EXISTS ${d} `))).join('\n');

// Şeması güncel dosyada tablo ve göç denetimi atlanır: yük testi profilinde (15 Aralık 2026) bir alanı yeniden açmak
// işlemcinin %19'uydu, çoğu 20 "CREATE … IF NOT EXISTS" satırının her açılışta yeniden derlenmesiydi. Dosyanın hangi şemayla
// kurulduğu PRAGMA user_version'da durur; değer şema ve göç kodunun özetidir, yani şema değişince elle artırılması gerekmez.
export const SEMA_OZETI = createHash('sha256').update(SEMA + SEMA_DEMO + gocler.toString()).digest().readUInt32BE(0) >>> 1 || 1;

/** Bir çalışma alanı dosyasını açar (yoksa oluşturur). gecici: demo alanı (bkz. AYAR_GECICI). */
export function openStore(dosya, { gecici = false } = {}) {
  const db = new DatabaseSync(dosya);
  db.exec(gecici ? AYAR_GECICI : AYAR_KALICI);
  if (db.prepare('PRAGMA user_version').get().user_version !== SEMA_OZETI) {
    db.exec(gecici ? SEMA_DEMO : SEMA);
    gocler(db);
    db.exec(`PRAGMA user_version = ${SEMA_OZETI}`);
  }
  const hazir = new Map();
  /** Hazırlanmış sorgular önbelleklenir (aynı SQL tekrar derlenmez). */
  const q = (sql) => {
    let s = hazir.get(sql);
    if (!s) hazir.set(sql, (s = db.prepare(sql)));
    return s;
  };
  return {
    db,
    q,
    all: (sql, ...p) => q(sql).all(...p),
    get: (sql, ...p) => q(sql).get(...p),
    run: (sql, ...p) => q(sql).run(...p),
    /** Birden çok yazma tek işlemde: hepsi ya yazılır ya hiçbiri. */
    islem(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const sonuc = fn();
        db.exec('COMMIT');
        return sonuc;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    meta(anahtar, deger) {
      if (deger === undefined) return q('SELECT deger FROM meta WHERE anahtar = ?').get(anahtar)?.deger ?? null;
      q('INSERT INTO meta (anahtar, deger) VALUES (?, ?) ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger').run(anahtar, String(deger));
      return deger;
    },
    /** Sıradaki kimlik: "Z-00042", "S-0007". Önek + sıfırla doldurulmuş sayı. */
    // Sayaç meta tablosunda (Kalkan'daki çözümün aynısı; Zimmet'te ortak yük testi profili, Aralık 2026): eski sorgu
    // `ORDER BY length(id)` dizini kullanamadığı için her teslimde tüm zimmet kayıtlarını tarıyordu ve bunu yazma kilidi
    // (BEGIN IMMEDIATE) açıkken yapıyordu: 1.000 kayıtta 0,33 ms, 50.000'de 11 ms; o sırada başka teslim yazılamaz.
    // Sayaç yoksa (eski dosya, örnek veri) bir kez taranır. Kimliği sayaç dışında yazan olursa çakışmasın diye boş kimliğe
    // kadar ilerlenir (birincil anahtar dizini). Sayaç işlemle birlikte geri alınır: geri alınan teslim numara yakmaz.
    sonrakiId(tablo, onek, hane) {
      if (!['zimmet', 'fotograf', 'tutanak', 'sayim'].includes(tablo)) throw new Error('bilinmeyen tablo');
      const anahtar = `sira:${tablo}:${onek}`;
      let n = Number(q('SELECT deger FROM meta WHERE anahtar = ?').get(anahtar)?.deger || 0);
      if (!n) {
        const r = q(`SELECT id FROM ${tablo} WHERE id LIKE ? ORDER BY length(id) DESC, id DESC LIMIT 1`).get(onek + '%');
        n = r ? Number(r.id.slice(onek.length)) : 0;
      }
      let id;
      do { n += 1; id = onek + String(n).padStart(hane, '0'); } while (q(`SELECT 1 FROM ${tablo} WHERE id = ?`).get(id));
      q('INSERT INTO meta (anahtar, deger) VALUES (?, ?) ON CONFLICT(anahtar) DO UPDATE SET deger = excluded.deger').run(anahtar, String(n));
      return id;
    },
    denetim(kim, eylem, nesne, ayrinti, tarih = Date.now()) {
      q('INSERT INTO denetim (tarih, kim, eylem, nesne, ayrinti) VALUES (?, ?, ?, ?, ?)').run(tarih, kim, eylem, nesne ?? null, ayrinti == null ? null : JSON.stringify(ayrinti));
    },
    close: () => db.close(),
  };
}
