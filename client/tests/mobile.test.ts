import assert from 'node:assert/strict';
import { test } from 'node:test';
import { depotDepuisX, determinerGeste } from '../src/mobile.ts';
import { Rangement } from '../src/rangement.ts';

test('un toucher reste un clic, un balayage défile et un appui maintenu peut glisser', () => {
  assert.equal(determinerGeste(2, 3, false), 'attente');
  assert.equal(determinerGeste(0, 0, true), 'attente');
  assert.equal(determinerGeste(24, 2, false), 'defilement');
  assert.equal(determinerGeste(24, 2, true), 'glisse');
});

test('le dépôt tactile à gauche, à droite ou au bout de la main est déterministe', () => {
  const cartes = [{ id: 'a', gauche: 0, droite: 40 }, { id: 'b', gauche: 44, droite: 84 }];
  assert.deepEqual(depotDepuisX(4, cartes), { id: 'a', apres: false });
  assert.deepEqual(depotDepuisX(38, cartes), { id: 'a', apres: true });
  assert.deepEqual(depotDepuisX(51, cartes), { id: 'b', apres: false });
  assert.deepEqual(depotDepuisX(100, cartes), { id: null, apres: false });
  assert.deepEqual(depotDepuisX(100, cartes, false), { id: 'b', apres: true });
});

test('la sélection tactile et le rangement préservent les cartes, y compris les groupes', () => {
  const r = new Rangement();
  r.synchroniser(['a', 'b', 'c', 'd'], null);
  r.basculer('a'); r.basculer('c');
  assert.deepEqual(r.selection, ['a', 'c']);
  r.grouper();
  assert.deepEqual(r.groupes, [['a', 'c']]);
  r.selectionnerGroupe('a', true);
  const depot = depotDepuisX(100, [{ id: 'b', gauche: 40, droite: 80 }]);
  r.glisser('a', depot.id, depot.apres);
  assert.deepEqual(r.ordre, ['b', 'd', 'a', 'c']);
  assert.deepEqual(r.groupes, [['a', 'c']]);
  assert.equal(r.defaire(), true);
  assert.deepEqual(r.ordre, ['a', 'c', 'b', 'd']);
});
