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
  assert.deepEqual(r.selection, ['z']);
  r.synchroniser(['a', 'b', 'c', 'd', 'e'], null); // jetée
  assert.deepEqual(r.selection, []);
  assert.equal(r.curseur, 'e');
});

test('à la distribution, rien n’est sélectionné', () => {
  const r = new Rangement();
  r.synchroniser(['a', 'b'], 'b');
  assert.deepEqual(r.selection, []);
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
  assert.deepEqual(r.visees(), ['b', 'c']);
  r.basculer('c'); // les deux cartes tenues : c'est le groupe qui bouge
  r.avancer(1);
  assert.equal(suite(r), 'adbce');
  r.selectionner('a');
  r.avancer(1);
  r.avancer(1);
  assert.equal(suite(r), 'dbcae');
});

test('une carte seule change de place dans son groupe, puis emmène le groupe au bord', () => {
  const r = main('a b c d e f');
  grouper(r, 'bcd');
  r.selectionner('b');
  r.avancer(1);
  assert.equal(suite(r), 'acbdef');
  assert.deepEqual(r.groupes, [['c', 'b', 'd']]);
  r.avancer(1);
  assert.equal(suite(r), 'acdbef');
  r.avancer(1); // au bord : le groupe entier avance
  assert.equal(suite(r), 'aecdbf');
  assert.equal(r.groupes.length, 1);
});

test('à la souris, on réordonne dans un groupe sans le défaire', () => {
  const r = main();
  grouper(r, 'abc');
  r.glisser('a', 'c', true);
  assert.deepEqual(r.groupes, [['b', 'c', 'a']]);
  assert.equal(suite(r), 'bcade');
  r.glisser('a', 'b');
  assert.equal(suite(r), 'abcde');
});

test('défaire remonte déplacements, groupes et tris, un par un', () => {
  const r = main('c a b d');
  r.selectionner('c');
  r.avancer(1);
  grouper(r, 'ad');
  r.trier((x, y) => x.localeCompare(y));
  assert.equal(suite(r), 'adbc');
  r.degrouper();
  assert.ok(r.defaire());
  assert.deepEqual(r.groupes, [['a', 'd']]);
  r.defaire();
  assert.equal(suite(r), 'adcb');
  r.defaire();
  assert.deepEqual([suite(r), r.groupes], ['acbd', []]);
  r.defaire();
  assert.equal(suite(r), 'cabd');
  assert.equal(r.defaire(), false);
});

test('défaire ne ramène pas une carte jetée et garde la carte piochée', () => {
  const r = main('a b c d');
  r.selectionner('d');
  r.avancer(-1); // a b d c
  r.synchroniser(['a', 'b', 'c', 'd', 'z'], 'z');
  r.synchroniser(['b', 'c', 'd', 'z'], null); // a est jetée
  assert.ok(r.defaire());
  assert.equal(suite(r), 'bcdz');
  assert.equal(r.defaire(), false);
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

test('Ctrl + clic : plusieurs cartes se rejoignent puis bougent ensemble', () => {
  const r = main('a b c d e f');
  r.basculer('b');
  r.basculer('d');
  r.basculer('f');
  r.basculer('f'); // retirée
  r.avancer(1);
  assert.equal(suite(r), 'acbdef');
  r.avancer(1);
  assert.equal(suite(r), 'acebdf');
  r.avancer(1);
  r.avancer(1);
  assert.equal(suite(r), 'acefbd');
  r.avancer(-1);
  assert.equal(suite(r), 'acebdf');
});

test('une sélection de plusieurs cartes se groupe en un seul appui', () => {
  const r = main();
  r.basculer('a');
  r.basculer('d');
  r.grouper();
  assert.deepEqual(r.groupes, [['a', 'd']]);
  assert.equal(suite(r), 'adbce');
  assert.equal(r.choix, null);
  assert.deepEqual(r.selection, []);
});

test('double Espace garde la carte et laisse le curseur en chercher d’autres', () => {
  const r = main();
  const double = () => { r.selectionner(); r.poursuivre(); };
  double(); // a
  r.avancer(1);
  r.avancer(1);
  double(); // c
  r.aller(4);
  assert.deepEqual(r.selection, ['a', 'c']);
  assert.equal(suite(r), 'abcde');
  r.selectionner(); // e, en dernier : les flèches déplacent maintenant les trois
  assert.deepEqual(r.selection, ['a', 'c', 'e']);
  r.avancer(-1);
  assert.equal(suite(r), 'acebd');
});

test('glisser une carte sélectionnée emmène toute la sélection', () => {
  const r = main();
  r.basculer('a');
  r.basculer('c');
  r.glisser('c', 'e', true);
  assert.equal(suite(r), 'bdeac');
  r.glisser('b', 'd', true);
  assert.equal(suite(r), 'dbeac');
});

test('piocher ne casse pas une sélection en cours', () => {
  const r = main();
  r.basculer('a');
  r.basculer('b');
  r.synchroniser(['a', 'b', 'c', 'd', 'e', 'z'], 'z');
  assert.deepEqual(r.selection, ['a', 'b']);
});

test('sélectionner un groupe entier : il bouge d’un bloc, et se relâche', () => {
  const r = main('a b c d e');
  grouper(r, 'bc');
  r.aller(2);
  r.selectionnerGroupe();
  assert.deepEqual(r.selection, ['b', 'c']);
  r.avancer(1);
  assert.equal(suite(r), 'adbce');
  r.selectionnerGroupe();
  assert.deepEqual(r.selection, []);
  r.selectionner('b'); // une carte du groupe tenue, puis tout le groupe
  r.selectionnerGroupe();
  assert.deepEqual(r.selection, ['b', 'c']);
  r.basculer('e');
  r.selectionnerGroupe('b', true); // Ctrl : ne retire que le groupe
  assert.deepEqual(r.selection, ['e']);
});

test('double Maj+Espace : plusieurs groupes sélectionnés au clavier', () => {
  const r = main('a b c d e f');
  grouper(r, 'ab');
  grouper(r, 'de');
  r.aller(0);
  r.selectionnerGroupe();
  r.poursuivre(true);
  r.aller(3);
  r.selectionnerGroupe();
  assert.deepEqual(r.selection, ['a', 'b', 'd', 'e']);
});
