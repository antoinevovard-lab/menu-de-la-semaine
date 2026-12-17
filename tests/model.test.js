import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOps, cleanIngredient, isBasic } from '../lib/model.js';
import { findRecipe, slugWords } from '../lib/fetch-page.js';

test('ingrédients de placard reconnus', () => {
  for (const n of ['sel', 'Poivre noir', "huile d'olive", 'piment en poudre', 'Épices à couscous', 'quatre-épices'])
    assert.equal(isBasic(n), true, n);
  for (const n of ['poivron rouge', "selle d'agneau", 'oignon', 'farine'])
    assert.equal(isBasic(n), false, n);
});

test('nettoyage d’un ingrédient', () => {
  assert.deepEqual(cleanIngredient({ q: '200', u: 'g', n: 'farine', r: 'Inconnu' }),
    { q: 200, u: 'g', n: 'farine', r: 'Autre', b: false });
  assert.equal(cleanIngredient({ q: -1, n: 'sel' }, true).q, null);
  assert.equal(cleanIngredient({ n: 'sel', b: false }, true).b, true);
});

test('opérations sur une semaine', () => {
  const w = '2026-12-14';
  let d = applyOps(w, {}, [
    { t: 'meal', id: `${w}_3_soir`, data: { title: 'Gratin', ingredients: [{ q: 1, u: 'kg', n: 'pommes de terre', r: 'Fruits & légumes' }] } },
    { t: 'persons', n: 5 },
    { t: 'check', k: 'pomme de terre|kg', v: true },
    { t: 'add', k: 'sel|', v: true },
  ]);
  assert.equal(d.persons, 5);
  assert.equal(d.meals[`${w}_3_soir`].title, 'Gratin');
  assert.equal(d.meals[`${w}_3_soir`].day, 3);
  assert.equal(d.checks['pomme de terre|kg'], true);
  d = applyOps(w, d, [{ t: 'uncheckAll' }, { t: 'meal', id: `${w}_3_soir`, data: null }]);
  assert.deepEqual(d.checks, {});
  assert.equal(d.meals[`${w}_3_soir`], undefined);
  assert.throws(() => applyOps(w, {}, [{ t: 'meal', id: '2026-12-21_0_midi', data: { title: 'x' } }]));
});

test('lecture des données structurées d’une recette', () => {
  const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"Gratin dauphinois","recipeYield":"6 personnes","recipeIngredient":["1,5 kg de pommes de terre","50 cl de cr&egrave;me","2 gousses d&#39;ail"]}]}</script></head></html>`;
  const r = findRecipe(html);
  assert.equal(r.name, 'Gratin dauphinois');
  assert.equal(r.yield, '6 personnes');
  assert.equal(r.ingredients.length, 3);
  assert.equal(r.ingredients[2], "2 gousses d'ail");
  assert.equal(findRecipe('<html></html>'), null);
});

test('mots d’un lien', () => {
  assert.equal(slugWords('https://www.marmiton.org/recettes/recette_gratin-dauphinois_19109.aspx'), 'gratin dauphinois');
});
