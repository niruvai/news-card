#!/usr/bin/env node
// Saved page/channel profiles (brand + design), so the user is asked only once.
// Stored in ~/.news-card/profiles/<slug>/ (override with NEWS_CARD_HOME).
//
//   node scripts/profile.mjs list
//   node scripts/profile.mjs show   "<page name>"
//   node scripts/profile.mjs save   <profile.json>          create or update (copies logo / custom.css / template.html)
//   node scripts/profile.mjs set    "<page name>" <key.path> <value>   e.g. design.theme magazine
//   node scripts/profile.mjs dir    "<page name>"
//   node scripts/profile.mjs delete "<page name>"
import fs from 'node:fs';
import path from 'node:path';
import { PROFILES, THEMES, LAYOUT_DEFAULTS, listProfiles, findProfile, slugify } from './lib.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const out = (x) => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 2));
const die = (m) => { console.error(m); process.exit(2); };

function validate(p) {
  const errs = [];
  if (!p.name) errs.push('name is required');
  if (p.design?.theme && !THEMES[p.design.theme]) errs.push(`unknown theme "${p.design.theme}" (use: ${Object.keys(THEMES).join(', ')})`);
  const l = p.design?.layout || {};
  if (l.align && !['start', 'center'].includes(l.align)) errs.push('layout.align: start | center');
  if (l.logo && !['footer', 'top'].includes(l.logo)) errs.push('layout.logo: footer | top');
  if (l.corners && !['square', 'soft', 'round'].includes(l.corners)) errs.push('layout.corners: square | soft | round');
  if (l.footer !== undefined && !['on', 'off', true, false].includes(l.footer)) errs.push('layout.footer: on | off');
  for (const k of ['primary', 'accent']) {
    const c = p.brand?.[k];
    if (c && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) errs.push(`brand.${k} must be a hex color like #c8102e`);
  }
  if (errs.length) die('Profile not saved:\n- ' + errs.join('\n- '));
}

function copyAsset(src, fromDir, toDir, name) {
  if (!src || /^(https?:|data:)/i.test(src)) return src;
  const abs = path.resolve(fromDir, src);
  if (!fs.existsSync(abs)) die(`File not found: ${abs}`);
  const dest = name + path.extname(abs).toLowerCase();
  if (path.resolve(toDir, dest) !== abs) fs.copyFileSync(abs, path.join(toDir, dest));
  return dest;
}

function deepMerge(a, b) {
  const o = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    o[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' ? deepMerge(a[k], v) : v;
  }
  return o;
}

switch (cmd) {
  case 'list':
    out(listProfiles());
    break;

  case 'show': {
    const p = findProfile(rest[0]) || die(`No profile "${rest[0]}". Saved: ${listProfiles().map(x => x.name).join(', ') || 'none'}`);
    out({ dir: p.dir, ...p.data });
    break;
  }

  case 'dir': {
    const p = findProfile(rest[0]) || die(`No profile "${rest[0]}"`);
    out(p.dir);
    break;
  }

  case 'save': {
    const file = rest[0] ? path.resolve(rest[0]) : die('Usage: profile.mjs save <profile.json>');
    const input = JSON.parse(fs.readFileSync(file, 'utf8'));
    const existing = findProfile(input.slug || input.name);
    const slug = existing?.slug || slugify(input.slug || input.name || '');
    const dir = path.join(PROFILES, slug);
    fs.mkdirSync(dir, { recursive: true });
    const from = path.dirname(file);

    const data = deepMerge(existing?.data || {
      design: { theme: 'classic', font: { headline: 'default', body: 'default' }, layout: { ...LAYOUT_DEFAULTS }, default_style: 'standard', default_sizes: ['portrait', 'story'] },
    }, input);
    delete data.slug;
    if (input.brand?.logo) data.brand.logo = copyAsset(input.brand.logo, from, dir, 'logo');
    // no colors given: take them from the logo
    if (data.brand?.logo && !/^(https?:|data:)/i.test(data.brand.logo) && (!data.brand.primary || !data.brand.accent)) {
      try {
        const { logoColors } = await import('./colors.mjs');
        const c = await logoColors(path.join(dir, data.brand.logo));
        data.brand.primary ||= c.primary;
        data.brand.accent ||= c.accent;
        data.brand.colors_from_logo = true;
      } catch (e) { console.error(`WARNING: could not read colors from the logo (${e.message})`); }
    }
    if (input.custom_css) data.custom_css = copyAsset(input.custom_css, from, dir, 'custom');
    if (input.template) data.template = copyAsset(input.template, from, dir, 'template');
    data.updated = new Date().toISOString();
    validate(data);
    fs.writeFileSync(path.join(dir, 'profile.json'), JSON.stringify(data, null, 2));
    out({ saved: slug, dir, updated: !!existing, profile: data });
    break;
  }

  case 'set': {
    const [name, key, ...v] = rest;
    if (!name || !key || !v.length) die('Usage: profile.mjs set "<page name>" <key.path> <value>');
    const p = findProfile(name) || die(`No profile "${name}"`);
    let val = v.join(' ');
    try { val = JSON.parse(val); } catch { /* plain string */ }
    const keys = key.split('.');
    let o = p.data;
    for (const k of keys.slice(0, -1)) o = (o[k] ??= {});
    o[keys.at(-1)] = val;
    if (key === 'brand.logo') p.data.brand.logo = copyAsset(val, process.cwd(), p.dir, 'logo');
    if (key === 'custom_css') p.data.custom_css = copyAsset(val, process.cwd(), p.dir, 'custom');
    if (key === 'template') p.data.template = copyAsset(val, process.cwd(), p.dir, 'template');
    p.data.updated = new Date().toISOString();
    validate(p.data);
    fs.writeFileSync(path.join(p.dir, 'profile.json'), JSON.stringify(p.data, null, 2));
    out({ saved: p.slug, [key]: val });
    break;
  }

  case 'delete': {
    const p = findProfile(rest[0]) || die(`No profile "${rest[0]}"`);
    fs.rmSync(p.dir, { recursive: true, force: true });
    out({ deleted: p.slug });
    break;
  }

  default:
    die('Commands: list | show <name> | save <file.json> | set <name> <key.path> <value> | dir <name> | delete <name>');
}
