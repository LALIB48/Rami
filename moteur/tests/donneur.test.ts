import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ajouterJoueur, creerPartie, mancheSuivante, mettreVeto, motifVeto, rejouerManche, retirerJoueur, ErreurRegle, jouer, vuePour, type Coup, type Partie } from '../src/index.ts';
import { PIOCHER, RAMASSER, cartes, enchainer, graine, ids, prendre, taller } from './outils.ts';

const refuse = (p: Partie, [qui, coup]: [string, Coup], motif: RegExp) =>
  assert.throws(() => jouer(p, qui, coup, graine(1)), (e) => e instanceof ErreurRegle && motif.test(e.message));
/** A distribue, puis jouent B, C et D. */
const distribuee = () => creerPartie(['A', 'B', 'C', 'D'].map((id) => ({ id, nom: id })), 1000, () => 0);
const main = (p: Partie, id: string) => p.manche.places.find((x) => x.id === id)!.main;
const jeterUne = (p: Partie, id: string): [string, Coup] => [id, { type: 'jeter', carte: main(p, id)[0]!.id }];

test('le donneur a 15 cartes, jette sans piocher, et la pioche contient le reste', () => {
  const p = distribuee();
  assert.deepEqual(p.manche.places.map((x) => x.main.length), [15, 14, 14, 14]);
  assert.equal(p.manche.pioche.length, 108 - 57);
  refuse(p, ['A', PIOCHER], /Jette/);
  assert.equal(main(enchainer(p, jeterUne(p, 'A')), 'A').length, 14);
});

test('chacun à son tour peut ramasser la carte du donneur au premier tour', () => {
  let p = distribuee();
  const carte = main(p, 'A')[0]!.id;
  p = enchainer(p, jeterUne(p, 'A'));
  assert.equal(vuePour(p, 'B').peutRamasser, true);
  refuse(p, ['C', RAMASSER], /précédent/);
  p = enchainer(p, ['B', PIOCHER]);
  p = enchainer(p, jeterUne(p, 'B')); // une autre carte recouvre celle du donneur
  assert.equal(vuePour(p, 'C').offre?.id, carte);
  p = enchainer(p, ['C', PIOCHER], ['D', RAMASSER]);
  assert.equal(main(p, 'D').at(-1)!.id, carte);
  // Comme une carte piochée : D peut la garder et en jeter une autre
  assert.equal(vuePour(p, 'D').doitPoser, false);
  p = enchainer(p, jeterUne(p, 'D'));
  assert.ok(main(p, 'D').some((c) => c.id === carte));
});

test('au deuxième tour, la carte du donneur est perdue et la règle normale reprend', () => {
  let p = distribuee();
  p = enchainer(p, jeterUne(p, 'A'), ['B', PIOCHER], ['C', PIOCHER], ['D', PIOCHER]);
  refuse(p, ['A', RAMASSER], /précédent/); // D n'a pas encore jeté
  const deD = main(p, 'D')[0]!.id;
  p = enchainer(p, jeterUne(p, 'D'));
  assert.equal(vuePour(p, 'A').offre?.id, deD);
  p = enchainer(p, ['A', PIOCHER]);
  assert.equal(p.manche.carteDonneur, null);
});

test('personne ne pioche avant que le donneur ait jeté sa première carte', () => {
  const p = distribuee();
  assert.equal(vuePour(p, 'B').peutPiocher, false);
  assert.equal(vuePour(p, 'B').prochain, 'A'); // c'est lui qu'on attend
  refuse(p, ['B', PIOCHER], /donneur/);
  const q = enchainer(p, jeterUne(p, 'A'));
  assert.equal(vuePour(q, 'B').prochain, 'B');
  enchainer(q, ['B', PIOCHER], ['C', PIOCHER], ['D', PIOCHER]);
});

