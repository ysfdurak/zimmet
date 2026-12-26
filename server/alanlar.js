// Çalışma alanları.
//   Demo: her ziyaretçiye ayrı SQLite dosyası (data/demo/<kimlik>.db), sentetik veriyle dolu. Son kullanımdan
//         demoSaat sonra silinir; aynı anda en çok demoMax alan; IP başına saatte demoIpSaat alan.
//   Vitrin: demo kurulumunda MCP'nin okuduğu ortak alan (data/vitrin.db), her gün yeniden üretilir.
//   Kurum: tek dosya (data/zimmet.db), sentetik veri yok.
import './i18n.js';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openStore } from './store.js';
import { alaniDoldur, gunBasi, URETICI_SURUMU } from '../src/cekirdek/uretici.js';
import { KuralHatasi } from '../src/cekirdek/kurallar.js';

const KIMLIK = /^[A-Za-z0-9_-]{22}$/;
// Bellekte açık tutulan alan sayısı (fazlası kapatılır, dosya kalır). Yük testi: 40 → p95 73 ms, 100 → 18 ms; bellek
// 171 → 215 MB (384 MB sınır). 15 Aralık 2026'da 100 → 200: 400'den çok etkin ziyaretçide neredeyse her istek alanı yeniden
// açıyordu. 500 alanla yerel ölçüm: yeniden açma %25 azaldı, bellek ~22 MB arttı.
export const ACIK_EN_COK = 200;
// Kullanımdaki alan kapatılmaz (yük testi, Aralık 2026): alanı almış bir istek gövdesini okurken (await) alan kapanırsa
// "database is not open" ile 500 alıyordu. İlk düzeltme kapatmayı 5 sn ertelemekti; 500 eşzamanlı alanda her istek bir
// alan açıp birini kapattığı için bekleyen bağlantılar binlere çıktı, bellek 384 MB konteyner sınırını aştı. Doğrusu sayaç:
// ac(id, sahip) alanı sahibin (HTTP yanıtı) 'close' olayına kadar kullanımda sayar; fazlası yalnız boştakilerden kapanır.
// Bellekte açık alan sayısı böylece en çok ACIK_EN_COK + o an süren istek sayısıdır.
// Önbellek DEMO_MAX'tan küçükse etkin alanlar sığmaz ve istekler alanı diskten yeniden açar (açılış, şema okuma, sorguları
// yeniden hazırlama). Yerel ölçüm (20 Aralık 2026, 1000 alan): istek başına işlemci 0,55 → 0,90 ms. Açık alan başına bellek
// ~0,45-0,6 MB olduğu için sınır 384 MB'ta büyütülemiyor; canlıda DEMO_MAX 200 = ACIK_EN_COK, hepsi sığar. Gece yük testi
// DEMO_MAX=5000 ile 1000 ziyaretçiyi aynı anda açık tutuyordu (19 Aralık, komşu kipi p95 535 ms): sunucu açılışta uyarır,
// TANI satırı istek ve yeniden açılış sayısını yazar.
// 25 Aralık 2026 (ortak yük testi aynı kodla bir koşuda p95 24 ms, ötekinde 700 ms): yeniden açılışın asıl bedeli işlemci
// değil diskti. Açık alanların SQLite önbellekleri dosyaların kopyasını tutup kabın belleğini doldurunca dosya sayfaları
// işletim sisteminin önbelleğinden düşüyor, yeniden açılan alan diskten sayfa sayfa okunuyordu; istek uzadıkça ziyaretçinin
// ardışık istekleri arasında alan önbellekten düşüyor, yeniden açılış %13 → %90 (geri besleme). Demo alanı artık mmap +
// küçük sayfa önbelleğiyle açılır (store.js › AYAR_GECICI): alan başına ~0,57 → ~0,43 MB, eksik sayfa tek okumada gelir.
// Koruma: tests/alan-bellek.test.js (bağlantı ayarı ve alan başına bellek bütçesi); TANI satırında disk_okuma.

/** DEMO_MAX bellekte açık tutulabilen alandan büyük mü? (sunucu açılışta uyarır) */
export const onbellegeSigmaz = (demoMax) => demoMax > ACIK_EN_COK;

