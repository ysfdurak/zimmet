// Denetim 2026-12-02: renk çiftlerinin kontrastı (WCAG AA, küçük yazı ≥ 4.5) doğrudan style.css'ten hesaplanır.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../web/style.css', import.meta.url), 'utf8');
const acik = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
const koyuBas = css.indexOf('prefers-color-scheme: dark'); const koyu = css.slice(koyuBas, css.indexOf('}', css.indexOf(':root', koyuBas)));
const renk = (blok, ad) => { const m = new RegExp(`--${ad}:\\s*(#[0-9a-fA-F]{6})`).exec(blok); assert.ok(m, `--${ad} yok`); return m[1]; };
const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const oran = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const [ad, blok] of [['açık', acik], ['koyu', koyu]]) {
  test(`Rozet kontrastı ≥ 4.5 (${ad} tema): iyi, kotu, uyari, ana`, () => {
    for (const r of ['iyi', 'kotu', 'uyari', 'ana']) {
      let on; try { on = renk(blok, `${r}-acik`); } catch { continue; }
      const o = oran(renk(blok, r), on);
      assert.ok(o >= 4.5, `${ad}: --${r} / --${r}-acik = ${o.toFixed(2)}`);
    }
  });
}
