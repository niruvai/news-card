// Finds and downloads the main photo of a news article.
import fs from 'node:fs';
import path from 'node:path';
// ---------- auto photo from the source article ----------
const UA = 'Mozilla/5.0 (compatible; news-card/1.0; +https://github.com/)';

async function fetchWithTimeout(url, ms = 15000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': '*' }, signal: ctl.signal, redirect: 'follow' }); }
  finally { clearTimeout(t); }
}

function metaContent(html, keys) {
  for (const key of keys) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["']`, 'i');
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["']`, 'i');
    const m = html.match(re1) || html.match(re2);
    if (m) return m[1].replace(/&amp;/g, '&').trim();
  }
  return null;
}

// Finds the article's main photo (og:image, twitter:image, JSON-LD, then the first large <img>).
export async function findSourcePhoto(articleUrl) {
  const res = await fetchWithTimeout(articleUrl);
  if (!res.ok) throw new Error(`article fetch failed: HTTP ${res.status}`);
  const html = await res.text();
  let img = metaContent(html, ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']);
  if (!img) {
    const ld = html.match(/"image"\s*:\s*(?:\[\s*)?(?:\{[^}]*?"url"\s*:\s*)?"([^"]+\.(?:jpe?g|png|webp)[^"]*)"/i);
    if (ld) img = ld[1].replace(/\\\//g, '/');
  }
  if (!img) {
    const tag = [...html.matchAll(/<img[^>]+src=["']([^"']+)["'][^>]*>/gi)]
      .map(m => m[1]).find(u => !/logo|icon|sprite|avatar|pixel|\.svg/i.test(u));
    if (tag) img = tag;
  }
  if (!img) throw new Error('no photo found in the article');
  const site = metaContent(html, ['og:site_name', 'application-name']) || new URL(res.url).hostname.replace(/^www\./, '');
  return { url: new URL(img, res.url).href, site };
}

export async function downloadImage(url, dir) {
  const res = await fetchWithTimeout(url, 20000);
  if (!res.ok) throw new Error(`photo download failed: HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  if (!type.startsWith('image/')) throw new Error(`not an image (${type})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 20 * 1024 * 1024) throw new Error('photo larger than 20 MB');
  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('gif') ? 'gif' : 'jpg';
  const { createHash } = await import('node:crypto');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, createHash('sha1').update(url).digest('hex').slice(0, 16) + '.' + ext);
  fs.writeFileSync(file, buf);
  return file;
}

// image: "source" (or no image + source_url) -> download the article's photo and credit it.
export async function resolveSourcePhoto(card, baseDir) {
  const wantsSource = card.image === 'source' || (!card.image && card.source_url && card.source_photo !== false);
  if (!wantsSource) return card;
  if (!card.source_url) { console.error('WARNING: image "source" needs source_url; using a plain background.'); return { ...card, image: null }; }
  try {
    const { url, site } = await findSourcePhoto(card.source_url);
    const file = await downloadImage(url, path.join(baseDir, '.news-card-photos'));
    return { ...card, image: file, photo_credit: card.photo_credit || `Photo: ${site}` };
  } catch (e) {
    console.error(`WARNING: could not get the source photo (${e.message}); using a plain background.`);
    return { ...card, image: null };
  }
}

