// Ce qu'un joueur a le droit de voir. Le serveur n'enverra jamais autre chose.

import type { Carte } from './cartes.ts';
import type { Combinaison } from './combinaisons.ts';
import type { Partie, Resultat } from './partie.ts';
import { carteOfferte, pasEncoreJete, peutPrendre, peutRamasser, vetoPossible, type Veto } from './tour.ts';

export type VueJoueur = {
  id: string; nom: string; score: number; elimine: boolean; attend?: boolean;
  nbCartes: number; aTalle: boolean;
  /** Le joueur a pris une carte et ne l'a pas encore jetée. */
  carteEnTrop: boolean;
  /** Sa défausse, la carte la plus récente à la fin. */
  defausse: Carte[];
};

export type Vue = {
  limite: number;
  joueurs: VueJoueur[];
  main: Carte[];
  carteDuTour: string | null;
  doitPoser: boolean;
  peutPiocher: boolean;
  peutRamasser: boolean;
  /** Vrai si la carte à ramasser est celle du donneur : on peut la garder en main. */
  offreDuDonneur: boolean;
  /** Ids des joueurs qui doivent encore jeter avant que je puisse finir. */
  avantMoi: string[];
  /** La raison pour laquelle je peux refuser ma main et faire redistribuer, ou null. */
  veto: Veto | null;
  donneur: string;
  /** La carte que le prochain joueur peut ramasser, visible de tous. */
  offre: Carte | null;
  /** Id du joueur que tout le monde attend : pour prendre la prochaine carte, ou pour lancer la manche. */
  prochain: string;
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
        defausse: place?.defausse ?? [],
      };
    }),
    main: moi?.main ?? [],
    carteDuTour: moi?.carteDuTour ?? null,
    doitPoser: moi?.doitPoser ?? false,
    peutPiocher: !!moi && peutPrendre(m, moi),
    peutRamasser: !!moi && peutRamasser(m, moi),
    offreDuDonneur: !!moi && moi.prises === 0 && peutRamasser(m, moi),
    avantMoi: moi && moi.carteDuTour !== null ? pasEncoreJete(m, moi).map((p) => p.id) : [],
    veto: moi ? vetoPossible(m, moi) : null,
    donneur: partie.donneur,
    offre: m.places.flatMap((p) => p.defausse).find((c) => c.id === offerte) ?? null,
    prochain: m.places[m.attendDonneur ? 0 : m.prochain]!.id,
    nbPioche: m.pioche.length,
    table: m.table,
    record: m.record,
    resultat: m.resultat,
    vainqueur: partie.vainqueur,
  });
}
