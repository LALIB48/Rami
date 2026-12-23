import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creerPartie, jouer, vuePour } from '../../moteur/src/index.ts';
import { cartes, enchainer, graine, ids, PIOCHER, table } from '../../moteur/tests/outils.ts';
import { decider } from '../src/bot.ts';
import { groupesPossibles, rangeur } from '../src/ranger.ts';

const ranger = (texte: string) => {
  const main = cartes(texte);
  const r = rangeur(main.length, groupesPossibles(main), { valeur: (g) => g.ids.length, seule: () => 0 })((1 << main.length) - 1)!;
  return r.groupes.reduce((n, g) => n + g.ids.length, 0);
};

test('ranger trouve le meilleur découpage, même quand une carte va à deux endroits', () => {
  assert.equal(ranger('5p 6p 7p 7c 7k'), 3); // le 7 de pique ne sert qu'une fois
  assert.equal(ranger('5p 6p 7p 7c 7k 7t'), 6);
  assert.equal(ranger('4t 5t 6t 7t 8t 9t 10t'), 7); // un suivi de 7 = 3 + 4
  assert.equal(ranger('Dp Rp Ap 2p 3p'), 3); // roi-as-2 interdit
  assert.equal(ranger('Rp Rc JK 4k 6k JK'), 6);
  assert.equal(ranger('Rp Rc 4k 8t'), 0);
});

test('un bot finit quand il le peut, et jette un joker pour doubler les points', () => {
  const p = enchainer(table(['Rp Rc Rk 9c 10c Vc Dc 4t 5t 6t 2k 3k 4k JK', '2p 4c 6k 8t 10p Dk Ak 3t 5p 7c 9k Vt Rp 2c'], '5k'), ['A', PIOCHER]);
  const coup = decider(vuePour(p, 'A'), 'A')!;
  assert.equal(coup.type, 'finir');
  assert.equal(jouer(p, 'A', coup, graine(1)).manche.resultat!.double, true);
});

test('un bot talle dès qu’il a les points, et ne ramasse que ce qui sert', () => {
  const p = enchainer(table(['Rp Rc Rk 9c 10c Vc Dc 4t 5t 6t 2k 8p 3p Vk', '2p 4c 6k 8t 10p Dk Ak 3t 5p 7c 9k Vt Rp 2c'], '6p'), ['A', PIOCHER]);
  const coup = decider(vuePour(p, 'A'), 'A')!;
  assert.equal(coup.type, 'taller');
  const q = jouer(p, 'A', coup, graine(1));
  assert.equal(q.manche.record, 84);
  assert.equal(ids(q, 'A', '2k 8p 3p Vk 6p').length, 5);
});

test('des bots jouent des manches entières entre eux, sans coup refusé ni blocage', () => {
  for (let g = 0; g < 60; g++) {
    const h = graine(g);
    let p = creerPartie(Array.from({ length: 2 + (g % 5) }, (_, i) => ({ id: `J${i}`, nom: `J${i}` })), 1000, h);
    for (let n = 0; !p.manche.resultat; n++) {
      assert.ok(n < 3000, `manche ${g} sans fin`);
      // Dans un ordre quelconque, comme à une vraie table
      const joueurs = p.manche.places.map((x) => ({ id: x.id, r: h() })).sort((a, b) => a.r - b.r);
      const suivant = joueurs.map(({ id }) => ({ id, coup: decider(vuePour(p, id), id) })).find((x) => x.coup);
      assert.ok(suivant, `manche ${g} bloquée`);
      p = jouer(p, suivant.id, suivant.coup!, h);
    }
    assert.ok(p.manche.resultat.gagnant);
  }
});
