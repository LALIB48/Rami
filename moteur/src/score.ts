// La fin d'une manche : points de chacun, éliminations et vainqueur.

import type { Partie, Place, Resultat } from './partie.ts';

/** Points d'un perdant, avant doublement. La carte du tour, pas encore jetée, ne compte pas. */
export function pointsPerdant(place: Place): number {
  if (!place.aTalle) return 100;
  return place.main
    .filter((c) => c.id !== place.carteDuTour)
    .reduce((total, c) => total + (c.joker ? 20 : 10), 0);
}

/** Clôt la manche. Modifie la partie reçue : `jouer` lui passe une copie. */
export function cloreManche(partie: Partie, gagnant: string | null, double: boolean): void {
  const resultat: Resultat = { gagnant, double, points: {} };
  for (const place of partie.manche.places) {
    const gagne = gagnant === null || place.id === gagnant;
    const pts = gagne ? 0 : pointsPerdant(place) * (double ? 2 : 1);
    resultat.points[place.id] = pts;
    const joueur = partie.joueurs.find((j) => j.id === place.id)!;
    joueur.score += pts;
    joueur.elimine = joueur.score >= partie.limite;
  }
  partie.manche.resultat = resultat;
  designerVainqueur(partie);
}

/** S'il ne reste qu'un joueur en jeu, il gagne la partie. */
export function designerVainqueur(partie: Partie): void {
  const restants = partie.joueurs.filter((j) => !j.elimine);
  if (restants.length === 1) partie.vainqueur = restants[0]!.id;
}
