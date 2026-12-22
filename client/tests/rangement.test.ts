import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rangement } from '../src/rangement.ts';

const main = (texte = 'a b c d e') => {
  const r = new Rangement();
  r.synchroniser(texte.split(' '), null);
  return r;
};
const suite = (r: Rangement) => r.ordre.join('');
const grouper = (r: Rangement, ids: string) => {
  r.grouper();
  for (const id of ids) r.selectionner(id);
  r.grouper();
};

test('la carte tenue se déplace et les autres se décalent', () => {
  const r = main();
  r.aller(1);
  r.selectionner();
  r.avancer(1);
  r.avancer(1);
  assert.equal(suite(r), 'acdbe');
  r.avancer(-1);
  assert.equal(suite(r), 'acbde');
  r.selectionner(); // relâchée : les flèches bougent de nouveau le curseur
  r.avancer(1);
  assert.equal(suite(r), 'acbde');
  assert.equal(r.curseur, 'd');
});

test('la carte ne sort pas de la main', () => {
  const r = main('a b');
  r.selectionner();
  r.avancer(-1);
  assert.equal(suite(r), 'ab');
  r.avancer(1);
  r.avancer(1);
  assert.equal(suite(r), 'ba');
});

test('la carte piochée arrive à droite, déjà sélectionnée', () => {
  const r = main();
  r.synchroniser(['e', 'd', 'c', 'b', 'a', 'z'], 'z');
  assert.equal(suite(r), 'abcdez');
  assert.equal(r.tenue, 'z');
  r.synchroniser(['a', 'b', 'c', 'd', 'e'], null); // jetée
  assert.equal(r.tenue, null);
  assert.equal(r.curseur, 'e');
});

test('à la distribution, rien n’est sélectionné', () => {
  const r = new Rangement();
  r.synchroniser(['a', 'b'], 'b');
  assert.equal(r.tenue, null);
});

test('grouper colle les cartes cochées dans l’ordre choisi', () => {
  const r = main();
  grouper(r, 'eb');
  assert.equal(suite(r), 'aebcd');
  assert.deepEqual(r.groupes, [['e', 'b']]);
  assert.equal(r.choix, null);
});

test('un groupe bouge d’un bloc, et on passe par-dessus', () => {
  const r = main();
  grouper(r, 'bc');
  r.selectionner('b');
  assert.deepEqual(r.selection(), ['b', 'c']);
  r.avancer(1);
  assert.equal(suite(r), 'adbce');
  r.selectionner('a');
  r.avancer(1);
  r.avancer(1);
  assert.equal(suite(r), 'dbcae');
});

test('regrouper des cartes déjà groupées ne coupe aucun groupe', () => {
  const r = main('a b c d e f');
  grouper(r, 'abc');
  grouper(r, 'ce');
  assert.deepEqual(r.groupes, [['a', 'b'], ['c', 'e']]);
  for (const g of r.groupes) assert.ok(suite(r).includes(g.join('')), suite(r));
  assert.equal(new Set(r.ordre).size, 6);
});

test('un groupe réduit à une carte disparaît ; moins de deux cartes ne groupe rien', () => {
  const r = main();
  grouper(r, 'ab');
  r.synchroniser(['a', 'c', 'd', 'e'], null);
  assert.deepEqual(r.groupes, []);
  grouper(r, 'c');
  assert.deepEqual(r.groupes, []);
});

test('trier garde les groupes, glisser déplace une carte ou un groupe', () => {
  const r = main('d b e a c');
  grouper(r, 'ec');
  r.trier((x, y) => x.localeCompare(y));
  assert.equal(suite(r), 'ecabd');
  r.glisser('e', 'b');
  assert.equal(suite(r), 'aecbd');
  r.glisser('a', null);
  assert.equal(suite(r), 'ecbda');
});
