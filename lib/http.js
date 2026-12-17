import { createHash, timingSafeEqual } from 'node:crypto';

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });

const digest = (s) => createHash('sha256').update(String(s)).digest();

/**
 * Vérifie le mot de passe familial envoyé dans l'en-tête x-family-key.
 * Retourne null si c'est bon, sinon la Response d'erreur à renvoyer.
 */
export async function checkAuth(request) {
  const expected = process.env.FAMILY_PASSWORD;
  if (!expected) return json({ error: 'FAMILY_PASSWORD n’est pas configuré sur Vercel.' }, 500);
  let given = request.headers.get('x-family-key') || '';
  try { given = decodeURIComponent(given); } catch { given = ''; }
  if (given && timingSafeEqual(digest(given), digest(expected))) return null;
  // petit délai pour ralentir les essais en rafale
  await new Promise((r) => setTimeout(r, 700));
  return json({ error: 'unauthorized' }, 401);
}

export async function readJson(request, maxBytes = 5_000_000) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > maxBytes) throw Object.assign(new Error('Requête trop volumineuse.'), { status: 413 });
  try { return await request.json(); }
  catch { throw Object.assign(new Error('Requête invalide.'), { status: 400 }); }
}
