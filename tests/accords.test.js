import test from 'node:test';
import assert from 'node:assert/strict';
import { FICHES, accord, styles, suggerer } from '../accords.js';

const a = (nom, couleur, appellation = '') => accord({ nom, couleur, appellation });

test('chaque fiche est complète et retrouvée par son nom', () => {
  const couleurs = { R: 'rouge', B: 'blanc', O: 'rose', E: 'effervescent', L: 'liquoreux' };
  for (const [cle, f] of Object.entries(FICHES)) {
    assert.ok(f.id > 0 && f.nom, cle);
    for (const [c, v] of Object.entries(f)) {
      if (!couleurs[c]) continue;
      assert.equal(v.length, 4, cle);
      assert.match(v[2], /^(\d+( à \d+)?)?$/, cle);
      if (cle === 'bordeaux' || cle === 'rasteau') continue;
      const r = a(f.nom, couleurs[c]);
      assert.equal(r.nom, f.nom);
      if (v[0]) assert.equal(r.gout, v[0], cle);
    }
  }
});
test('le goût suit la couleur', () => {
  assert.match(a('Condrieu', 'blanc').gout, /Abricot/);
  assert.equal(a('Condrieu', 'blanc').temperature, '12 à 14');
  assert.notEqual(a('Santenay', 'rouge').gout, a('Santenay', 'blanc').gout);
  assert.equal(a('Rasteau', 'rouge').nom, 'Rasteau Sec');
  assert.equal(a('Bordeaux', 'blanc').nom, 'Bordeaux Blanc');
  assert.equal(a('Coteaux du Layon', 'blanc').gout, a('Coteaux du Layon', 'liquoreux').gout);
});
test('appellation la plus précise', () => {
  assert.equal(a('Gevrey-Chambertin 1er cru', 'rouge').nom, 'Gevrey-Chambertin');
  assert.equal(a('Chambertin', 'rouge').nom, 'Chambertin');
  assert.equal(a('Chablis', 'blanc', 'premier cru').nom, 'Chablis Premier Cru');
  assert.equal(a('Santenay', 'rouge', 'Grand cru').nom, 'Santenay');
  assert.equal(a('Bourgogne', 'rouge', 'Volnay').nom, 'Volnay');
  assert.equal(a('Languedoc La Clape', 'rouge').nom, 'La Clape');
  assert.equal(a('Domaine Dupont St-Joseph', 'rouge').nom, 'Saint-Joseph');
  assert.equal(a('Château Margaux', 'rouge').nom, 'Margaux');
  assert.equal(a("Pays d'Oc Merlot", 'rouge').nom, "IGP Pays d'Oc");
  assert.equal(a('IGP Saint-Sardos', 'rouge').nom, 'IGP Saint-Sardos');
  assert.equal(a('Clos du Var', 'rouge').nom, undefined);
});
test('conseil général sinon', () => {
  const r = a('Cuvée du grand-père', 'rouge');
  assert.equal(r.lien, undefined);
  assert.equal(r.precis, false);
  assert.ok(r.plats && r.temperature);
});
test('suggestions pendant la saisie', () => {
  assert.equal(suggerer('cond').noms[0], 'Condrieu');
  assert.ok(suggerer('chateauneuf').noms.includes('Châteauneuf-du-Pape'));
  assert.ok(suggerer('st jos').noms.includes('Saint-Joseph'));
  assert.ok(suggerer('co').noms.length > 50);
  assert.deepEqual(suggerer('Domaine Durand sant'), { debut: 'Domaine Durand ', noms: ['Santenay'] });
  assert.ok(suggerer('Chablis').noms.includes('Chablis Grand Cru'));
  assert.deepEqual(suggerer('Condrieu').noms, []);
  assert.deepEqual(suggerer('').noms, []);
  assert.equal(suggerer('inv', ['Invitare']).noms[0], 'Invitare');
});
test('couleurs possibles d’une appellation', () => {
  assert.deepEqual(styles('Condrieu 2023'), { nom: 'Condrieu', couleurs: ['blanc'] });
  assert.deepEqual(styles('Santenay').couleurs, ['rouge', 'blanc']);
  assert.deepEqual(styles('Santenay blanc').couleurs, ['blanc']);
  assert.deepEqual(styles('Bordeaux').couleurs, ['rouge', 'blanc', 'rose']);
  assert.deepEqual(styles('Champagne').couleurs, ['effervescent']);
  assert.ok(styles('IGP Var').couleurs.includes('rouge'));
  assert.deepEqual(styles('Cuvée du grand-père').couleurs, []);
});
