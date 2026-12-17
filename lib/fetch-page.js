// Lecture d'une page de recette côté serveur, avec garde-fous :
// http(s) uniquement, pas d'adresses internes (anti-SSRF), redirections revérifiées,
// délai et taille limités.
import { lookup } from 'node:dns/promises';
import net from 'node:net';

const private4 = (ip) => {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || a >= 224 ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
};
const isPrivate = (ip) => {
  if (net.isIPv4(ip)) return private4(ip);
  const x = ip.toLowerCase();
  if (x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80')) return true;
  const mapped = x.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? private4(mapped[1]) : false;
};

async function assertPublic(url) {
  if (!/^https?:$/.test(url.protocol)) throw new Error('Protocole refusé');
  if (url.username || url.password) throw new Error('Identifiants refusés dans le lien');
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('Port refusé');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^localhost$|\.local$|\.internal$/i.test(host)) throw new Error('Hôte refusé');
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivate(a.address))) throw new Error('Adresse refusée');
}

export async function fetchPage(raw, maxBytes = 3_000_000) {
  let url = new URL(raw);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; MenuDeLaSemaine/1.0)',
        accept: 'text/html,application/xhtml+xml',
        'accept-language': 'fr-FR,fr;q=0.9',
      },
    });
    const loc = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && loc) { url = new URL(loc, url); continue; }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!/html|xml|text/i.test(res.headers.get('content-type') || '')) throw new Error('Ce lien n’est pas une page web');
    const reader = res.body.getReader();
    const chunks = []; let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxBytes) { await reader.cancel(); break; }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  }
  throw new Error('Trop de redirections');
}

const decode = (s) => String(s)
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Cherche les données structurées schema.org/Recipe (présentes sur la plupart des sites de recettes). */
export function findRecipe(html) {
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  const isRecipe = (o) => o && typeof o === 'object' &&
    (o['@type'] === 'Recipe' || (Array.isArray(o['@type']) && o['@type'].includes('Recipe')));
  const walk = (o, depth = 0) => {
    if (!o || typeof o !== 'object' || depth > 6) return null;
    if (Array.isArray(o)) { for (const x of o) { const r = walk(x, depth + 1); if (r) return r; } return null; }
    if (isRecipe(o)) return o;
    for (const key of ['@graph', 'mainEntity', 'mainEntityOfPage']) {
      const r = walk(o[key], depth + 1); if (r) return r;
    }
    return null;
  };
  for (const m of html.matchAll(re)) {
    let data;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const rec = walk(data);
    if (rec && Array.isArray(rec.recipeIngredient) && rec.recipeIngredient.length) {
      const y = Array.isArray(rec.recipeYield) ? rec.recipeYield[0] : rec.recipeYield;
      return {
        name: decode(rec.name || '').slice(0, 120),
        yield: y == null ? '' : decode(y).slice(0, 60),
        ingredients: rec.recipeIngredient.map(decode).filter(Boolean).slice(0, 60),
      };
    }
  }
  return null;
}

export function pageText(html) {
  return decode(html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(br|p|li|h\d|div|tr)[^>]*>/gi, '\n'));
}

export function slugWords(raw) {
  try {
    return new URL(raw).pathname.split(/[/_\-.+]+/)
      .filter((w) => w && !/^\d+$/.test(w) && !/^(recettes?|aspx|html?|php|fr|www|r|recipe|recipes)$/i.test(w))
      .join(' ');
  } catch { return ''; }
}
