// Ce qu'un joueur a le droit de voir. Le serveur n'enverra jamais autre chose.

import type { Carte } from './cartes.ts';
import type { Combinaison } from './combinaisons.ts';
import type { Partie, Resultat } from './partie.ts';
import { carteOfferte, peutPrendre, peutRamasser } from './tour.ts';

export type VueJoueur = {
  id: string; nom: string; score: number; elimine: boolean;
  nbCartes: number; aTalle: boolean;
  /** Le joueur a pris une carte et ne l'a pas encore jetée. */
  carteEnTrop: boolean;
};

export type Vue = {
  limite: number;
  joueurs: VueJoueur[];
  main: Carte[];
  carteDuTour: string | null;
  doitPoser: boolean;
  peutPiocher: boolean;
  peutRamasser: boolean;
  donneur: string;
  /** La carte que le prochain joueur peut ramasser, visible de tous. */
  offre: Carte | null;
  dessusDefausse: Carte | null;
  nbPioche: number;
  table: Combinaison[];
  record: number | null;
  resultat: Resultat | null;
  vainqueur: string | null;
};

export function vuePour(partie: Partie, joueur: string): Vue {
  const m = partie.manche;
  const moi = m.places.find((p) => p.id === joueur);
  const offerte = carteOfferte(m, m.places[m.prochain]!);
  return structuredClone({
    limite: partie.limite,
    joueurs: partie.joueurs.map((j) => {
      const place = m.places.find((p) => p.id === j.id);
      return {
        ...j, nbCartes: place?.main.length ?? 0, aTalle: place?.aTalle ?? false,
        carteEnTrop: !!place && place.carteDuTour !== null,
      };
    }),
    main: moi?.main ?? [],
    carteDuTour: moi?.carteDuTour ?? null,
    doitPoser: moi?.doitPoser ?? false,
    peutPiocher: !!moi && peutPrendre(m, moi),
    peutRamasser: !!moi && peutRamasser(m, moi),
    donneur: partie.donneur,
    offre: m.defausse.find((c) => c.id === offerte) ?? null,
    dessusDefausse: m.defausse.at(-1) ?? null,
    nbPioche: m.pioche.length,
    table: m.table,
    record: m.record,
    resultat: m.resultat,
    vainqueur: partie.vainqueur,
  });
}
