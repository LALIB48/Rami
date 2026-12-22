import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ErreurRegle, jouer, type Coup, type Partie } from '../src/index.ts';
import { PIOCHER, RAMASSER, enchainer, graine, ids, jeter, table, taller } from './outils.ts';

const refuse = (p: Partie, [qui, coup]: [string, Coup], motif: RegExp) =>
  assert.throws(() => jouer(p, qui, coup, graine(1)), (e) => e instanceof ErreurRegle && motif.test(e.message));
const place = (p: Partie, id: string) => p.manche.places.find((x) => x.id === id)!;

const NEUTRE = ['2p 4c 6k 8t 10p Dc Ak 3t 5p 7c 9k Vt Rp 2c', '2k 4t 6p 8c 10k Dt Ap 3c 5k 7t 9p Vc Rk 2t',
  '3p 5c 7k 9t Vp Rc 2p 4k 6t 8p 10c Dk At 3k'];
/** A, B et C font chacun un tour complet ; A peut ensuite prendre sa carte. */
const apresUnTour = (pioche = '9c 9c Vk') => {
  let p = table(NEUTRE, pioche);
  for (const j of ['A', 'B', 'C']) {
    p = enchainer(p, [j, PIOCHER]);
    p = enchainer(p, [j, { type: 'jeter', carte: place(p, j).carteDuTour! }]);
  }
  return p;
};

test('on pioche dès que le joueur précédent a pioché, pas avant', () => {
  const p = table(NEUTRE);
  refuse(p, ['B', PIOCHER], /précédent/);
  const q = enchainer(p, ['A', PIOCHER], ['B', PIOCHER], ['C', PIOCHER]);
  assert.deepEqual(q.manche.places.map((x) => x.main.length), [15, 15, 15]);
  refuse(q, ['A', PIOCHER], /Jette/);
});

test('chacun jette quand il veut une fois sa carte prise', () => {
  let p = enchainer(table(NEUTRE), ['A', PIOCHER], ['B', PIOCHER], ['C', PIOCHER]);
  p = enchainer(p, jeter(p, 'C', '3p'));
  p = enchainer(p, jeter(p, 'A', '2p'), ['A', PIOCHER]);
  assert.equal(place(p, 'A').main.length, 15);
  refuse(p, jeter(p, 'C', '5c'), /Prends/);
});

test('on ramasse la carte jetée si on avait 14 cartes à ce moment', () => {
  const p = enchainer(apresUnTour(), ['A', RAMASSER]);
  assert.equal(place(p, 'A').main.length, 15);
});

test('ramassage impossible si on avait encore sa 15e carte quand le précédent a jeté', () => {
  let p = enchainer(apresUnTour(), ['A', PIOCHER], ['B', PIOCHER], ['C', PIOCHER]);
  p = enchainer(p, jeter(p, 'C', '3p')); // A a encore 15 cartes
  p = enchainer(p, jeter(p, 'A', '2p')); // trop tard
  refuse(p, ['A', RAMASSER], /Tu ne peux pas/);
  enchainer(p, ['A', PIOCHER]);
});

test('piocher en avance fait renoncer à la carte du précédent', () => {
  let p = enchainer(apresUnTour(), ['A', PIOCHER], ['B', PIOCHER]);
  p = enchainer(p, jeter(p, 'A', '2p'));
  p = enchainer(p, jeter(p, 'B', '2k'));
  refuse(p, ['B', RAMASSER], /précédent/);
  assert.equal(p.manche.places[p.manche.prochain]!.id, 'C');
  enchainer(p, ['C', RAMASSER]);
});

test("un joueur en retard qui jette ne retire pas l'offre en cours", () => {
  let p = enchainer(apresUnTour(), ['A', PIOCHER], ['B', PIOCHER]);
  p = enchainer(p, jeter(p, 'B', '2k'));
  p = enchainer(p, jeter(p, 'A', '2p'), ['C', RAMASSER]);
  assert.match(place(p, 'C').carteDuTour!, /^carreau-2-/);
});

test('la carte ramassée doit être posée ou rendue, et le suivant attend', () => {
  const p = enchainer(apresUnTour(), ['A', RAMASSER]);
  refuse(p, jeter(p, 'A', '2p'), /ramassée/);
  refuse(p, ['B', PIOCHER], /précédent/);
  const q = enchainer(p, ['A', { type: 'rendre' }], ['A', PIOCHER], ['B', PIOCHER]);
  assert.equal(place(q, 'A').main.length, 15);
});

