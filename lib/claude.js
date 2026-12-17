// Appel à l'API Claude (la clé reste côté serveur, dans les variables d'environnement Vercel).
import { RAYONS } from './model.js';

const API_URL = 'https://api.anthropic.com/v1/messages';

export const FORMAT = (n) => `Réponds uniquement avec un objet JSON, sans texte autour, de la forme :
{"title": string, "ingredients": [{"q": number|null, "u": string, "n": string, "r": string, "b": boolean}], "source": "recette"|"généré", "note": string}
- title : nom court du plat en français.
- q : quantité pour ${n} personnes (null pour sel, poivre, épices ou « selon goût »).
- u : unité courte parmi g, kg, ml, cl, l, c. à s., c. à c., pincée, gousse, tranche, boîte, sachet, botte, ou "" pour un nombre de pièces.
- n : nom de l'ingrédient en minuscules, au singulier, sans quantité.
- r : rayon, exactement l'un de : ${RAYONS.join(' | ')}.
- b : true pour un ingrédient de base qu'une famille a déjà dans ses placards (sel, poivre, huile, piment en poudre, épices et herbes séchées, mélanges d'épices) ; false pour tout ce qu'il faut vraiment acheter pour ce plat.
- note : une phrase courte au besoin (ex. portions d'origine), sinon "".
N'inclus pas l'eau du robinet.`;

export async function askClaude({ prompt, imageBase64, fast = false }) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error('ANTHROPIC_API_KEY n’est pas configurée sur Vercel.'), { status: 500 });
  const model = fast
    ? (process.env.ANTHROPIC_MODEL_FAST || 'claude-haiku-5-5')
    : (process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5');
  const content = [];
  if (imageBase64) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: imageBase64 } });
  content.push({ type: 'text', text: prompt });

  const res = await fetch(API_URL, {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens: 2500, messages: [{ role: 'user', content }] }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('Anthropic API', res.status, detail.slice(0, 500));
    throw Object.assign(new Error(res.status === 429 ? 'Trop de demandes, réessaie dans un moment.' : 'Claude n’a pas répondu, réessaie.'),
      { status: res.status === 429 ? 429 : 502 });
  }
  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const a = text.indexOf('{'); const b = text.lastIndexOf('}');
  if (a < 0 || b < a) throw Object.assign(new Error('Réponse illisible, réessaie.'), { status: 502 });
  try { return JSON.parse(text.slice(a, b + 1)); }
  catch { throw Object.assign(new Error('Réponse illisible, réessaie.'), { status: 502 }); }
}
