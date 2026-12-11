#!/usr/bin/env node
// news-card renderer: card JSON -> PNG.
// Usage:
//   node scripts/render.mjs <card.json> [--profile "Page name"] [--brand brand.json] [--out out.png]
// card.json may hold one card object or an array of cards (batch).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, THEMES, LAYOUT_DEFAULTS, findProfile, buildFonts } from './lib.mjs';
import { resolveSourcePhoto } from './photo.mjs';

export const SIZES = {
  square:    [1080, 1080],  // Facebook / Instagram feed
  portrait:  [1080, 1350],  // Instagram 4:5, best reach in feed
  story:     [1080, 1920],  // Stories, Reels cover, Shorts, TikTok
  landscape: [1200, 675],   // X / LinkedIn / YouTube community (16:9)
};
const STYLES = ['standard', 'breaking', 'quote'];
// Black or white text, whichever reads better on the given hex color.
function onColor(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '#ffffff';
  let h = m[1]; if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16)));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (1.05) / (L + 0.05) >= (L + 0.05) / 0.05 ? '#ffffff' : '#111111';
}

const RTL_LANGS = ['ar', 'fa', 'ur', 'he', 'ps', 'sd', 'ug', 'yi', 'ckb'];

function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[++i];
    else a._.push(argv[i]);
  }
  return a;
}

const esc = (s = '') => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// *word* in the headline becomes an accent-colored highlight.
const rich = (s = '') => esc(s).replace(/\*([^*]+)\*/g, '<mark>$1</mark>');
const isUrl = (p) => /^(https?:|data:|file:)/i.test(p);

function assetUrl(p, baseDir) {
  if (!p) return null;
  if (isUrl(p)) return p;
  const abs = path.resolve(baseDir, p);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);
  return pathToFileURL(abs).href;
}

function startSize(card, w, h) {
  const len = [...(card.headline || card.quote || '')].length;
  const base = Math.min(w / 1080, 1);
  let s = len < 40 ? 84 : len < 70 ? 72 : len < 110 ? 62 : len < 160 ? 54 : 46;
  if (h / w > 1.5) s += 8;
  if (w / h > 1.5) s -= 2;
  return Math.round(s * base);
}

function buildCard(card, baseDir, layout) {
  const style = STYLES.includes(card.style) ? card.style : 'standard';
  const img = assetUrl(card.image, baseDir);
  const b = card.brand || {};
  const logo = b.logo ? assetUrl(b.logo, b._dir || baseDir) : null;
  const pic = img
    ? `<div class="photo" style="background-image:url('${img}')"></div>`
    : `<div class="backdrop"></div>`;
  const kicker = card.kicker
    ? `<div class="kicker">${style === 'breaking' ? '<span class="dot"></span>' : ''}<span>${esc(card.kicker)}</span></div>` : '';
  const sub = card.subhead ? `<div class="subhead"><span class="hl">${esc(card.subhead)}</span></div>` : '';
  const headline = (t) => `<div class="headline"><span class="hl">${rich(t)}</span></div>`;
  const brandBox = `<div class="brand">${logo ? `<img src="${logo}">` : ''}${b.name ? `<span>${esc(b.name)}</span>` : ''}</div>`;
  const metaLines = [
    b.handle ? `<div class="handle"><bdi dir="ltr">${esc(b.handle)}</bdi></div>` : '',
    [card.source, card.date].filter(Boolean).map(esc).join(' · '),
  ].filter(Boolean).join('');
  const credit = card.photo_credit && img ? `<div class="credit">${esc(card.photo_credit)}</div>` : '';
  const hasBrand = !!(logo || b.name);
  const toplogo = layout.logo === 'top' && hasBrand ? `<div class="toplogo">${brandBox}</div>` : '';
  const footer = `${credit}${toplogo}<div class="footer">${layout.logo === 'top' && hasBrand ? '<div></div>' : brandBox}<div class="meta">${metaLines}</div></div>`;

  if (style === 'breaking') {
    return `<div class="card breaking"><div class="photo-wrap">${pic}</div>
      <div class="panel">${kicker}<div class="body">${headline(card.headline)}${sub}</div></div>
      ${footer}</div>`;
  }
  if (style === 'quote') {
    const who = (card.speaker || card.speaker_role || card.speaker_image) ? `<div class="who">
        ${card.speaker_image ? `<img src="${assetUrl(card.speaker_image, baseDir)}">` : ''}
        <div><div class="name">${esc(card.speaker || '')}</div><div class="role">${esc(card.speaker_role || '')}</div></div></div>` : '';
    return `<div class="card quote">${pic}<div class="shade"></div>
      <div class="body"><div class="mark">“</div>${headline(card.quote || card.headline)}${who}</div>
      ${footer}</div>`;
  }
  return `<div class="card standard">${pic}<div class="shade"></div>
    <div class="body">${kicker}${headline(card.headline)}${sub}</div>${footer}</div>`;
}

