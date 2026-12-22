// L'état d'une partie, sa création et le passage d'une manche à l'autre.

import { creerPaquet, melanger, type Carte, type Hasard } from './cartes.ts';
import type { Combinaison } from './combinaisons.ts';
import { ErreurRegle } from './erreur.ts';

export const LIMITE_MIN = 51;
export const LIMITE_MAX = 2_147_483_647;
export const JOUEURS_MAX = 6;
export const CARTES_EN_MAIN = 14;

export type Joueur = { id: string; nom: string; score: number; elimine: boolean };

/** Ce qui concerne un joueur pendant une manche. */
export type Place = {
  id: string;
  main: Carte[];
  /** Les cartes jetées par ce joueur, la plus récente à la fin. */
  defausse: Carte[];
  /** Nombre de tours commencés. 0 = n'a encore rien pris. Le donneur part à 1, avec ses 15 cartes. */
  prises: number;
  /** Id de la carte prise ce tour-ci. null = rien pris, ou déjà jeté. */
  carteDuTour: string | null;
  /** Vrai si la carte du tour a été ramassée et n'est pas encore posée. */
  doitPoser: boolean;
  aTalle: boolean;
  /** Vrai si le joueur a tallé pendant ce tour même (utile pour les points doublés). */
  vientDeTaller: boolean;
};

export type Resultat = {
  /** null si la manche est nulle. */
  gagnant: string | null;
  double: boolean;
  points: Record<string, number>;
};

export type Manche = {
  /** Les joueurs encore en jeu, dans l'ordre de la table. Le premier est le donneur. */
  places: Place[];
  pioche: Carte[];
  /** Id de la dernière carte jetée, tous joueurs confondus. */
  derniereJetee: string | null;
  table: Combinaison[];
  /** Position du seul joueur qui puisse prendre la prochaine carte. */
  prochain: number;
  /** Carte de la défausse que le joueur `prochain` a le droit de ramasser. */
  offre: string | null;
  /** Première carte jetée par le donneur, tant que toute la table peut encore la ramasser. */
  carteDonneur: string | null;
  /** Meilleur total tallé dans la manche. */
  record: number | null;
  resultat: Resultat | null;
};

export type Partie = {
  limite: number;
  joueurs: Joueur[];
  /** Id du joueur qui a distribué la manche en cours, et qui la commence. */
  donneur: string;
  manche: Manche;
  vainqueur: string | null;
};

function distribuer(ids: readonly string[], hasard: Hasard): Manche {
  const paquet = melanger(creerPaquet(), hasard);
  const places: Place[] = ids.map((id) => ({
    id, main: paquet.splice(0, CARTES_EN_MAIN), defausse: [], prises: 0, carteDuTour: null,
    doitPoser: false, aTalle: false, vientDeTaller: false,
  }));
  // Le donneur a une 15e carte : c'est comme s'il avait déjà pioché, il n'a plus qu'à jeter.
  const donneur = places[0]!;
  const quinzieme = paquet.pop()!;
  donneur.main.push(quinzieme);
  donneur.carteDuTour = quinzieme.id;
  donneur.prises = 1;
  return {
    places, pioche: paquet, derniereJetee: null, table: [], prochain: 1,
    offre: null, carteDonneur: null, record: null, resultat: null,
  };
}

/** Les ids donnés, en commençant par celui du rang `i`. */
const aPartirDe = (ids: string[], i: number) => [...ids.slice(i), ...ids.slice(0, i)];

export function creerPartie(joueurs: readonly { id: string; nom: string }[], limite: number, hasard: Hasard): Partie {
  if (joueurs.length < 2 || joueurs.length > JOUEURS_MAX) throw new ErreurRegle(`Il faut entre 2 et ${JOUEURS_MAX} joueurs.`);
  if (new Set(joueurs.map((j) => j.id)).size !== joueurs.length) throw new ErreurRegle('Deux joueurs ont le même identifiant.');
  if (!Number.isInteger(limite) || limite < LIMITE_MIN || limite > LIMITE_MAX) {
    throw new ErreurRegle(`La limite doit être un nombre entier entre ${LIMITE_MIN} et ${LIMITE_MAX}.`);
  }
  const ordre = aPartirDe(joueurs.map((j) => j.id), Math.floor(hasard() * joueurs.length));
  return {
    limite,
    joueurs: joueurs.map(({ id, nom }) => ({ id, nom, score: 0, elimine: false })),
    donneur: ordre[0]!,
    manche: distribuer(ordre, hasard),
    vainqueur: null,
  };
}

/** Lance la manche suivante : le joueur encore en jeu après le donneur précédent distribue. */
export function mancheSuivante(partie: Partie, hasard: Hasard): Partie {
  if (!partie.manche.resultat) throw new ErreurRegle("La manche n'est pas finie.");
  if (partie.vainqueur) throw new ErreurRegle('La partie est finie.');
  const ids = partie.joueurs.map((j) => j.id);
  const ordre = aPartirDe(ids, (ids.indexOf(partie.donneur) + 1) % ids.length)
    .filter((id) => !partie.joueurs.find((j) => j.id === id)!.elimine);
  return { ...structuredClone(partie), donneur: ordre[0]!, manche: distribuer(ordre, hasard) };
}
