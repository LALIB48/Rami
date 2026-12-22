import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ajouterJoueur, creerPartie, jouer, mancheSuivante, vuePour, LIMITE_MAX, type Coup, type Partie } from '../src/index.ts';
import { PIOCHER, enchainer, graine, ids, jeter, table, taller } from './outils.ts';

const B = '2k 4t 6p 8c 10k Dt Ap 3c 5k 7t 9p Vc Rk 2t';
const C = '3p 5c 7k 9t Vp Rc 2p 4k 6t 8p 10c Dk At 3k';
/** 14 cartes agencées pour moins de 71 points, avec un tiercé et un suivi libres. */
const PETIT = ['2p 2c 2k', '3t 4t 5t', '3p 4p 5p', '4c 4k 4p', '7p 8p'];

const finirDUnCoup = (derniere: string, limite = 1000) => {
  let p = table([PETIT.join(' '), B.replace('6p', 'Vk'), C], `9p ${derniere}`.trim(), limite);
  // A a 14 cartes agencées une fois le 9 de pique remplacé : on lui donne la dernière carte à la place.
  p = enchainer(p, ['A', PIOCHER]);
  const moi = p.manche.places[0]!;
  moi.main.push(p.manche.pioche.pop()!); // 16e carte, pour garder un exemple court
  p = enchainer(p, taller(p, 'A', ...PETIT.slice(0, 4), '7p 8p 9p'));
  return enchainer(p, jeter(p, 'A', derniere));
};

test("finir d'un coup sans les 71 points ; 100 points pour qui n'a pas tallé", () => {
  const p = finirDUnCoup('Rt');
  assert.equal(p.manche.record, null); // moins de 71 : la barre n'a pas bougé
  assert.deepEqual(p.manche.resultat, { gagnant: 'A', double: false, points: { A: 0, B: 100, C: 100 } });
});

test("points doublés si on finit d'un coup en jetant un joker", () => {
  assert.deepEqual(finirDUnCoup('JK').manche.resultat, { gagnant: 'A', double: true, points: { A: 0, B: 200, C: 200 } });
});

const GROS = 'Rp Rc Rk 9c 10c Vc Dc 4t 5t 6t';
/** A et B tallent, puis A finit au tour suivant en jetant `derniere`. B garde des cartes. */
function finirEnDeuxTours(derniere: string, bPiocheEnAvance: boolean): Partie {
  let p = table([`${GROS} 7t 8t 9t 2p`, `Dp Dk Dt 9c 10c Vc Dc Rc 4k 5k 6k JK 3c 5c`], `10t 8p ${derniere} Ap`);
  p = enchainer(p, ['A', PIOCHER], taller(p, 'A', 'Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t 7t 8t 9t'));
  p = enchainer(p, jeter(p, 'A', '2p'), ['B', PIOCHER]); // A garde le 10 de trèfle
  p = structuredClone(p); p.manche.record = 72; // seuil abaissé pour raccourcir l'exemple
  p = enchainer(p, taller(p, 'B', 'Dp Dk Dt', '9c 10c Vc Dc Rc'));
  p = enchainer(p, jeter(p, 'B', '8p'), ['A', PIOCHER]);
  if (bPiocheEnAvance) p = enchainer(p, ['B', PIOCHER]);
  p = enchainer(p, ['A', { type: 'completer', combinaison: 2, cartes: ids(p, 'A', '10t') }]);
  return enchainer(p, jeter(p, 'A', derniere));
}

test('qui a tallé paie 10 par carte et 20 par joker', () => {
  // B garde 4k 5k 6k JK 3c 5c
  assert.equal(finirEnDeuxTours('7p', false).manche.resultat!.points.B, 70);
});

test('la carte piochée en avance ne compte pas', () => {
  assert.equal(finirEnDeuxTours('7p', true).manche.resultat!.points.B, 70);
});

test('jeter un joker en dernier ne double rien si on avait déjà tallé', () => {
  assert.equal(finirEnDeuxTours('JK', false).manche.resultat!.double, false);
});

test('atteindre la limite élimine, et le dernier restant gagne', () => {
  const p = finirDUnCoup('Rt', 100);
  assert.equal(p.vainqueur, 'A');
  const q = table([PETIT.join(' '), B, C]);
  q.joueurs[1]!.score = 950;
  q.manche.resultat = { gagnant: 'A', double: false, points: {} };
  q.joueurs[1]!.elimine = true;
  const suite = mancheSuivante(q, graine(3));
  assert.deepEqual(suite.manche.places.map((x) => x.id), ['C', 'A']);
  assert.equal(suite.joueurs[1]!.score, 950);
});