async function launch() {
  const { chromium } = await import('playwright');
  const tries = [
    () => chromium.launch(),
    () => chromium.launch({ channel: 'chrome' }),
    () => process.env.CHROME_PATH && chromium.launch({ executablePath: process.env.CHROME_PATH }),
  ];
  let last;
  for (const t of tries) {
    try { const b = await t(); if (b) return b; } catch (e) { last = e; }
  }
  throw new Error('No browser found. Run: npx playwright install chromium  (or set CHROME_PATH)\n' + (last?.message || ''));
}

// Language from the text itself when nobody said (Bangla, Devanagari, Arabic script…).
function detectLang(text = '') {
  const t = String(text);
  if (/[\u0980-\u09FF]/.test(t)) return 'bn';
  if (/[\u0900-\u097F]/.test(t)) return 'hi';
  if (/[\u0600-\u06FF]/.test(t)) return /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/.test(t) ? 'ur' : 'ar';
  if (/[\u0590-\u05FF]/.test(t)) return 'he';
  if (/[\u0E00-\u0E7F]/.test(t)) return 'th';
  if (/[\u3040-\u30FF]/.test(t)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(t)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(t)) return 'zh';
  if (/[\u0400-\u04FF]/.test(t)) return 'ru';
  if (/[\u0B80-\u0BFF]/.test(t)) return 'ta';
  return null;
}

// Merge profile -> brand file -> card. Later wins.
function mergeCard(raw, profile, brandFile) {
  const p = profile?.data || {};
  const pBrand = { ...(p.brand || {}), _dir: profile?.dir };
  const fBrand = brandFile ? { ...brandFile.data, _dir: brandFile.dir } : {};
  const brand = { ...pBrand, ...fBrand, ...(raw.brand || {}) };
  if (raw.brand?.logo) brand._dir = null; // card-level logo is relative to the card file
  const design = { ...(p.design || {}), ...(raw.design || {}) };
  design.layout = { ...LAYOUT_DEFAULTS, ...(p.design?.layout || {}), ...(raw.design?.layout || {}) };
  if (raw.theme) design.theme = raw.theme;
  if (raw.font) design.font = raw.font;
  return {
    ...raw,
    style: raw.style || design.default_style || 'standard',
    lang: raw.lang || detectLang(raw.headline || raw.quote) || p.language || 'en',
    brand, design,
  };
}

