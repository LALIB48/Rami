// Le temps de jeu. Entre deux coups, le temps écoulé compte pour chaque joueur dont c'est le tour
// (il peut prendre une carte, ou a la sienne en main). Plusieurs joueurs peuvent donc réfléchir à la fois.
// Une longue absence n'est pas de la réflexion : au-delà de PAUSE, le temps ne compte plus.

import { peutPrendre, type Partie } from '../../moteur/src/index.ts';

export const PAUSE = 2 * 60_000;

/** Durées en millisecondes. `enCours` est le tour pas encore terminé. */
export type Temps = { total: number; tours: number; plusLong: number; enCours: number };
export type Chrono = { total: number; manches: number; dernierCoup: number; joueurs: Record<string, Temps> };

export const nouveauChrono = (maintenant: number): Chrono =>
  ({ total: 0, manches: 1, dernierCoup: maintenant, joueurs: {} });

/** Compte le temps passé depuis le dernier coup. `avant` est la partie telle qu'elle était pendant ce temps. */
export function pointer(chrono: Chrono, avant: Partie, maintenant: number): void {
  const duree = Math.min(Math.max(maintenant - chrono.dernierCoup, 0), PAUSE);
  chrono.dernierCoup = maintenant;
  const m = avant.manche;
  if (m.resultat) return; // on lit les scores, personne ne joue
  chrono.total += duree;
  for (const p of m.places) {
    if (p.carteDuTour === null && !peutPrendre(m, p)) continue;
    const t = (chrono.joueurs[p.id] ??= { total: 0, tours: 0, plusLong: 0, enCours: 0 });
    t.enCours += duree;
  }
}

/** Le joueur vient de jeter : son tour est fini. */
export function finirTour(chrono: Chrono, joueur: string): void {
  const t = chrono.joueurs[joueur];
  if (!t) return;
  t.total += t.enCours;
  t.plusLong = Math.max(t.plusLong, t.enCours);
  t.tours++;
  t.enCours = 0;
}