test('la carte du donneur, une fois prise, ne l’est plus par personne et reste libre', () => {
  let p = distribuee();
  const tout = [...p.manche.pioche, ...p.manche.places.flatMap((x) => x.main)];
  p.manche.places[1]!.main = prendre(tout, 'Rp Rc 9c 10c Vc Dc 4t 5t 6t 2p 7k Ac 3k 8p');
  p.manche.places[0]!.main = [...prendre(tout, 'Rk'), ...tout.splice(0, 14)];
  p.manche.places[0]!.carteDuTour = p.manche.places[0]!.main[0]!.id;
  p = enchainer(p, jeterUne(p, 'A'), ['B', RAMASSER]);
  assert.equal(ids(p, 'B', 'Rk').length, 1);
  refuse(p, ['C', RAMASSER], /donneur/);
  p = enchainer(p, ['C', PIOCHER]); // C n'attend pas que B pose
  // Le roi du donneur est dans le seul tiercé : il reste libre
  assert.equal(enchainer(p, taller(p, 'B', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t')).manche.record, 84);
});

test('chaque joueur a sa défausse ; pioche vide : tout est remélangé sauf la dernière carte jetée', () => {
  let p = distribuee();
  p.manche.pioche.splice(2);
  p = enchainer(p, jeterUne(p, 'A'), ['B', PIOCHER], ['C', PIOCHER]);
  p = enchainer(p, jeterUne(p, 'B'));
  p = enchainer(p, jeterUne(p, 'C'));
  assert.deepEqual(vuePour(p, 'D').joueurs.map((j) => j.defausse.length), [1, 1, 1, 0]);
  assert.equal(p.manche.pioche.length, 0);
  p = enchainer(p, ['D', PIOCHER]);
  assert.equal(p.manche.pioche.length, 1); // A et B remélangées, D en a pris une
  assert.deepEqual(p.manche.places.map((x) => x.defausse.length), [0, 0, 1, 0]);
});

// --- Retirer un joueur ---

const retirer = (p: Partie, id: string) => {
  const q = retirerJoueur(p, id, graine(5));
  const m = q.manche;
  const toutes = [...m.pioche, ...m.table.flatMap((c) => c.cartes), ...m.places.flatMap((x) => [...x.main, ...x.defausse])];
  assert.equal(new Set(toutes.map((c) => c.id)).size, 108);
  assert.equal(toutes.length, 108);
  return q;
};

test('retirer celui qu’on attend : le suivant peut piocher', () => {
  let p = enchainer(distribuee(), jeterUne(distribuee(), 'A'), ['B', PIOCHER]);
  p = retirer(p, 'C');
  assert.equal(vuePour(p, 'D').peutPiocher, true);
  p = retirer(p, 'B'); // il avait sa carte en main, avant `prochain`
  assert.equal(vuePour(p, 'D').peutPiocher, true);
  p = enchainer(p, ['D', PIOCHER], ['A', PIOCHER]);
});

test('retirer le donneur avant sa première carte débloque la manche', () => {
  let p = retirer(distribuee(), 'A');
  assert.equal(vuePour(p, 'B').peutPiocher, true);
  p = enchainer(p, ['B', PIOCHER]);
  p = enchainer(p, jeterUne(p, 'B')); // B n'est pas donneur : sa carte n'est pas offerte à la table
  assert.equal(vuePour(p, 'C').peutRamasser, false);
  p = enchainer(p, ['C', PIOCHER], ['D', PIOCHER]);
  p.manche.resultat = { gagnant: 'B', double: false, points: {} };
  assert.equal(mancheSuivante(p, graine(1)).donneur, 'B'); // celui qui suivait A
});

test('retirer celui dont la carte était à ramasser retire aussi l’offre', () => {
  let p = enchainer(distribuee(), jeterUne(distribuee(), 'A'), ['B', PIOCHER], ['C', PIOCHER], ['D', PIOCHER]);
  p = enchainer(p, jeterUne(p, 'D'));
  assert.equal(vuePour(p, 'A').peutRamasser, true);
  p = retirer(p, 'D');
  assert.equal(vuePour(p, 'A').peutRamasser, false);
  enchainer(p, ['A', PIOCHER]);
});

test('à deux, retirer l’autre donne la victoire', () => {
  const p = creerPartie([{ id: 'A', nom: 'A' }, { id: 'B', nom: 'B' }], 1000, () => 0);
  assert.equal(retirer(p, 'B').vainqueur, 'A');
});

// --- Rejouer la manche, veto ---

test('rejouer la manche garde le donneur et les scores, et fait entrer les arrivants', () => {
  let p = distribuee();
  p.joueurs[1]!.score = 320;
  p = ajouterJoueur(enchainer(p, jeterUne(p, 'A'), ['B', PIOCHER]), { id: 'N', nom: 'N' });
  const q = rejouerManche(p, graine(8));
  assert.equal(q.donneur, 'A');
  assert.deepEqual(q.manche.places.map((x) => [x.id, x.main.length]), [['A', 15], ['B', 14], ['C', 14], ['D', 14], ['N', 14]]);
  assert.deepEqual(q.joueurs.map((j) => j.score), [0, 320, 0, 0, 320]);
  assert.equal(q.manche.attendDonneur, true);
  p.manche.resultat = { gagnant: 'A', double: false, points: {} };
  assert.throws(() => rejouerManche(p, graine(8)), /finie/);
});

test('veto : trois doubles et un joker, ou quatre jokers', () => {
  const motif = (t: string) => motifVeto(cartes(t));
  assert.equal(motif('2p 2p 5c 5c Rk Rk JK 3t'), 'doubles');
  assert.equal(motif('2p 2p 5c 5c Rk Rk 3t'), null); // pas de joker
  assert.equal(motif('2p 2p 5c 5c Rk Rt JK'), null); // deux doubles seulement
  assert.equal(motif('2p 2c 5c 5k Rk Rt JK JK'), null); // même valeur, pas même couleur
  assert.equal(motif('JK JK JK JK 3t'), 'jokers');
  assert.equal(motif('JK JK JK 3t'), null);
});

test('le veto redistribue, seulement avant son premier coup', () => {
  const donner = (p: Partie, id: string, texte: string) => {
    p.manche.places.find((x) => x.id === id)!.main = cartes(texte);
  };
  const main14 = '2p 2p 5c 5c Rk Rk JK 3t 4t 9t 7p 8c Vk Dp';
  let p = distribuee();
  donner(p, 'C', main14);
  assert.equal(vuePour(p, 'C').veto, 'doubles');
  assert.equal(vuePour(p, 'B').veto, null);
  assert.throws(() => mettreVeto(p, 'B', graine(2)), /veto/);
  assert.equal(mettreVeto(p, 'C', graine(2)).manche.pioche.length, 108 - 57);
  // Les autres ont commencé, pas lui : il peut encore. Une fois sa carte prise, c'est trop tard.
  p = enchainer(p, jeterUne(p, 'A'), ['B', PIOCHER]);
  assert.equal(vuePour(p, 'C').veto, 'doubles');
  p = enchainer(p, ['C', PIOCHER]);
  assert.equal(vuePour(p, 'C').veto, null);
  // Le donneur : jusqu'à sa première carte jetée
  let q = distribuee();
  donner(q, 'A', `${main14} 6k`);
  assert.equal(vuePour(q, 'A').veto, 'doubles');
  q.manche.places[0]!.carteDuTour = main(q, 'A')[0]!.id;
  q = enchainer(q, ['A', { type: 'jeter', carte: main(q, 'A').at(-1)!.id }]);
  assert.equal(vuePour(q, 'A').veto, null);
});