export async function renderCards(cards, { baseDir, profile, brandFile, out, namePrefix = 'card', browser: shared } = {}) {
  const browser = shared || await launch();
  const results = [];
  try {
    for (let i = 0; i < cards.length; i++) {
      let card = mergeCard(cards[i], profile, brandFile);
      card = await resolveSourcePhoto(card, baseDir);
      const { design } = card;
      const theme = THEMES[design.theme] ? design.theme : 'classic';
      const layout = design.layout;
      const [w, h] = SIZES[card.size] || SIZES.square;
      const lang = card.lang;
      const dir = card.dir || (RTL_LANGS.includes(lang.split('-')[0]) ? 'rtl' : 'ltr');
      const fonts = buildFonts({ ...design, theme });

      // template: profile's own template.html, else the built-in one
      const tplPath = profile && profile.data.template
        ? path.join(profile.dir, profile.data.template) : path.join(ROOT, 'templates', 'card.html');
      let customCss = '';
      if (profile?.data.custom_css) {
        const f = path.join(profile.dir, profile.data.custom_css);
        if (fs.existsSync(f)) customCss = fs.readFileSync(f, 'utf8');
      }
      if (card.custom_css) customCss += '\n' + card.custom_css;

      const vars = [
        `--w:${w}px`, `--h:${h}px`,
        card.brand.primary && `--primary:${card.brand.primary}`,
        `--on-primary:${onColor(card.brand.primary || '#c8102e')}`,
        card.brand.accent && `--accent:${card.brand.accent}`,
        `--font-head:${fonts.head.replace(/"/g, "'")}`,
        `--font-body:${fonts.body.replace(/"/g, "'")}`,
      ].filter(Boolean).join(';');
      const attrs = [
        `lang="${esc(lang)}"`, `dir="${dir}"`, `data-size="${card.size || 'square'}"`, `data-theme="${theme}"`,
        `data-align="${layout.align}"`, `data-logo="${layout.logo}"`, `data-corners="${layout.corners}"`,
        `data-footer="${layout.footer === false || layout.footer === 'off' ? 'off' : 'on'}"`,
        `style="${vars}"`,
      ].join(' ');
      const html = fs.readFileSync(tplPath, 'utf8')
        .replace('<!--FONTS-->', fonts.links)
        .replace('</head>', customCss ? `<style id="custom">\n${customCss}\n</style>\n</head>` : '</head>')
        .replace('<html>', `<html ${attrs}>`)
        .replace('<!--CARD-->', buildCard(card, baseDir, layout))
        .replace('<div class="headline">', `<div class="headline" style="font-size:${startSize(card, w, h)}px">`);

      const tmp = path.join(ROOT, `.render-${process.pid}-${i}.html`);
      fs.writeFileSync(tmp, html);
      const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      try {
        await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => window.fitText && window.fitText());
        const fitted = await page.evaluate(() => window.__fitted || {});
        const outFile = cards.length === 1 && out
          ? path.resolve(out)
          : path.resolve(baseDir, card.out || `${namePrefix}-${i + 1}-${card.size || 'square'}.png`);
        fs.mkdirSync(path.dirname(outFile), { recursive: true });
        await page.screenshot({ path: outFile, type: 'png' });
        results.push({ out: outFile, size: `${w}x${h}`, style: card.style, theme, headlinePx: fitted.size, overflow: !!fitted.overflow });
      } finally {
        await page.close();
        fs.rmSync(tmp, { force: true });
      }
    }
  } finally {
    if (!shared) await browser.close();
  }
  return results;
}

export { launch };

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args._[0]) {
    console.error('Usage: node scripts/render.mjs <card.json> [--profile "Page name"] [--brand brand.json] [--out out.png]');
    process.exit(2);
  }
  const cardPath = path.resolve(args._[0]);
  const baseDir = path.dirname(cardPath);
  let cards = JSON.parse(fs.readFileSync(cardPath, 'utf8'));
  cards = Array.isArray(cards) ? cards : [cards];

  const profName = args.profile || cards.find(c => c.profile)?.profile;
  let profile = null;
  if (profName) {
    profile = findProfile(profName);
    if (!profile) { console.error(`Profile not found: "${profName}". Run: node scripts/profile.mjs list`); process.exit(2); }
  }
  let brandFile = null;
  if (args.brand) {
    const f = path.resolve(args.brand);
    brandFile = { dir: path.dirname(f), data: JSON.parse(fs.readFileSync(f, 'utf8')) };
  }

  const results = await renderCards(cards, { baseDir, profile, brandFile, out: args.out, namePrefix: path.basename(cardPath, '.json') });
  console.log(JSON.stringify(results, null, 2));
  if (results.some(r => r.overflow)) {
    console.error('WARNING: some text did not fit. Shorten the headline or subhead and render again.');
    process.exitCode = 3;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(e => { console.error(e.message || e); process.exit(1); });
}
