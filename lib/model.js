// Modèle de données partagé par les fonctions.

export const RAYONS = [
  'Fruits & légumes', 'Boucherie & poisson', 'Crèmerie & œufs', 'Épicerie salée',
  'Épicerie sucrée', 'Surgelés', 'Boulangerie', 'Boissons', 'Hygiène & maison', 'Autre',
];

export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().replace(/(s|x)$/, '');

// Ingrédients « au besoin » (placard) reconnus même si Claude les classe ailleurs.
const BASIC = /^(sel|gros sel|fleur de sel|poivre|huile|piment (en poudre|d.espelette|de cayenne)|paprika|cumin|curry|curcuma|cannelle|muscade|noix de muscade|herbes de provence|laurier|origan|ras el hanout|quatre[ -]epice|epice|melange d.epice|gingembre en poudre|coriandre en poudre|thym seche|sel et poivre)s?(?![a-z])/;
export const isBasic = (n) => BASIC.test(norm(n));

const str = (s, n) => String(s ?? '').slice(0, n);
const persons = (v) => { const n = Math.round(Number(v)); return n >= 1 && n <= 30 ? n : null; };

export const WEEK_RE = /^\d{4}-\d{2}-\d{2}$/;
// repas_jour_créneau[_plat] : plusieurs plats par repas (l'ancien format sans plat reste valable)
const MEAL_RE = /^(\d{4}-\d{2}-\d{2})_([0-6])_(midi|soir)(?:_[a-z0-9]{1,16})?$/;

export function cleanIngredient(x, forceBasicCheck = false) {
  const q = Number(x?.q);
  const n = str(x?.n, 60).trim();
  const b = typeof x?.b === 'boolean' ? x.b : false;
  return {
    q: x?.q == null || x.q === '' || !Number.isFinite(q) || q <= 0 ? null : Math.round(q * 100) / 100,
    u: str(x?.u, 20).trim(),
    n,
    r: RAYONS.includes(x?.r) ? x.r : 'Autre',
    b: forceBasicCheck ? (b || isBasic(n)) : b,
  };
}

export function cleanMeal(id, week, m) {
  const match = MEAL_RE.exec(id);
  if (!match || match[1] !== week) throw Object.assign(new Error('Identifiant de repas invalide.'), { status: 400 });
  return {
    week,
    day: Number(match[2]),
    slot: match[3],
    order: Number.isFinite(Number(m?.order)) ? Number(m.order) : 0,
    mode: ['name', 'link', 'photo'].includes(m?.mode) ? m.mode : 'name',
    name: str(m?.name, 120),
    url: /^https?:\/\//i.test(m?.url || '') ? str(m.url, 500) : '',
    title: str(m?.title, 80).trim() || 'Plat',
    servings: persons(m?.servings),
    baseServings: persons(m?.baseServings) || 4,
    ingredients: (Array.isArray(m?.ingredients) ? m.ingredients : [])
      .slice(0, 80).map((x) => cleanIngredient(x)).filter((i) => i.n),
    updatedAt: Date.now(),
  };
}

export const emptyWeek = () => ({ rev: 0, persons: null, checks: {}, adds: {}, meals: {} });

/** Applique une liste d'opérations à une semaine (fusion côté serveur). */
export function applyOps(week, data, ops) {
  const d = { ...emptyWeek(), ...data };
  d.checks = { ...d.checks }; d.adds = { ...d.adds }; d.meals = { ...d.meals };
  for (const op of ops) {
    const k = str(op?.k, 200);
    switch (op?.t) {
      case 'meal':
        if (op.data) d.meals[op.id] = cleanMeal(op.id, week, op.data);
        else if (MEAL_RE.test(op.id || '')) delete d.meals[op.id];
        break;
      case 'persons': d.persons = persons(op.n); break;
      case 'check': if (k) { if (op.v) d.checks[k] = true; else delete d.checks[k]; } break;
      case 'add': if (k) { if (op.v) d.adds[k] = true; else delete d.adds[k]; } break;
      case 'uncheckAll': d.checks = {}; break;
      default: break;
    }
  }
  d.rev = (Number(data?.rev) || 0) + 1; // numéro de version : l'appli ignore toute lecture plus ancienne
  return d;
}
