// Zimmet sunucusu — başlatma.  Kullanım: npm start   (ayarlar: .env.example, docs/SUNUCU_KURULUMU.md)
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { monitorEventLoopDelay, PerformanceObserver } from 'node:perf_hooks';
import { getHeapStatistics } from 'node:v8';
import { loadConfig } from './config.js';
import { createApp } from './app.js';

const log = (msg) => console.log(`${new Date().toISOString()} ${msg}`);
const config = loadConfig();
if (config.errors.length) {
  console.error('Zimmet başlatılamadı, ayarları kontrol et:\n - ' + config.errors.join('\n - '));
  process.exit(1);
}
mkdirSync(config.dataDir, { recursive: true });
const app = createApp({ config, log });
setInterval(() => app.bakim(), 3600e3).unref();
app.bakim();

const server = createServer(app.handle);
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
// Boşta bağlantı 65 sn açık kalır (Node varsayılanı 5 sn). Ters vekil (Caddy) ve tarayıcı bağlantıyı yeniden kullanır;
// 5 sn'de kapanınca düşünme süresi olan her kullanıcı her istekte yeni bağlantı açıyordu. Olay döngüsü 1-1,5 sn
// duraklayınca kabul kuyruğu (511) taşıyor, düşen SYN 1-3-7-15 sn sonra yeniden deneniyordu: sunucuda 3 sn'yi aşan
// istek 0 iken istemcide p99 10 sn ve 30 sn zaman aşımı (yük testi, Aralık 2026). Kuyruk da 2048'e çıktı.
server.keepAliveTimeout = 65_000;
server.listen({ port: config.port, host: config.host, backlog: 2048 }, () => {
  log(`Zimmet: ${config.appUrl} (dinlenen ${config.host}:${config.port}) · mod: ${config.demo ? `demo (alan ${config.demoSaat} saat, en çok ${config.demoMax})` : 'kurum'} · MCP: ${config.mcpEnabled ? 'açık' : 'kapalı'}${config.yukTestiAnahtari ? ' · UYARI: yük testi anahtarı AÇIK (test bitince .env\'den YUK_TESTI_ANAHTARI satırını sil)' : ''}`);
});

// Yük testi tanısı (yalnız YUK_TESTI_ANAHTARI açıkken): 5 sn'de bir olay döngüsü gecikmesi, GC süresi, bellek, bağlantı.
if (config.yukTestiAnahtari) {
  const h = monitorEventLoopDelay({ resolution: 20 }); h.enable();
  let gc = 0, gcEnUzun = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) { gc += e.duration; gcEnUzun = Math.max(gcEnUzun, e.duration); } }).observe({ entryTypes: ['gc'] });
  setInterval(() => {
    const m = process.memoryUsage(), hs = getHeapStatistics();
    server.getConnections((_, baglanti) => {
      log(`TANI dongu_max=${(h.max / 1e6).toFixed(0)}ms dongu_p99=${(h.percentile(99) / 1e6).toFixed(0)}ms gc=${gc.toFixed(0)}ms gc_en_uzun=${gcEnUzun.toFixed(0)}ms yigin=${(m.heapUsed / 1048576).toFixed(0)}/${(hs.heap_size_limit / 1048576).toFixed(0)}MB rss=${(m.rss / 1048576).toFixed(0)}MB harici=${(m.external / 1048576).toFixed(0)}MB baglanti=${baglanti}`);
      h.reset(); gc = 0; gcEnUzun = 0;
    });
  }, 5000).unref();
}

function shutdown(signal) {
  log(`${signal} alındı, kapanıyor…`);
  server.close(() => { app.kapat(); process.exit(0); });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