test('71 points pile suffisent pour taller, 70 non', () => {
  const dixEtSuivi = ['10p 10c 10k 10t', '4c 5c 6c']; // 40 + 15 = 55
  const main = `${dixEtSuivi.join(' ')} 4p 4c 4k 4t 5p 5k 5t`; // 16 points de 4, ou 15 points de 5
  const p = enchainer(table([main, NEUTRE[2]!], 'Rp'), ['A', PIOCHER]);
  refuse(p, taller(p, 'A', ...dixEtSuivi, '5p 5k 5t'), /70 points/);
  assert.equal(enchainer(p, taller(p, 'A', ...dixEtSuivi, '4p 4c 4k 4t')).manche.record, 71);
});

const GROS = 'Rp Rc Rk 9c 10c Vc Dc 4t 5t 6t';
test('il faut un tiercé libre et un suivi libre', () => {
  const p = enchainer(table([`${GROS} 8p 8k 8t JK`, NEUTRE[1]!], '2c'), ['A', PIOCHER]);
  refuse(p, taller(p, 'A', '9c 10c Vc Dc', '4t 5t 6t', '8p 8k JK'), /tiercé libre/);
  refuse(p, taller(p, 'A', 'Rp Rc Rk', '8p 8k 8t'), /suivi libre/);
});

test('le suivant doit dépasser strictement le meilleur total', () => {
  const p = enchainer(table([`${GROS} 2p 7k Ac 3k`, `${GROS} 7t 2p 7k 3k`], '2c 5p'), ['A', PIOCHER], ['B', PIOCHER]);
  const q = enchainer(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'));
  assert.equal(q.manche.record, 84);
  refuse(q, taller(q, 'B', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'), /84 points/);
  assert.equal(enchainer(q, taller(q, 'B', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t 7t')).manche.record, 91);
});

test('un refus ne change rien à la partie', () => {
  const p = enchainer(table(NEUTRE), ['A', PIOCHER]);
  const copie = structuredClone(p);
  refuse(p, taller(p, 'A', '2p 4c 6k'), /combinaisons/);
  assert.deepEqual(p, copie);
});

test('après avoir tallé : compléter la table et récupérer un joker', () => {
  let p = enchainer(table([`${GROS} 2k 3k JK 4k`, NEUTRE[2]!], '7t'), ['A', PIOCHER]);
  refuse(p, ['A', { type: 'completer', combinaison: 0, cartes: ids(p, 'A', '7t') }], /taller/);
  p = enchainer(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t', '2k 3k JK'));
  p = enchainer(p, ['A', { type: 'echangerJoker', combinaison: 3, carte: ids(p, 'A', '4k')[0]! }]);
  assert.ok(place(p, 'A').main.some((c) => c.joker));
  p = enchainer(p, ['A', { type: 'completer', combinaison: 2, cartes: ids(p, 'A', '7t') }]);
  assert.equal(p.manche.table[2]!.cartes.length, 4);
  assert.equal(place(p, 'A').main.length, 1);
});

test('on garde toujours une carte à jeter', () => {
  let p = enchainer(table([`${GROS} 7t 8t 9t 10t`, NEUTRE[2]!.replace('9t', '5p')], 'Vt'), ['A', PIOCHER]);
  refuse(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t 7t 8t 9t 10t Vt'), /Garde/);
});

/** Un tour complet, puis B jette `carte` et A la ramasse. */
function aRamasse(mainA: string, carte: string): Partie {
  let p = table([mainA, NEUTRE[1]!], `Vp ${carte} 6c`);
  p = enchainer(p, ['A', PIOCHER]);
  p = enchainer(p, jeter(p, 'A', 'Vp'), ['B', PIOCHER]);
  return enchainer(p, jeter(p, 'B', carte), ['A', RAMASSER]);
}

test('ramasser pour taller fait avancer le tour', () => {
  const p = aRamasse('Rp Rc Rk 9c 10c Vc Dc 4t 5t 2p 7k Ac 3k 8p', '6t');
  refuse(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc'), /ramassée/);
  const q = enchainer(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'), ['B', PIOCHER]);
  assert.equal(q.manche.record, 84);
  assert.equal(place(q, 'A').main.length, 5);
  assert.equal(place(q, 'B').main.length, 15);
});

test("une combinaison avec la carte ramassée n'est pas libre", () => {
  const p = aRamasse('Rp Rc 9c 10c Vc Dc 4t 5t 6t 2p 7k Ac 3k 8p', 'Rk');
  refuse(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'), /tiercé libre/);
  const q = aRamasse('Rp Rc Rk Rt 9c 10c Vc 2p 7k Ac 3k 8p 5p 2t', 'Dc');
  refuse(q, taller(q, 'A', 'Rp Rc Rk Rt', '9c 10c Vc Dc'), /suivi libre/);
});
