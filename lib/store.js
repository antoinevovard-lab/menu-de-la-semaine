// Une semaine = un fichier JSON privé dans Vercel Blob : weeks/AAAA-MM-JJ.json
import { get, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob';
import { emptyWeek } from './model.js';

const pathOf = (week) => `weeks/${week}.json`;

/** Lit une semaine. Renvoie { data, etag } (etag null si le fichier n'existe pas encore). */
export async function readWeek(week) {
  let res;
  try {
    // useCache:false : lecture directe, pour voir tout de suite ce que la famille vient d'enregistrer
    res = await get(pathOf(week), { access: 'private', useCache: false });
  } catch (e) {
    if (e instanceof BlobNotFoundError || e?.name === 'BlobNotFoundError') return { data: emptyWeek(), etag: null };
    throw e;
  }
  if (!res || res.statusCode !== 200) return { data: emptyWeek(), etag: null };
  try {
    return { data: { ...emptyWeek(), ...JSON.parse(await new Response(res.stream).text()) }, etag: res.blob.etag };
  } catch {
    return { data: emptyWeek(), etag: res.blob.etag };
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
 */
export async function updateWeek(week, mutate) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, etag } = await readWeek(week);
    const next = mutate(data);
    try {
      await writeWeek(week, next, etag);
      return next;
    } catch (e) {
      const conflict = e instanceof BlobPreconditionFailedError || e?.name === 'BlobPreconditionFailedError';
      if (!conflict) throw e;
      await new Promise((r) => setTimeout(r, 100 + Math.random() * 200));
    }
  }
  throw Object.assign(new Error('Trop de modifications simultanées, réessaie.'), { status: 409 });
}
