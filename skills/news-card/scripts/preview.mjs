#!/usr/bin/env node
// Preview galleries to help the user choose a design.
//
//   node scripts/preview.mjs themes [--lang bn] [--profile "<page>"] [--style standard] [--out themes.png]
//   node scripts/preview.mjs fonts  [--lang bn] [--profile "<page>"] [--theme classic] [--out fonts.png]
//   node scripts/preview.mjs layouts [--lang bn] [--profile "<page>"] [--out layouts.png]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, THEMES, FONT_SUGGESTIONS, LAYOUT_DEFAULTS, findProfile } from './lib.mjs';
import { renderCards, launch } from './render.mjs';

const SAMPLE = {
  en: { kicker: 'BREAKING', headline: 'Heavy rain floods *three districts*; schools closed for two days', subhead: 'Officials say water levels are still rising', source: 'Source: Sample Agency' },
  bn: { kicker: 'ব্রেকিং', headline: 'ভারী বৃষ্টিতে *তিন জেলা* প্লাবিত, দুই দিন স্কুল বন্ধ', subhead: 'নদীর পানি এখনও বাড়ছে বলে জানিয়েছে কর্তৃপক্ষ', source: 'সূত্র: নমুনা সংস্থা' },
  hi: { kicker: 'ब्रेकिंग', headline: 'भारी बारिश से *तीन जिलों* में बाढ़, दो दिन स्कूल बंद', subhead: 'अधिकारियों के अनुसार जलस्तर अब भी बढ़ रहा है', source: 'स्रोत: नमूना एजेंसी' },
  ar: { kicker: 'عاجل', headline: 'أمطار غزيرة تغمر *ثلاث مناطق* وإغلاق المدارس يومين', subhead: 'المسؤولون: منسوب المياه لا يزال يرتفع', source: 'المصدر: وكالة نموذجية' },
  ur: { kicker: 'بریکنگ', headline: 'شدید بارش سے *تین اضلاع* زیرِ آب، دو دن اسکول بند', source: 'ماخذ: نمونہ ایجنسی' },
  es: { kicker: 'ÚLTIMA HORA', headline: 'Lluvias torrenciales inundan *tres distritos*; cierran escuelas', subhead: 'Las autoridades dicen que el agua sigue subiendo', source: 'Fuente: Agencia de muestra' },
};

const args = { _: [] };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) argv[i].startsWith('--') ? (args[argv[i].slice(2)] = argv[++i]) : args._.push(argv[i]);
const what = args._[0] || 'themes';

const profile = args.profile ? findProfile(args.profile) : null;
if (args.profile && !profile) { console.error(`No profile "${args.profile}"`); process.exit(2); }
const lang = args.lang || profile?.data.language || 'en';
const text = SAMPLE[lang.split('-')[0]] || SAMPLE.en;
const sample = path.join(ROOT, 'assets', 'sample.jpg');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'news-card-preview-'));

const sampleBrand = profile ? undefined : { name: 'Your Page', handle: '@yourpage', logo: path.join(ROOT, 'assets', 'sample-logo.png') };
const base = { ...text, brand: sampleBrand, lang, size: 'square', style: args.style || 'standard', image: sample, date: '' };
let items = [];
if (what === 'themes') {
  items = Object.entries(THEMES).map(([t, desc]) => ({ label: t, note: desc, card: { ...base, design: { theme: t } } }));
} else if (what === 'fonts') {
  const script = ['bn', 'hi', 'ar', 'ur'].includes(lang.split('-')[0]) ? lang.split('-')[0] : 'latin';
  const theme = args.theme || profile?.data.design?.theme || 'classic';
  items = FONT_SUGGESTIONS[script].map(f => ({ label: f, note: '', card: { ...base, design: { theme, font: { headline: f, body: f } } } }));
} else if (what === 'layouts') {
  const theme = args.theme || profile?.data.design?.theme || 'classic';
  const L = [
    ['default', {}],
    ['align: center', { align: 'center' }],
    ['logo: top', { logo: 'top' }],
    ['corners: round', { corners: 'round' }],
    ['corners: square', { corners: 'square' }],
    ['footer: off', { footer: 'off', logo: 'top' }],
  ];
  items = L.map(([label, layout]) => ({ label, note: '', card: { ...base, design: { theme, layout: { ...LAYOUT_DEFAULTS, ...layout } } } }));
} else {
  console.error('Usage: preview.mjs themes|fonts|layouts [--lang xx] [--profile name]');
  process.exit(2);
}

items.forEach((it, i) => { it.card.out = path.join(work, `${i}.png`); });
const browser = await launch();
try {
  await renderCards(items.map(i => i.card), { baseDir: work, profile, browser });
  const cols = 4;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#f2f2f2;font-family:system-ui,sans-serif;padding:24px}
    .g{display:grid;grid-template-columns:repeat(${cols},300px);gap:20px}
    figure{margin:0;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,.12)}
    img{width:300px;height:300px;display:block}
    figcaption{padding:10px 12px;font-size:14px;color:#222}
    b{display:block;font-size:16px;margin-bottom:2px}
    small{color:#666}
  </style></head><body><div class="g">${items.map(it =>
    `<figure><img src="${pathToFileURL(it.card.out).href}"><figcaption><b>${it.label}</b><small>${it.note}</small></figcaption></figure>`).join('')}
  </div></body></html>`;
  const tmp = path.join(work, 'gallery.html');
  fs.writeFileSync(tmp, html);
  const page = await browser.newPage({ viewport: { width: cols * 320 + 28, height: 400 } });
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'networkidle' });
  const outFile = path.resolve(args.out || `${what}-preview.png`);
  await page.screenshot({ path: outFile, fullPage: true });
  console.log(JSON.stringify({ gallery: outFile, options: items.map(i => i.label) }, null, 2));
} finally {
  await browser.close();
  fs.rmSync(work, { recursive: true, force: true });
}