export function alanYoneticisi({ config, simdi = Date.now, log = () => {} }) {
  const demoDir = join(config.dataDir, 'demo');
  mkdirSync(demoDir, { recursive: true });
  const acik = new Map(); // kimlik → { store, son, kullanan }
  const ipSayac = new Map(); // ip özeti → [zamanlar]
  let istek = 0, yenidenAcilis = 0; // alan isteyen istek ve diskten yeniden açılan alan sayısı (TANI satırı okur ve sıfırlar)

  const dosya = (id) => join(demoDir, `${id}.db`);
  function kapatFazla() {
    if (acik.size <= ACIK_EN_COK) return;
    const bos = [...acik.entries()].filter(([, a]) => !a.kullanan).sort((a, b) => a[1].son - b[1].son).slice(0, acik.size - ACIK_EN_COK);
    for (const [id, a] of bos) { a.store.close(); acik.delete(id); }
  }
  const sayi = () => readdirSync(demoDir).filter((f) => f.endsWith('.db')).length;

  return {
    /** Yeni demo alanı. ipAnahtari: IP'nin tuzlu özeti (IP yazılmaz). */
    olustur(ipAnahtari) {
      const an = simdi();
      const liste = (ipSayac.get(ipAnahtari) || []).filter((t) => an - t < 3_600_000);
      if (liste.length >= config.demoIpSaat) throw new KuralHatasi(__('Bu bağlantıdan bu saat içinde çok sayıda deneme alanı açıldı. Biraz sonra tekrar deneyin.'), { durum: 429 });
      if (sayi() >= config.demoMax) throw new KuralHatasi(__('Şu anda çok sayıda deneme alanı açık. Birkaç saat sonra tekrar deneyin.'), { durum: 503 });
      const id = randomBytes(16).toString('base64url').slice(0, 22);
      const store = openStore(dosya(id), { gecici: true });
      alaniDoldur(store, an);
      acik.set(id, { store, son: an, kullanan: 0 });
      ipSayac.set(ipAnahtari, [...liste, an]);
      kapatFazla();
      return id;
    },
    /** Var olan demo alanını açar; yoksa ya da kimlik bozuksa null. sahip (HTTP yanıtı) verilirse alan, sahip
     *  'close' olayını yayana kadar kullanımda sayılır ve kapatılmaz. */
    ac(id, sahip) {
      if (typeof id !== 'string' || !KIMLIK.test(id)) return null;
      const an = simdi();
      istek++;
      let a = acik.get(id);
      if (!a) {
        if (!existsSync(dosya(id))) return null;
        a = { store: openStore(dosya(id), { gecici: true }), son: 0, kullanan: 0 };
        acik.set(id, a);
        yenidenAcilis++;
      }
      if (sahip) {
        a.kullanan++;
        sahip.once('close', () => { a.kullanan--; kapatFazla(); });
      }
      if (an - a.son > 60_000) { try { utimesSync(dosya(id), new Date(an), new Date(an)); } catch { /* dosya silinmiş olabilir */ } }
      // Son kullanım kapatmadan önce yazılır: yeni açılan alan (son = 0) en eski sayılıp az önce açıldığı halde kapanmasın.
      a.son = an;
      kapatFazla();
      return a.store;
    },
    /** TANI satırı için: açık ve kullanımdaki alan; son okumadan beri alan isteyen istek ve diskten yeniden açılan alan. */
    tani() {
      let kullanimda = 0;
      for (const a of acik.values()) if (a.kullanan) kullanimda++;
      const sonuc = { acik: acik.size, kullanimda, istek, yenidenAcilis };
      istek = 0; yenidenAcilis = 0;
      return sonuc;
    },
    /** Süresi dolan demo alanlarını siler. Saatlik çağrılır. */
    temizle() {
      const an = simdi(), sinir = config.demoSaat * 3_600_000;
      let silinen = 0;
      for (const f of readdirSync(demoDir)) {
        const tam = join(demoDir, f);
        const id = f.replace(/\.db(-wal|-shm)?$/, '');
        if (!KIMLIK.test(id)) continue;
        try {
          if (an - statSync(join(demoDir, `${id}.db`)).mtimeMs < sinir) continue;
        } catch { /* ana dosya yoksa yan dosyalar da gider */ }
        const a = acik.get(id);
        if (a?.kullanan) continue; // süren isteği olan alan bir sonraki temizlikte silinir
        if (a) { a.store.close(); acik.delete(id); }
        rmSync(tam, { force: true });
        if (f.endsWith('.db')) silinen++;
      }
      for (const [k, v] of ipSayac) if (!v.some((t) => an - t < 3_600_000)) ipSayac.delete(k);
      if (silinen) log(`Demo temizliği: ${silinen} alan silindi.`);
      return silinen;
    },
    /** Vitrin alanı (MCP için). Günü eskimişse yeniden üretilir. */
    vitrin() {
      const yol = join(config.dataDir, 'vitrin.db');
      let a = acik.get('vitrin');
      const tazeMi = (s) => s.meta('uretici') === URETICI_SURUMU && gunBasi(Number(s.meta('uretim_zamani'))) === gunBasi(simdi());
      if (a && tazeMi(a.store)) return a.store;
      if (a) { a.store.close(); acik.delete('vitrin'); }
      for (const ek of ['', '-wal', '-shm']) rmSync(yol + ek, { force: true });
      const store = openStore(yol);
      alaniDoldur(store, simdi());
      acik.set('vitrin', { store, son: Number.MAX_SAFE_INTEGER, kullanan: 0 });
      return store;
    },
    /** Bellekte açık alan sayısı (test ve izleme için). */
    acikSayisi: () => acik.size,
    kapat() { for (const a of acik.values()) a.store.close(); acik.clear(); },
  };
}
