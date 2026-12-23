// L'état d'une partie, sa création et le passage d'une manche à l'autre.

import { creerPaquet, melanger, type Carte, type Hasard } from './cartes.ts';
import type { Combinaison } from './combinaisons.ts';
import { ErreurRegle } from './erreur.ts';

export const LIMITE_MIN = 51;
export const LIMITE_MAX = 2_147_483_647;
export const JOUEURS_MAX = 6;
export const CARTES_EN_MAIN = 14;

export type Joueur = {
  id: string; nom: string; score: number; elimine: boolean;
  /** Arrivé en cours de partie : il jouera à partir de la prochaine manche. */
  attend?: boolean;
};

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
  /** Vrai tant que le donneur n'a pas jeté sa première carte : personne ne peut piocher avant. */
  attendDonneur: boolean;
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
    places, pioche: paquet, derniereJetee: null, table: [], prochain: 1, attendDonneur: true,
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

/** Le plus haut score parmi ceux qui sont encore en jeu : c'est ce que reçoit un nouvel arrivant. */
const pireScore = (joueurs: readonly Joueur[]) =>
  Math.max(...joueurs.filter((j) => !j.elimine && !j.attend).map((j) => j.score));

/** Quelqu'un arrive en cours de partie. Il s'assoit en dernier et attend la prochaine manche. */
export function ajouterJoueur(partie: Partie, nouveau: { id: string; nom: string }): Partie {
  if (partie.vainqueur) throw new ErreurRegle('La partie est finie.');
  if (partie.joueurs.some((j) => j.id === nouveau.id)) throw new ErreurRegle('Ce joueur est déjà là.');
  if (partie.joueurs.length >= JOUEURS_MAX) throw new ErreurRegle('La table est complète.');
  const suite = structuredClone(partie);
  suite.joueurs.push({ id: nouveau.id, nom: nouveau.nom, score: pireScore(partie.joueurs), elimine: false, attend: true });
  return suite;
}

/** Lance la manche suivante : le joueur encore en jeu après le donneur précédent distribue. */
export function mancheSuivante(partie: Partie, hasard: Hasard): Partie {
  if (!partie.manche.resultat) throw new ErreurRegle("La manche n'est pas finie.");
  if (partie.vainqueur) throw new ErreurRegle('La partie est finie.');
  const ids = partie.joueurs.map((j) => j.id);
  return redistribuer(partie, ids.indexOf(partie.donneur) + 1, hasard);
}

/** Annule la manche en cours et redistribue : même donneur, mêmes scores. La manche ne compte pas. */
export function rejouerManche(partie: Partie, hasard: Hasard): Partie {
  if (partie.manche.resultat) throw new ErreurRegle('La manche est déjà finie.');
  const donneur = partie.manche.places[0]!.id;
  return redistribuer(partie, partie.joueurs.findIndex((j) => j.id === donneur), hasard);
}

/** Nouvelle distribution. Le premier joueur encore en jeu à partir du rang `debut` est le donneur. */
function redistribuer(partie: Partie, debut: number, hasard: Hasard): Partie {
  // Les nouveaux entrent en jeu. La manche qu'ils ont attendue a pu faire monter le plus haut score.
  const pire = pireScore(partie.joueurs);
  const joueurs = partie.joueurs.map((j) => (j.attend ? { ...j, score: pire, attend: false } : { ...j }));
  const ids = joueurs.map((j) => j.id);
  const ordre = aPartirDe(ids, debut % ids.length)
    .filter((id) => !joueurs.find((j) => j.id === id)!.elimine);
  return { ...structuredClone(partie), joueurs, donneur: ordre[0]!, manche: distribuer(ordre, hasard) };
}
