import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ErreurRegle, jouer, vuePour, type Coup, type Partie } from '../src/index.ts';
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

test('après avoir tallé, on peut poser un joker avant la carte ramassée', () => {
  let p = enchainer(table([`${GROS} JK 2p 7k 3k`, '8t 2c 4c 6k 8c 10p Dk Ak 3t 5p 7c 9k Vt Rt'], '2t 5k'), ['A', PIOCHER]);
  p = enchainer(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'));
  p = enchainer(p, jeter(p, 'A', '2p'), ['B', PIOCHER]);
  p = enchainer(p, jeter(p, 'B', '8t'), ['A', RAMASSER]);
  const completer = (q: Partie, carte: string): [string, Coup] =>
    ['A', { type: 'completer', combinaison: 2, cartes: ids(q, 'A', carte) }];
  refuse(p, completer(p, '8t'), /ne vont pas/); // il manque le 7
  p = enchainer(p, completer(p, 'JK')); // 4-5-6-joker : le joker est le 7
  refuse(p, jeter(p, 'A', '3k'), /ramassée/); // elle reste à poser
  refuse(p, ['B', PIOCHER], /précédent/); // et le suivant attend toujours
  const fini = enchainer(p, completer(p, '8t'), ['B', PIOCHER]);
  assert.equal(fini.manche.table[2]!.cartes.length, 5);
  enchainer(fini, jeter(fini, 'A', '3k'));
  // S'il la rend, ce qu'il a posé reste sur la table, et il pioche
  const rendue = enchainer(p, ['A', { type: 'rendre' }], ['A', PIOCHER]);
  assert.equal(rendue.manche.table[2]!.cartes.length, 4);
});

test('avant de poser la carte ramassée, on garde toujours de quoi jeter', () => {
  let p = enchainer(table([`${GROS} JK 2p 7k 3k`, '8t 2c 4c 6k 8c 10p Dk Ak 3t 5p 7c 9k Vt Rt'], '2t 5k'), ['A', PIOCHER]);
  p = enchainer(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'));
  p = enchainer(p, jeter(p, 'A', '2p'), ['B', PIOCHER]);
  p = enchainer(p, jeter(p, 'B', '8t'));
  place(p, 'A').main = place(p, 'A').main.filter((c) => c.joker || c.rang === 3);
  p = enchainer(p, ['A', RAMASSER]); // JK, 3k et le 8t
  const joker: Coup = { type: 'completer', combinaison: 2, cartes: ids(p, 'A', 'JK') };
  assert.equal(place(enchainer(p, ['A', joker]), 'A').main.length, 2);
  place(p, 'A').main = place(p, 'A').main.filter((c) => c.joker || c.rang === 8);
  refuse(p, ['A', joker], /Garde une carte à jeter/);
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

test('il faut 71 points sans joker ; ensuite les combinaisons avec joker comptent', () => {
  // 30 (rois) + 39 (9-10-V-D) = 69 sans joker ; dames + joker en valent 30 de plus, mais n'aident pas.
  const p = enchainer(table(['Rp Rc Rk 9c 10c Vc Dc Dp Dk JK 2t 4k 6p 8t', NEUTRE[1]!], '3p'), ['A', PIOCHER]);
  refuse(p, taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', 'Dp Dk JK'), /69 points/);
  // Avec 71 ou plus sans joker, on peut poser la combinaison à joker en même temps.
  const q = enchainer(table(['Rp Rc Rk 9c 10c Vc Dc Dp Dk JK 2t 3t 4t 8t', NEUTRE[1]!], '3p'), ['A', PIOCHER]);
  const r = enchainer(q, taller(q, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '2t 3t 4t', 'Dp Dk JK'));
  assert.equal(r.manche.record, 108); // 78 sans joker, plus 30
});

test('71 points ne suffisent pas sans tiercé libre et suivi libre', () => {
  const p = enchainer(table(['Rp Rc Rk Rt Dp Dc Dk Dt 5t 6t JK 2k 4k 8t', NEUTRE[1]!], '3p'), ['A', PIOCHER]);
  refuse(p, taller(p, 'A', 'Rp Rc Rk Rt', 'Dp Dc Dk Dt', '5t 6t JK'), /suivi libre/); // 80 points
});

test('avec une seule carte en main, on ne peut plus ramasser', () => {
  const p = apresUnTour();
  assert.equal(vuePour(p, 'A').peutRamasser, true);
  place(p, 'A').main.splice(1);
  assert.equal(vuePour(p, 'A').peutRamasser, false);
  refuse(p, ['A', RAMASSER], /une seule carte/);
  enchainer(p, ['A', PIOCHER]);
});

/** A, B et C ont pioché dans cet ordre ; `qui` a tallé et n'a plus que sa carte du tour. */
const presqueFini = (...qui: string[]) => {
  const p = enchainer(apresUnTour(), ['A', PIOCHER], ['B', PIOCHER], ['C', PIOCHER]);
  for (const id of qui) {
    const x = place(p, id);
    x.aTalle = true;
    x.main = x.main.filter((c) => c.id === x.carteDuTour);
  }
  return p;
};
const finir = (p: Partie, id: string): [string, Coup] => [id, { type: 'jeter', carte: place(p, id).carteDuTour! }];

test('pour finir, tous ceux qui ont pris leur carte avant doivent avoir joué', () => {
  let p = presqueFini('B');
  assert.deepEqual(vuePour(p, 'B').avantMoi, ['A']);
  refuse(p, finir(p, 'B'), /attends que A ait joué/);
  p = enchainer(p, finir(p, 'A')); // A a fini son tour ; C, qui a pris après B, ne compte pas
  assert.deepEqual(vuePour(p, 'B').avantMoi, []);
  assert.equal(enchainer(p, finir(p, 'B')).manche.resultat!.gagnant, 'B');
});

test('si deux joueurs peuvent finir, c’est celui qui a pris sa carte en premier', () => {
  const p = presqueFini('A', 'C');
  refuse(p, finir(p, 'C'), /attends que A et B aient joué/);
  assert.equal(enchainer(p, finir(p, 'A')).manche.resultat!.gagnant, 'A');
});

test('un joueur en retard d’un tour complet bloque, celui qui vient de reprendre une carte non', () => {
  // A traîne avec sa carte ; B et C ont joué. Puis B, seul en retard, et A repioche après lui.
  let p = presqueFini('B');
  p = enchainer(p, finir(p, 'C'), finir(p, 'A'), ['A', PIOCHER]);
  assert.deepEqual(vuePour(p, 'B').avantMoi, []);
  assert.deepEqual(vuePour(p, 'A').avantMoi, ['B']);
  assert.equal(enchainer(p, finir(p, 'B')).manche.resultat!.gagnant, 'B');
});

test('jeter une carte qui ne finit pas la manche reste libre', () => {
  const p = presqueFini();
  enchainer(p, finir(p, 'C'));
});

test('finir d’un coup sans les 71 points attend aussi les joueurs d’avant', () => {
  const petit = ['2p 2c 2k', '3t 4t 5t', '3p 4p 5p', '4c 4k 4p', '7p 8p'];
  let p = table([NEUTRE[2]!.replace('2p', 'Dt').replace('3p', 'Dc'), petit.join(' ')], 'Rk 9p');
  p = enchainer(p, ['A', PIOCHER], ['B', PIOCHER]);
  place(p, 'B').main.push(...p.manche.pioche.splice(-1)); // la carte à jeter
  const coup = taller(p, 'B', ...petit.slice(0, 4), '7p 8p 9p');
  refuse(p, coup, /attends que A/);
  p = enchainer(p, finir(p, 'A'));
  enchainer(p, coup);
});

test('pour dépasser un autre tallage, le joker compte, mais il faut toujours 71 sans joker', () => {
  const p = enchainer(table(['Rp Rc Rk 9c 10c Vc Dc 2t 3t 4t Dp Dk JK 8t', NEUTRE[1]!], '3p'), ['A', PIOCHER]);
  p.manche.record = 90;
  const base = ['Rp Rc Rk', '9c 10c Vc Dc'];
  refuse(p, taller(p, 'A', ...base, '2t 3t 4t'), /78 points : il en faut plus de 90/);
  refuse(p, taller(p, 'A', ...base, 'Dp Dk JK'), /69 points sans joker/);
  assert.equal(enchainer(p, taller(p, 'A', ...base, '2t 3t 4t', 'Dp Dk JK')).manche.record, 108);
});

test('finir : tout poser et jeter en un seul coup', () => {
  const groupes = ['2p 2c 2k', '3t 4t 5t', '3p 4p 5p', '4c 4k 4p'];
  const p = enchainer(table([`${groupes.join(' ')} 8t JK`, NEUTRE[1]!], '9p'), ['A', PIOCHER]);
  const tous = ids(p, 'A', groupes.join(' '));
  const combinaisons = groupes.map((g) => tous.splice(0, g.split(' ').length));
  const carte = ids(p, 'A', 'JK')[0]!;
  refuse(p, ['A', { type: 'finir', combinaisons, carte }], /71/); // il reste le 8 et le 9 : ça ne ferme pas
  place(p, 'A').main = place(p, 'A').main.filter((c) => c.joker || (c.rang !== 8 && c.rang !== 9));
  const q = enchainer(p, ['A', { type: 'finir', combinaisons, carte }]);
  assert.deepEqual(q.manche.resultat, { gagnant: 'A', double: true, points: { A: 0, B: 200 } });
  refuse(p, ['A', { type: 'finir', combinaisons: combinaisons.slice(0, 1), carte }], /suivi libre/);
});

test('finir après avoir tallé, en attendant ceux d’avant', () => {
  let p = presqueFini('B');
  const carte = place(p, 'B').carteDuTour!;
  refuse(p, ['B', { type: 'finir', combinaisons: [], carte }], /attends que A/);
  p = enchainer(p, finir(p, 'A'));
  assert.equal(enchainer(p, ['B', { type: 'finir', combinaisons: [], carte }]).manche.resultat!.gagnant, 'B');
});
