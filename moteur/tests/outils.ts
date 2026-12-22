// Aides pour écrire des tests lisibles : "Rp" = roi de pique, "10c" = 10 de coeur, "JK" = joker.
// Couleurs : p pique, c coeur, k carreau, t trèfle.

import { creerPaquet, creerPartie, jouer, type Carte, type Coup, type Hasard, type Partie } from '../src/index.ts';

const RANGS: Record<string, number> = { A: 1, V: 11, D: 12, R: 13 };
const COUL = { p: 'pique', c: 'coeur', k: 'carreau', t: 'trefle' } as const;

/** Hasard reproductible : la même graine donne toujours la même partie. */
export function graine(n: number): Hasard {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sort du paquet les cartes demandées. */
export function prendre(paquet: Carte[], texte: string): Carte[] {
  return texte.split(' ').filter(Boolean).map((mot) => {
    const rang = RANGS[mot.slice(0, -1)] ?? Number(mot.slice(0, -1));
    const couleur = COUL[mot.at(-1) as keyof typeof COUL];
    const i = paquet.findIndex((c) => (c.joker ? mot === 'JK' : c.rang === rang && c.couleur === couleur));
    if (i < 0) throw new Error(`Carte absente du paquet : ${mot}`);
    return paquet.splice(i, 1)[0]!;
  });
}

export const cartes = (texte: string) => prendre(creerPaquet(), texte);

/**
 * Partie dont on choisit les mains : A commence, puis B, C...
 * Pour garder des exemples courts, A part avec 14 cartes et pioche, sans carte de donneur.
 * La vraie distribution est vérifiée dans donneur.test.ts.
 * Les cartes de `pioche` sortent dans l'ordre écrit.
 */
export function table(mains: string[], pioche = '', limite = 1000): Partie {
  const ids = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, mains.length);
  const partie = creerPartie(ids.map((id) => ({ id, nom: id })), limite, () => 0);
  const paquet = creerPaquet();
  const choisies = mains.map((t) => prendre(paquet, t));
  const dessus = prendre(paquet, pioche);
  partie.manche.places.forEach((p, i) => { p.main = choisies[i]!; });
  Object.assign(partie.manche.places[0]!, { prises: 0, carteDuTour: null });
  Object.assign(partie.manche, { prochain: 0, attendDonneur: false });
  partie.manche.pioche = [...paquet, ...dessus.reverse()];
  return partie;
}

/** Enchaîne des coups : [joueur, coup]. */
export const enchainer = (partie: Partie, ...coups: [string, Coup][]) =>
  coups.reduce((p, [qui, coup]) => jouer(p, qui, coup, graine(1)), partie);

/** Les ids des cartes demandées, cherchées dans la main du joueur. */
export function ids(partie: Partie, joueur: string, texte: string): string[] {
  return prendre([...partie.manche.places.find((p) => p.id === joueur)!.main], texte).map((c) => c.id);
}

export const PIOCHER: Coup = { type: 'piocher' };
export const RAMASSER: Coup = { type: 'ramasser' };
export const jeter = (partie: Partie, joueur: string, carte: string): [string, Coup] =>
  [joueur, { type: 'jeter', carte: ids(partie, joueur, carte)[0]! }];
/** taller(p, 'A', 'Rp Rc Rk', '4t 5t 6t') */
export function taller(partie: Partie, joueur: string, ...groupes: string[]): [string, Coup] {
  const tous = ids(partie, joueur, groupes.join(' '));
  return [joueur, { type: 'taller', combinaisons: groupes.map((g) => tous.splice(0, g.split(' ').length)) }];
}
