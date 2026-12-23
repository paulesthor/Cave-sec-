import test from 'node:test';
import assert from 'node:assert/strict';
import { periode, stade } from '../garde.js';

const p = (nom, appellation, couleur, millesime, plus = {}) => {
  const r = periode({ nom, appellation, couleur, millesime, entree: '2024-05-01', ...plus });
  return [r.de, r.apogeeDe, r.apogeeA];
};

test('repères Hachette par appellation', () => {
  assert.deepEqual(p('Condrieu', '', 'blanc', 2023), [2024, 2026, 2028]);
  assert.deepEqual(p('X', 'Gevrey-Chambertin', 'rouge', 2020), [2023, 2029, 2035]);
  assert.deepEqual(p('X', 'Châteauneuf-du-Pape', 'rouge', 2016), [2021, 2029, 2036]);
  assert.deepEqual(p('X', 'Crozes-Hermitage', 'rouge', 2020), [2022, 2024, 2025]);
  assert.deepEqual(p('X', 'Chablis premier cru', 'blanc', 2020), [2025, 2028, 2030]);
});
test('repères iDealwine', () => {
  assert.deepEqual(p('X', 'Chambertin', 'rouge', 2020), [2025, 2033, 2045]);
  assert.deepEqual(p('X', 'Gevrey-Chambertin premier cru', 'rouge', 2020), [2025, 2030, 2040]);
  assert.deepEqual(p('X', 'Sauternes', 'liquoreux', 2015), [2021, 2031, 2055]);
  assert.deepEqual(p('X', 'Hermitage', 'blanc', 2015), [2019, 2025, 2035]);
  assert.deepEqual(p('X', 'Chassagne-Montrachet', 'blanc', 2020), [2023, 2027, 2032]);
});
test('source affichée', () => {
  const s = (nom, couleur) => periode({ nom, couleur, millesime: 2020 }).source;
  assert.equal(s('Condrieu', 'blanc'), 'Guide Hachette');
  assert.equal(s('Sauternes', 'liquoreux'), 'iDealwine');
  assert.equal(s('Cuvée du voisin', 'rouge'), null);
});
test('mention dans le nom, appellation absente, texte libre', () => {
  assert.deepEqual(p('Château Y Grand Cru Classé', 'Saint-Julien', 'rouge', 2016), [2021, 2032, 2046]);
  assert.deepEqual(p('Bandol Domaine Z', '', 'rouge', 2018), [2028, 2031, 2033]);
  assert.deepEqual(p('', '', 'rouge', 2020), [2022, 2024, 2028]);
});
test('appellation dans le nom, domaine à part', () => {
  assert.deepEqual(p('Volnay', 'Domaine Lafarge', 'rouge', 2017), [2020, 2023, 2025]);
  assert.deepEqual(p('Volnay premier cru', 'Domaine Lafarge', 'rouge', 2017), [2022, 2027, 2037]);
});
test('petite année raccourcie, selon la région et la couleur', () => {
  assert.deepEqual(p('X', 'Margaux', 'rouge', 2013), [2021, 2024, 2028]);
  assert.equal(periode({ nom: 'Volnay', couleur: 'rouge', millesime: 2021 }).petiteAnnee, false);
  assert.equal(periode({ nom: 'Volnay', couleur: 'rouge', millesime: 2007 }).petiteAnnee, true);
});
test('toutes les règles sont dans l’ordre', () => {
  const noms = ['Pauillac', 'Fronsac', 'Morgon', 'Chinon', 'Madiran', 'Fitou', 'Savennières', 'Tavel', 'Champagne', 'Maury', 'Quincy', 'Rully', 'Brouilly'];
  for (const c of ['rouge', 'blanc', 'rose', 'effervescent', 'liquoreux']) for (const n of noms) for (const a of [1992, 2007, 2015]) {
    const [x, y, z] = p(n, '', c, a);
    assert.ok(x <= y && y <= z, `${n} ${c} ${a}`);
  }
});
test('sans millésime : compté depuis l’entrée en cave', () => {
  assert.deepEqual(p('X', 'Champagne', 'effervescent', null), [2024, 2024, 2027]);
});
test('dates manuelles prioritaires et toujours dans l’ordre', () => {
  assert.deepEqual(p('X', 'Margaux', 'rouge', 2016, { boire_de: 2025, boire_jusqua: 2030 }), [2025, 2025, 2030]);
  for (const m of [{ boire_de: 2090 }, { boire_jusqua: 2017 }]) {
    const r = periode({ nom: 'X', appellation: 'Margaux', couleur: 'rouge', millesime: 2016, ...m });
    assert.ok(r.de <= r.apogeeDe && r.apogeeDe <= r.apogeeA && r.apogeeA <= r.fin, JSON.stringify(r));
  }
});
test('stades', () => {
  const r = periode({ nom: 'X', appellation: 'Volnay', couleur: 'rouge', millesime: 2010 });
  assert.deepEqual([2012, 2013, 2016, 2018, 2020, 2021].map((a) => stade(r, a)), ['jeune', 'jeunesse', 'apogee', 'apogee', 'fin', 'declin']);
});
