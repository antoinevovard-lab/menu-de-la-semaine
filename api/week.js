// GET  /api/week?w=AAAA-MM-JJ  → la semaine (repas, personnes, cases cochées)
// POST /api/week?w=AAAA-MM-JJ  { ops: [...] } → applique les opérations et renvoie la semaine à jour
import { checkAuth, json, readJson } from '../lib/http.js';
import { WEEK_RE, applyOps } from '../lib/model.js';
import { readWeek, updateWeek } from '../lib/store.js';

const weekParam = (request) => new URL(request.url).searchParams.get('w') || '';

export async function GET(request) {
  const denied = await checkAuth(request);
  if (denied) return denied;
  const week = weekParam(request);
  if (!WEEK_RE.test(week)) return json({ error: 'Semaine invalide.' }, 400);
  try {
    return json((await readWeek(week)).data);
  } catch (e) {
    console.error('readWeek', e);
    return json({ error: 'Lecture impossible pour le moment.' }, 502);
  }
}

export async function POST(request) {
  const denied = await checkAuth(request);
  if (denied) return denied;
  const week = weekParam(request);
  if (!WEEK_RE.test(week)) return json({ error: 'Semaine invalide.' }, 400);
  try {
    const body = await readJson(request, 500_000);
    const ops = Array.isArray(body?.ops) ? body.ops.slice(0, 100) : [];
    if (!ops.length) return json({ error: 'Aucune opération.' }, 400);
    applyOps(week, {}, ops); // valide les opérations avant toute lecture/écriture
    return json(await updateWeek(week, (data) => applyOps(week, data, ops)));
  } catch (e) {
    console.error('week POST', e);
    return json({ error: e.status ? e.message : 'Enregistrement impossible pour le moment.' }, e.status || 502);
  }
}
