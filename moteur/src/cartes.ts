// Les cartes : ce qu'elles sont, et comment on fabrique et mélange le paquet.

export type Couleur = 'pique' | 'coeur' | 'carreau' | 'trefle';

/** `id` est unique : il distingue les deux exemplaires d'une même carte. */
export type CarteNormale = { id: string; joker: false; rang: number; couleur: Couleur };
export type Joker = { id: string; joker: true };
export type Carte = CarteNormale | Joker;

export const COULEURS: readonly Couleur[] = ['pique', 'coeur', 'carreau', 'trefle'];

/** Une source de hasard rend un nombre entre 0 inclus et 1 exclu, comme Math.random. */
export type Hasard = () => number;

/** Les 108 cartes. Exemple d'id : "coeur-12-a" est la première dame de coeur. */
export function creerPaquet(): Carte[] {
  const paquet: Carte[] = [];
  for (const jeu of ['a', 'b']) {
    for (const couleur of COULEURS) {
      for (let rang = 1; rang <= 13; rang++) {
        paquet.push({ id: `${couleur}-${rang}-${jeu}`, joker: false, rang, couleur });
      }
    }
    paquet.push({ id: `joker-1-${jeu}`, joker: true }, { id: `joker-2-${jeu}`, joker: true });
  }
  return paquet;
}

/** Mélange équitable (Fisher-Yates). Rend un nouveau tableau. */
export function melanger(cartes: readonly Carte[], hasard: Hasard): Carte[] {
  const m = [...cartes];
  for (let i = m.length - 1; i > 0; i--) {
    const k = Math.floor(hasard() * (i + 1));
    [m[i], m[k]] = [m[k]!, m[i]!];
  }
  return m;
}