test('la limite va de 51 au maximum d’un entier 32 bits', () => {
  const j = [{ id: 'A', nom: 'A' }, { id: 'B', nom: 'B' }];
  for (const ok of [51, LIMITE_MAX]) assert.equal(creerPartie(j, ok, graine(1)).limite, ok);
  for (const non of [50, LIMITE_MAX + 1, 60.5, NaN]) assert.throws(() => creerPartie(j, non, graine(1)));
});

test('la vue ne montre jamais la main des autres', () => {
  const p = enchainer(table([PETIT.join(' '), B, C]), ['A', PIOCHER]);
  const texte = JSON.stringify(vuePour(p, 'B'));
  for (const c of p.manche.places[0]!.main) assert.ok(!texte.includes(`"${c.id}"`), c.id);
  assert.equal(vuePour(p, 'B').peutPiocher, true);
  assert.equal(vuePour(p, 'C').peutPiocher, false);
});

test('300 parties au hasard : jamais de carte perdue, dupliquée, ni de blocage', () => {
  for (let g = 0; g < 300; g++) {
    const h = graine(g);
    const nb = 2 + (g % 5);
    let p = creerPartie(Array.from({ length: nb }, (_, i) => ({ id: `J${i}`, nom: `J${i}` })), 1000, h);
    for (let n = 0; n < 250 && !p.manche.resultat; n++) {
      const possibles: [string, Coup][] = [];
      for (const pl of p.manche.places) {
        const v = vuePour(p, pl.id);
        if (v.peutPiocher) possibles.push([pl.id, PIOCHER]);
        if (v.peutRamasser) possibles.push([pl.id, { type: 'ramasser' }]);
        if (v.doitPoser) possibles.push([pl.id, { type: 'rendre' }]);
        else if (v.carteDuTour) possibles.push([pl.id, { type: 'jeter', carte: pl.main[Math.floor(h() * pl.main.length)]!.id }]);
      }
      assert.ok(possibles.length, 'blocage');
      const [qui, coup] = possibles[Math.floor(h() * possibles.length)]!;
      p = jouer(p, qui, coup, h);
      const m = p.manche;
      const toutes = [...m.pioche, ...m.places.flatMap((x) => x.defausse), ...m.table.flatMap((c) => c.cartes), ...m.places.flatMap((x) => x.main)];
      assert.equal(toutes.length, 108);
      assert.equal(new Set(toutes.map((c) => c.id)).size, 108);
    }
  }
});

test('un arrivant prend le plus haut score et joue à la manche suivante', () => {
  let p = finirDUnCoup('Rt'); // A : 0, B et C : 100
  p.joueurs[1]!.score = 300;
  p = ajouterJoueur(p, { id: 'N', nom: 'N' });
  assert.deepEqual(p.joueurs[3], { id: 'N', nom: 'N', score: 300, elimine: false, attend: true });
  assert.equal(vuePour(p, 'N').main.length, 0);
  p.joueurs[2]!.score = 400; // le plus haut score a monté pendant qu'il attendait
  p = mancheSuivante(p, graine(2));
  assert.deepEqual(p.manche.places.map((x) => x.id), ['B', 'C', 'N', 'A']);
  assert.equal(p.joueurs[3]!.score, 400);
  assert.equal(p.joueurs[3]!.attend, false);
});

test("un éliminé ne fixe pas le score d'un arrivant, et un arrivant évite la fin de partie", () => {
  let p = finirDUnCoup('Rt', 100); // B et C éliminés, A gagne
  assert.equal(p.vainqueur, 'A');
  assert.throws(() => ajouterJoueur(p, { id: 'N', nom: 'N' }), /finie/);
  let q = table([PETIT.join(' '), B], '9p Rt', 100);
  q = ajouterJoueur(q, { id: 'N', nom: 'N' });
  q = enchainer(q, ['A', PIOCHER]);
  q.manche.places[0]!.main.push(q.manche.pioche.pop()!);
  q = enchainer(q, taller(q, 'A', ...PETIT.slice(0, 4), '7p 8p 9p'));
  q = enchainer(q, jeter(q, 'A', 'Rt'));
  assert.equal(q.joueurs[1]!.elimine, true);
  assert.equal(q.vainqueur, null); // N attend : la partie continue avec A et N
  q = mancheSuivante(q, graine(2));
  assert.deepEqual(q.manche.places.map((x) => x.id), ['N', 'A']);
  assert.equal(q.joueurs[2]!.score, 0);
});
