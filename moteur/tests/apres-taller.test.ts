import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vuePour, type Partie } from '../src/index.ts';
import { PIOCHER, RAMASSER, enchainer, jeter, table, taller } from './outils.ts';

// Signalé en jeu : « quand je talle, la personne après ne peut pas piocher ».
// On talle après chaque façon de prendre une carte, de 2 à 6 joueurs.

const TROIS = ['Rp Rc Rk', '9c 10c Vc Dc', '4t 5t 6t'] as const;
const DEBUT = 'Rp Rc Rk 9c 10c Vc Dc 4t 5t';
const RESTE = ['2p 4c 6k 8t 10p', '2k 4p 6p 8c 10k', '3p 5c 7k 9t Vp', '3k 5k 7t 9p Vk', '2t 5p 7c 9k Vt'];
const mains = (n: number, premiere: string) => [premiere, ...RESTE.slice(0, n - 1)];
const peut = (p: Partie, id: string) => vuePour(p, id).peutPiocher;

for (let n = 2; n <= 6; n++) {
  test(`à ${n} joueurs, le suivant peut piocher après un tallage`, () => {
    // 1. Après une pioche, avant et après avoir jeté
    let p = enchainer(table(mains(n, `${DEBUT} 6t 2p 7k Ac 3k`)), ['A', PIOCHER]);
    p = enchainer(p, taller(p, 'A', ...TROIS));
    assert.equal(peut(p, 'B'), true);
    assert.equal(peut(enchainer(p, jeter(p, 'A', '2p')), 'B'), true);

    // 2. Après avoir ramassé la carte du joueur précédent
    const pioche = [...['Dt', 'Dk', '9k', 'Rt', 'Vk'].slice(0, n - 1), '6t'].join(' ');
    p = table(mains(n, `${DEBUT} 2p 7k Ac 3k 8p`), pioche);
    for (const { id } of p.manche.places) { // chacun pioche et rejette ; le dernier jette le 6 de trèfle
      p = enchainer(p, [id, PIOCHER]);
      p = enchainer(p, [id, { type: 'jeter', carte: p.manche.places.find((x) => x.id === id)!.carteDuTour! }]);
    }
    p = enchainer(p, ['A', RAMASSER]);
    assert.equal(peut(p, 'B'), false); // il attend que la carte soit posée
    p = enchainer(p, taller(p, 'A', ...TROIS));
    assert.equal(peut(p, 'B'), true);
  });
}

test('à 2, si le suivant a déjà pioché en avance, il attend que je rejoue : c’est la règle', () => {
  let p = enchainer(table(mains(2, `${DEBUT} 6t 2p 7k Ac 3k`)), ['A', PIOCHER], ['B', PIOCHER]);
  p = enchainer(p, taller(p, 'A', ...TROIS));
  p = enchainer(p, jeter(p, 'B', '2p'));
  assert.equal(peut(p, 'B'), false);
  assert.equal(vuePour(p, 'B').joueurs.find((j) => j.id === 'A')!.carteEnTrop, true);
});
