// Ce qu'un bot pense de sa main, pour décider d'un « Dams » ou d'un veto.

import type { Carte } from '../../moteur/src/index.ts';
import { groupesPossibles, rangeur } from './ranger.ts';

/**
 * La note d'une main : combinaisons déjà faites, jokers, têtes (as compris), et cartes qui vont ensemble.
 * Plus elle est haute, meilleure est la main.
 */
export function noter(main: readonly Carte[]): number {
  const groupes = rangeur(main.length, groupesPossibles(main), {
    valeur: (g) => (g.sansJoker ? g.ids.length : g.ids.length - 1.5), seule: () => 0,
  })((1 << main.length) - 1)!.groupes;
  const placees = new Set(groupes.flatMap((g) => g.ids));
  const jokers = main.filter((c) => c.joker).length;
  const tetes = main.filter((c) => !c.joker && (c.rang === 1 || c.rang > 10)).length;
  const seules = main.filter((c) => !c.joker && !placees.has(c.id));
  let voisines = 0;
  seules.forEach((a, i) => seules.slice(i + 1).forEach((b) => {
    if (a.joker || b.joker) return;
    if (a.rang === b.rang ? a.couleur !== b.couleur : a.couleur === b.couleur && Math.abs(a.rang - b.rang) <= 2) voisines++;
  }));
  return placees.size * 1.5 + jokers * 4 + tetes * .6 + voisines * .5;
}

/** Repères mesurés sur 20 000 distributions : une main sur cinq est sous `mauvaise`, une sur deux sous `moyenne`, trois sur dix au-dessus de `bonne`. */
export const REPERES = { mauvaise: 9, moyenne: 13, bonne: 16 };
