// Les combinaisons : reconnaître un tiercé ou un suivi, compter ses points,
// le compléter, et y récupérer un joker.

import type { Carte, CarteNormale, Couleur } from './cartes.ts';

export type Tierce = { type: 'tierce'; rang: number; cartes: Carte[] };
/** `debut` est le rang de la première carte. L'as vaut 1 avant le 2, et 14 après le roi. */
export type Suivi = { type: 'suivi'; couleur: Couleur; debut: number; cartes: Carte[] };
export type Combinaison = Tierce | Suivi;

const normales = (cartes: readonly Carte[]) => cartes.filter((c): c is CarteNormale => !c.joker);

export const sansJoker = (c: Combinaison): boolean => c.cartes.every((x) => !x.joker);

/** Libre : sans joker, et sans la carte ramassée ce tour-ci à un autre joueur (son id, ou null). */
export const estLibre = (c: Combinaison, ramassee: string | null): boolean =>
  sansJoker(c) && c.cartes.every((x) => x.id !== ramassee);

/** Range les cartes sur les rangs demandés, le joker prenant la place restante ; null si impossible. */
function placer(cartes: readonly Carte[], couleur: Couleur, rangs: readonly number[]): Carte[] | null {
  const reste = [...cartes];
  const places = rangs.map((rang) => {
    const i = reste.findIndex((c) => !c.joker && c.couleur === couleur && c.rang === (rang === 14 ? 1 : rang));
    return i < 0 ? null : reste.splice(i, 1)[0]!;
  });
  // Il ne doit rester que des jokers, un par place vide.
  if (reste.some((c) => !c.joker)) return null;
  return places.map((c) => c ?? reste.pop()!);
}

const suite = (debut: number, longueur: number) => Array.from({ length: longueur }, (_, i) => debut + i);

function lireTierce(cartes: readonly Carte[], max = 4): Tierce | null {
  const n = normales(cartes);
  const rang = n[0]?.rang;
  if (rang === undefined || cartes.length > max || n.some((c) => c.rang !== rang)) return null;
  if (new Set(n.map((c) => c.couleur)).size !== n.length) return null;
  return { type: 'tierce', rang, cartes: [...cartes] };
}

function lireSuivi(cartes: readonly Carte[]): Suivi | null {
  const couleur = normales(cartes)[0]?.couleur;
  if (!couleur) return null;
  let trouve: Suivi | null = null;
  // Du plus haut au plus bas : par défaut, un joker au bout se place donc en haut.
  for (let debut = 15 - cartes.length; debut >= 1; debut--) {
    const rangees = placer(cartes, couleur, suite(debut, cartes.length));
    if (!rangees) continue;
    const s: Suivi = { type: 'suivi', couleur, debut, cartes: rangees };
    // Si le joueur a donné ses cartes dans un ordre valable, on le respecte.
    if (rangees.every((c, i) => c.id === cartes[i]!.id)) return s;
    trouve ??= s;
  }
  return trouve;
}

/** Reconnaît une combinaison, ou rend null si les cartes n'en forment pas une. */
export function lireCombinaison(cartes: readonly Carte[]): Combinaison | null {
  if (cartes.length < 3 || cartes.length - normales(cartes).length > 1) return null;
  return lireTierce(cartes) ?? lireSuivi(cartes);
}

/** Points pour taller. Un joker vaut la carte qu'il remplace. */
export function points(c: Combinaison): number {
  const valeur = (rang: number) => Math.min(rang, 10);
  if (c.type === 'tierce') return c.cartes.length * (c.rang === 1 ? 10 : valeur(c.rang));
  return suite(c.debut, c.cartes.length).reduce((total, rang) => total + valeur(rang), 0);
}

/** Le total d'un tallage, et la part qui vient des combinaisons sans joker (il en faut 71). */
export function compter(combinaisons: readonly Combinaison[]): { total: number; sansJoker: number } {
  const somme = (cs: readonly Combinaison[]) => cs.reduce((n, c) => n + points(c), 0);
  return { total: somme(combinaisons), sansJoker: somme(combinaisons.filter(sansJoker)) };
}

/**
 * Ajoute des cartes sans déplacer celles qui sont déjà posées ; null si impossible.
 * `auDebut` choisit le côté d'un suivi quand les deux sont possibles (cas du joker).
 */
export function completer(c: Combinaison, ajout: readonly Carte[], auDebut = false): Combinaison | null {
  const toutes = [...c.cartes, ...ajout];
  if (!ajout.length || toutes.length - normales(toutes).length > 1) return null;
  if (c.type === 'tierce') {
    // Un joker se pose sur tout tiercé qui n'en a pas, même s'il a déjà ses quatre couleurs.
    const max = ajout.some((x) => x.joker) ? 5 : 4;
    return normales(ajout).every((x) => x.rang === c.rang) ? lireTierce(toutes, max) : null;
  }

  const fin = c.debut + c.cartes.length;
  const repartitions = suite(0, ajout.length + 1); // nombre de cartes mises avant
  if (auDebut) repartitions.reverse();
  for (const avant of repartitions) {
    const debut = c.debut - avant;
    const apres = ajout.length - avant;
    if (debut < 1 || fin + apres - 1 > 14) continue;
    const places = placer(ajout, c.couleur, [...suite(debut, avant), ...suite(fin, apres)]);
    if (places) return { ...c, debut, cartes: [...places.slice(0, avant), ...c.cartes, ...places.slice(avant)] };
  }
  return null;
}

/**
 * Remplace le joker par la carte qu'il représente ; null si ce n'est pas la bonne.
 * Dans un tiercé de 3 cartes, le joker n'a pas de couleur fixe : une carte de plus s'y ajoute.
 * Il ne se reprend qu'avec la quatrième, quand il ne peut plus en représenter qu'une.
 */
export function echangerJoker(c: Combinaison, carte: Carte): { combinaison: Combinaison; joker: Carte } | null {
  const i = c.cartes.findIndex((x) => x.joker);
  const joker = c.cartes[i];
  if (!joker || carte.joker) return null;
  const cartes = c.cartes.with(i, carte);
  if (c.type === 'tierce') {
    const combinaison = carte.rang === c.rang && cartes.length === 4 ? lireTierce(cartes) : null;
    return combinaison && { combinaison, joker };
  }
  const rang = c.debut + i;
  if (carte.couleur !== c.couleur || carte.rang !== (rang === 14 ? 1 : rang)) return null;
  return { combinaison: { ...c, cartes }, joker };
}
