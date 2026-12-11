#!/usr/bin/env node
// Picks brand colors from a logo: the strongest color becomes `primary`,
// a clearly different one (or a contrasting default) becomes `accent`.
//   node scripts/colors.mjs logo.png   ->  {"primary":"#c8102e","accent":"#ffd400"}
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function logoColors(file, browser) {
  const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml');
  const dataUrl = `data:image/${ext};base64,${fs.readFileSync(file).toString('base64')}`;
  let own = null;
  if (!browser) { const { launch } = await import('./render.mjs'); own = browser = await launch(); }
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const N = 96, c = document.createElement('canvas');
      c.width = c.height = N;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, N, N);
      const px = ctx.getImageData(0, 0, N, N).data;
      const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
      for (let i = 0; i < px.length; i += 4) {
        const [r, g, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]];
        if (a < 200) continue;
        const max = Math.max(r, g, b), min = Math.min(r, g, b), v = max / 255, s = max ? (max - min) / max : 0;
        if (s < 0.28 || v < 0.18) continue;           // skip grays, white, black
        let h = 0;
        if (max !== min) {
          if (max === r) h = ((g - b) / (max - min)) % 6;
          else if (max === g) h = (b - r) / (max - min) + 2;
          else h = (r - g) / (max - min) + 4;
          h = (h * 60 + 360) % 360;
        }
        const bin = bins[Math.floor(h / 15) % 24], w = s * v;
        bin.w += w; bin.r += r * w; bin.g += g * w; bin.b += b * w;
      }
      return bins.map((x, i) => ({ hue: i * 15 + 7.5, w: x.w, rgb: x.w ? [x.r / x.w, x.g / x.w, x.b / x.w] : null }));
    }, dataUrl);
    await page.close();

    const hex = (rgb) => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
    const ranked = result.filter(b => b.rgb && b.w > 0).sort((a, b) => b.w - a.w);
    if (!ranked.length) return { primary: '#c8102e', accent: '#ffd400', note: 'logo has no strong color; using defaults' };
    const primary = ranked[0];
    const dist = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
    const total = ranked.reduce((s, b) => s + b.w, 0);
    const second = ranked.find(b => dist(b.hue, primary.hue) >= 60 && b.w > total * 0.06);
    // no second color in the logo: yellow highlight, or white when the logo itself is yellow
    const accent = second ? hex(second.rgb) : (dist(primary.hue, 50) < 30 ? '#ffffff' : '#ffd400');
    return { primary: hex(primary.rgb), accent };
  } finally {
    if (own) await own.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const f = process.argv[2];
  if (!f || !fs.existsSync(f)) { console.error('Usage: node scripts/colors.mjs <logo.png|jpg|svg|webp>'); process.exit(2); }
  console.log(JSON.stringify(await logoColors(path.resolve(f))));
}
