// Une semaine = un fichier JSON privé dans Vercel Blob : weeks/AAAA-MM-JJ.json
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { emptyWeek } from './model.js';

const pathOf = (week) => `weeks/${week}.json`;
const notFound = (e) => e instanceof BlobNotFoundError || e?.name === 'BlobNotFoundError';

// ETag au format attendu par put({ ifMatch }) : celui de l'API (head), pas l'en-tête HTTP renvoyé par get().
async function currentEtag(week) {
  try { return (await head(pathOf(week))).etag || null; }
  catch (e) { if (notFound(e)) return null; throw e; }
}

/** Lit une semaine. Renvoie { data }. */
export async function readWeek(week) {
  let res;
  try {
    // useCache:false : lecture directe, pour voir tout de suite ce que la famille vient d'enregistrer
    res = await get(pathOf(week), { access: 'private', useCache: false });
  } catch (e) {
    if (notFound(e)) return { data: emptyWeek() };
    throw e;
  }
  if (!res || res.statusCode !== 200) return { data: emptyWeek() };
  try {
    return { data: { ...emptyWeek(), ...JSON.parse(await new Response(res.stream).text()) } };
  } catch {
    return { data: emptyWeek() };
  }
}

async function writeWeek(week, data, etag) {
  await put(pathOf(week), JSON.stringify(data), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 60,
    ...(etag ? { ifMatch: etag } : {}),
  });
}

/**
 * Lit, modifie et réécrit une semaine. Si quelqu'un a écrit entre-temps (ETag différent),
 * on relit et on réapplique la modification : aucune saisie de la famille n'est écrasée.
 * L'ETag est lu AVANT le contenu : si une écriture passe entre les deux, l'écriture conditionnelle échoue et on recommence.
 */
export async function updateWeek(week, mutate) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = attempt === 4;
    const etag = last ? null : await currentEtag(week);
    const { data } = await readWeek(week);
    const next = mutate(data);
    try {
      await writeWeek(week, next, etag);
      if (last) console.warn('updateWeek : écriture sans contrôle après conflits répétés', week);
      return next;
    } catch (e) {
      const conflict = e instanceof BlobPreconditionFailedError || e?.name === 'BlobPreconditionFailedError';
      if (!conflict) throw e;
      await new Promise((r) => setTimeout(r, 80 + Math.random() * 200));
    }
  }
  throw Object.assign(new Error('Trop de modifications simultanées, réessaie.'), { status: 409 });
}
