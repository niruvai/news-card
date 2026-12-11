// Shared helpers: profiles, fonts, themes.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HOME = process.env.NEWS_CARD_HOME || path.join(os.homedir(), '.news-card');
export const PROFILES = path.join(HOME, 'profiles');

export const THEMES = {
  classic:   'Dark panel, bold white headline, yellow highlight',
  minimal:   'Clean white, dark text, thin accent line',
  ticker:    'TV-news style: headline in white bars, colored ticker footer',
  magazine:  'White card with serif headline, editorial look',
  block:     'Headline on a solid brand-color block',
  cinematic: 'Letterboxed, vignette, centered, dramatic',
  glass:     'Frosted-glass panel over the photo',
  neon:      'Dark with glowing brand-color accents',
};

export const LAYOUT_DEFAULTS = { align: 'start', logo: 'footer', corners: 'soft', footer: 'on' };

// Suggested fonts per script (any @fontsource package id also works).
export const FONT_SUGGESTIONS = {
  bn: ['noto-sans-bengali', 'hind-siliguri', 'baloo-da-2', 'anek-bangla', 'tiro-bangla', 'noto-serif-bengali', 'galada'],
  hi: ['noto-sans-devanagari', 'mukta', 'hind', 'baloo-2', 'tiro-devanagari-hindi'],
  ar: ['noto-sans-arabic', 'cairo', 'tajawal', 'amiri', 'noto-naskh-arabic'],
  ur: ['noto-nastaliq-urdu', 'noto-sans-arabic'],
  latin: ['noto-sans', 'inter', 'montserrat', 'oswald', 'roboto-slab', 'playfair-display', 'noto-serif'],
};

const BASE_FONTS = ['noto-sans', 'noto-sans-bengali', 'noto-sans-arabic', 'noto-sans-devanagari'];
const SERIF_FONTS = ['noto-serif', 'noto-serif-bengali'];

export const slugify = (s) => String(s).normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'page';

// ---------- profiles ----------
export function listProfiles() {
  if (!fs.existsSync(PROFILES)) return [];
  return fs.readdirSync(PROFILES).map(slug => {
    const f = path.join(PROFILES, slug, 'profile.json');
    if (!fs.existsSync(f)) return null;
    const p = JSON.parse(fs.readFileSync(f, 'utf8'));
    return { slug, name: p.name, aliases: p.aliases || [], language: p.language, theme: p.design?.theme, platform: p.platform };
  }).filter(Boolean);
}

export function findProfile(query) {
  if (!query) return null;
  const q = String(query).normalize('NFKC').toLowerCase();
  const hit = listProfiles().find(p =>
    p.slug === slugify(q) || p.name?.normalize('NFKC').toLowerCase() === q ||
    p.aliases.some(a => a.normalize('NFKC').toLowerCase() === q));
  if (!hit) return null;
  const dir = path.join(PROFILES, hit.slug);
  return { dir, slug: hit.slug, data: JSON.parse(fs.readFileSync(path.join(dir, 'profile.json'), 'utf8')) };
}

// ---------- fonts ----------
function ensureFont(id) {
  const dir = path.join(ROOT, 'node_modules', '@fontsource', id);
  if (fs.existsSync(dir)) return dir;
  try {
    console.error(`Installing font @fontsource/${id} …`);
    execSync(`npm install --no-audit --no-fund @fontsource/${id}`, { cwd: ROOT, stdio: 'ignore' });
  } catch { /* fall through */ }
  if (fs.existsSync(dir)) return dir;
  console.error(`WARNING: font "${id}" not found on npm (@fontsource/${id}); using the default font.`);
  return null;
}

function fontFamily(dir) {
  const css = ['400.css', 'index.css'].map(f => path.join(dir, f)).find(fs.existsSync);
  const m = css && fs.readFileSync(css, 'utf8').match(/font-family:\s*'([^']+)'/);
  return m ? m[1] : null;
}

function fontLinks(dir) {
  return [400, 500, 600, 700, 800]
    .map(w => path.join(dir, `${w}.css`)).filter(fs.existsSync)
    .map(f => `<link rel="stylesheet" href="${pathToFileURL(f).href}">`);
}

// Returns { links, head, body } where head/body are CSS font-family stacks.
export function buildFonts(design = {}) {
  const links = [];
  for (const id of [...BASE_FONTS, ...SERIF_FONTS]) {
    const d = path.join(ROOT, 'node_modules', '@fontsource', id);
    if (fs.existsSync(d)) links.push(...fontLinks(d));
  }
  const sans = `"Noto Sans", "Noto Sans Bengali", "Noto Sans Arabic", "Noto Sans Devanagari", "Noto Sans CJK SC", "Noto Sans CJK JP", "Noto Sans CJK KR", "Noto Color Emoji", sans-serif`;
  const serif = `"Noto Serif", "Noto Serif Bengali", ${sans}`;
  const pick = (id) => {
    if (!id || id === 'default') return null;
    if (id === 'serif') return serif;
    const d = ensureFont(id);
    const fam = d && fontFamily(d);
    if (!fam) return null;
    links.push(...fontLinks(d));
    return `"${fam}", ${sans}`;
  };
  const f = typeof design.font === 'string' ? { headline: design.font, body: design.font } : (design.font || {});
  const head = pick(f.headline) || (design.theme === 'magazine' ? serif : sans);
  const body = pick(f.body) || sans;
  return { links: [...new Set(links)].join('\n'), head, body };
}
