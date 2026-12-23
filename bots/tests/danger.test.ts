import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lireCombinaison, vuePour, type CarteNormale, type Partie } from '../../moteur/src/index.ts';
import { cartes, enchainer, PIOCHER, table } from '../../moteur/tests/outils.ts';
import { decider } from '../src/bot.ts';
import { danger } from '../src/danger.ts';

/** A doit jeter, B est le suivant. */
function situation(mainA: string, prepare: (p: Partie) => void = () => {}): Partie {
  const p = enchainer(table([mainA, '2p 4c 6k 8t 10p Dk Ak 3t 5p 7c 9k Vt Rp 2c'], '6p'), ['A', PIOCHER]);
  prepare(p);
  return p;
}
const risque = (p: Partie, carte: string) => {
  const v = vuePour(p, 'A');
  return danger(v, 'A', v.main)(cartes(carte)[0] as CarteNormale);
};
const MAIN = '4p 9p Rc 2k 7t Dt 3c 8k Vp 5t 10c Ap 6c 9t';
const tierce = (p: Partie) => { p.manche.table = [lireCombinaison(cartes('9c 9k 9t'))!]; p.manche.places[1]!.aTalle = true; };

test('un bot ne jette pas une carte que le suivant peut poser sur la table', () => {
  const p = situation(MAIN, tierce);
  assert.ok(risque(p, '9p') >= 1);
  assert.ok(risque(p, '2k') < risque(p, '9p'));
  const coup = decider(vuePour(p, 'A'), 'A')!;
  assert.equal(coup.type, 'jeter');
  assert.notEqual(coup.type === 'jeter' && coup.carte, p.manche.places[0]!.main.find((c) => !c.joker && c.rang === 9 && c.couleur === 'pique')!.id);
});

test('donner le joker de la table est pire que tout', () => {
  const p = situation(MAIN, (q) => { q.manche.table = [lireCombinaison(cartes('Vc Dc JK'))!]; q.manche.places[1]!.aTalle = true; });
  assert.ok(risque(p, 'Rc') > 1);
});

test('aucun danger si le suivant ne peut pas ramasser', () => {
  const p = situation(MAIN, (q) => { tierce(q); q.manche.places[1]!.carteDuTour = q.manche.places[1]!.main[0]!.id; });
  assert.equal(risque(p, '9p'), 0);
});

test('une carte est moins risquée si le suivant a jeté ses voisines', () => {
  const avant = risque(situation(MAIN, (q) => { q.manche.places[1]!.defausse = cartes('2t Rt 5k'); }), '8c');
  const apres = risque(situation(MAIN, (q) => { q.manche.places[1]!.defausse = cartes('7c 9c 8p'); }), '8c');
  assert.ok(apres < avant, `${apres} < ${avant}`);
});
