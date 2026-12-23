import test from 'node:test';
import assert from 'node:assert/strict';
import { periode, stade } from '../garde.js';

const p = (nom, appellation, couleur, millesime, plus = {}) => {
  const r = periode({ nom, appellation, couleur, millesime, entree: '2024-05-01', ...plus });
  return [r.de, r.apogeeDe, r.apogeeA];
};

test('repères iDealwine', () => {
  assert.deepEqual(p('X', 'Gevrey-Chambertin', 'rouge', 2020), [2024, 2028, 2032]);
  assert.deepEqual(p('X', 'Chambertin', 'rouge', 2020), [2025, 2033, 2045]);
  assert.deepEqual(p('X', 'Gevrey-Chambertin premier cru', 'rouge', 2020), [2025, 2030, 2040]);
  assert.deepEqual(p('X', 'Châteauneuf-du-Pape', 'rouge', 2016), [2021, 2027, 2041]);
  assert.deepEqual(p('X', 'Crozes-Hermitage', 'rouge', 2020), [2024, 2028, 2032]);
  assert.deepEqual(p('X', 'Morgon', 'rouge', 2022), [2026, 2029, 2034]);
});
test('mention dans le nom, appellation absente, texte libre', () => {
  assert.deepEqual(p('Château Y Grand Cru Classé', 'Saint-Julien', 'rouge', 2016), [2021, 2032, 2046]);
  assert.deepEqual(p('Bandol Domaine Z', '', 'rouge', 2018), [2023, 2029, 2043]);
  assert.deepEqual(p('', '', 'rouge', 2020), [2022, 2024, 2028]);
});
test('appellation dans le nom, domaine à part', () => {
  assert.deepEqual(p('Volnay', 'Domaine Lafarge', 'rouge', 2017), [2021, 2025, 2029]);
  assert.deepEqual(p('Volnay premier cru', 'Domaine Lafarge', 'rouge', 2017), [2022, 2027, 2037]);
  assert.deepEqual(p('Volnay', '', 'rouge', 2017), [2021, 2025, 2029]);
});
test('petit millésime raccourci', () => {
  assert.deepEqual(p('X', 'Margaux', 'rouge', 2013), [2017, 2021, 2028]);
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
  assert.deepEqual([2013, 2014, 2018, 2022, 2025, 2026].map((a) => stade(r, a)), ['jeune', 'jeunesse', 'apogee', 'apogee', 'fin', 'declin']);
});
