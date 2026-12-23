import assert from 'node:assert/strict';
import { test } from 'node:test';
import { completer, echangerJoker, lireCombinaison, points } from '../src/index.ts';
import { cartes } from './outils.ts';

const lire = (t: string) => lireCombinaison(cartes(t));
const pts = (t: string) => points(lire(t)!);

test('le paquet contient 108 cartes toutes différentes', async () => {
  const { creerPaquet } = await import('../src/index.ts');
  assert.equal(new Set(creerPaquet().map((c) => c.id)).size, 108);
});

test('tiercé : 3 ou 4 cartes de même valeur et de couleurs différentes', () => {
  assert.equal(lire('Rp Rc Rk')?.type, 'tierce');
  assert.equal(lire('8p 8c 8k 8t')?.type, 'tierce');
  assert.equal(lire('Rp Rp Rc'), null);
  assert.equal(lire('Rp Rc'), null);
  assert.equal(lire('8p 8c 8k 8t JK'), null);
});

test('suivi : au moins 3 cartes consécutives de même couleur, dans n’importe quel ordre', () => {
  assert.equal(lire('6t 4t 5t')?.type, 'suivi');
  assert.equal(lire('4t 5t 6c'), null);
  assert.equal(lire('4t 5t 7t'), null);
  assert.equal(lire('4t 4t 5t'), null);
});

test("l'as se place avant le 2 ou après le roi, jamais entre les deux", () => {
  assert.equal(pts('Ap 2p 3p'), 6);
  assert.equal(pts('Dp Rp Ap'), 30);
  assert.equal(lire('Rp Ap 2p'), null);
  assert.equal(pts('Ap Ac Ak'), 30);
});

test('points : figures à 10, un joker vaut la carte remplacée', () => {
  assert.equal(pts('9c 10c Vc Dc'), 39);
  assert.equal(pts('Rp Rc JK'), 30);
  assert.equal(pts('4t JK 6t'), 15);
  assert.equal(pts('JK 2p 3p'), 6);
});

test('un seul joker par combinaison', () => {
  assert.equal(lire('4t JK 6t')?.type, 'suivi');
  assert.equal(lire('4t JK JK'), null);
  assert.equal(lire('4t 5t JK JK'), null);
});

test("un joker au bout d'un suivi suit l'ordre donné, sinon il se place en haut", () => {
  const debut = (t: string) => { const c = lire(t); return c?.type === 'suivi' && c.debut; };
  assert.equal(debut('JK 5t 6t'), 4);
  assert.equal(debut('5t 6t JK'), 5);
  assert.equal(debut('6t JK 5t'), 5);
  assert.equal(debut('Rt Dt JK'), 12);
  assert.equal(debut('JK Rt At'), 12);
});

test('compléter un suivi des deux côtés, sans déplacer le joker', () => {
  const suivi = lire('5t 6t JK')!; // le joker vaut 7
  assert.equal(completer(suivi, cartes('4t 8t'))?.cartes.length, 5);
  assert.equal(completer(suivi, cartes('7t')), null);
  assert.equal(completer(suivi, cartes('9t')), null);
  assert.equal(completer(lire('Ap 2p 3p')!, cartes('Rp')), null);
});

test('compléter un tiercé', () => {
  assert.equal(completer(lire('Rp Rc Rk')!, cartes('Rt'))?.cartes.length, 4);
  assert.equal(completer(lire('Rp Rc Rk')!, cartes('Rp')), null);
  assert.equal(completer(lire('Rp Rc Rk')!, cartes('Dt')), null);
});

test('récupérer un joker exige la carte exacte', () => {
  const suivi = lire('2k 3k JK')!;
  assert.equal(echangerJoker(suivi, cartes('4k')[0]!)?.joker.joker, true);
  assert.equal(echangerJoker(suivi, cartes('Ak')[0]!), null);
  assert.equal(echangerJoker(suivi, cartes('4c')[0]!), null);
  assert.ok(echangerJoker(lire('Dt Rt JK')!, cartes('At')[0]!));
});

test('un joker complète toute combinaison posée qui n’en a pas déjà un', () => {
  const joker = cartes('JK');
  for (const t of ['Rp Rc Rk', 'Rp Rc Rk Rt', '4t 5t 6t', 'Ap 2p 3p', 'Dp Rp Ap']) {
    const c = completer(lire(t)!, joker)!;
    assert.equal(c.cartes.filter((x) => x.joker).length, 1, t);
    assert.equal(completer(c, joker), null, t); // un seul joker
  }
  for (const t of ['Rp Rc JK', '4t 5t JK', '4t JK 6t']) assert.equal(completer(lire(t)!, joker), null, t);
});

test('un joker posé sur quatre cartes de même valeur ne remplace rien : personne ne peut le reprendre', () => {
  const c = completer(lire('Rp Rc Rk Rt')!, cartes('JK'))!;
  for (const t of ['Rp', 'Rc', 'Rk', 'Rt']) assert.equal(echangerJoker(c, cartes(t)[0]!), null);
});

test('tiercé avec joker : la 3e carte s’ajoute, la 4e reprend le joker', () => {
  for (const [troisieme, quatrieme] of [['8k', '8t'], ['8t', '8k']] as const) {
    const depart = lire('8p 8c JK')!;
    assert.equal(echangerJoker(depart, cartes(troisieme)[0]!), null);
    const plein = completer(depart, cartes(troisieme))!;
    assert.equal(plein.cartes.length, 4);
    assert.equal(completer(plein, cartes(quatrieme)), null);
    const pris = echangerJoker(plein, cartes(quatrieme)[0]!)!;
    assert.equal(pris.joker.joker, true);
    assert.ok(pris.combinaison.cartes.every((c) => !c.joker));
  }
  assert.equal(completer(lire('8p 8c JK')!, cartes('8p')), null); // couleur déjà là
});
