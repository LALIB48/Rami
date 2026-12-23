// Ranger une main au mieux : trouver, parmi tous les découpages possibles en tiercés et suivis,
// celui qui vaut le plus. C'est la base de toutes les décisions d'un bot.
//
// Chaque carte de la main est un bit : une main de 15 cartes est un nombre, et un découpage
// se construit carte par carte. On retient le meilleur résultat pour chaque ensemble de cartes
// restantes, ce qui évite de refaire les mêmes calculs.

import { COULEURS, estLibre, lireCombinaison, points, sansJoker, type Carte, type Combinaison } from '../../moteur/src/index.ts';

export type Groupe = {
  combinaison: Combinaison; ids: string[];
  /** Les cartes utilisées, un bit par carte. */
  masque: number;
  libre: boolean; sansJoker: boolean; points: number;
};

/** Toutes les façons de prendre un élément dans chaque liste. */
const produit = (listes: readonly number[][]): number[][] =>
  listes.reduce<number[][]>((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);

/**
 * Tous les groupes faisables avec ces cartes. Les suivis s'arrêtent à 5 cartes :
 * un plus long se découpe toujours en plusieurs de 3 à 5.
 */
export function groupesPossibles(main: readonly Carte[], ramassee: string | null = null): Groupe[] {
  const places = new Map<string, number[]>();
  const jokers: number[] = [];
  main.forEach((c, i) => {
    if (c.joker) return void jokers.push(i);
    const cle = `${c.couleur}${c.rang}`;
    places.set(cle, [...(places.get(cle) ?? []), i]);
  });
  const ou = (couleur: string, rang: number) => places.get(`${couleur}${rang === 14 ? 1 : rang}`) ?? [];
  const groupes: Groupe[] = [];
  const ajouter = (indices: number[]) => {
    const cartes = indices.map((i) => main[i]!);
    const c = lireCombinaison(cartes);
    if (!c) return;
    groupes.push({
      combinaison: c, ids: c.cartes.map((x) => x.id), masque: indices.reduce((m, i) => m | (1 << i), 0),
      libre: estLibre(c, ramassee), sansJoker: sansJoker(c), points: points(c),
    });
  };

  for (let rang = 1; rang <= 13; rang++) {
    const presentes = COULEURS.map((c) => ou(c, rang)).filter((l) => l.length);
    for (let choix = 1; choix < 1 << presentes.length; choix++) {
      const listes = presentes.filter((_, i) => choix & (1 << i));
      if (listes.length < 2) continue;
      for (const p of produit(listes)) {
        if (p.length >= 3) ajouter(p);
        if (p.length <= 3) for (const j of jokers) ajouter([...p, j]);
      }
    }
  }
  for (const couleur of COULEURS) {
    for (let debut = 1; debut <= 12; debut++) {
      for (let taille = 3; taille <= 5 && debut + taille - 1 <= 14; taille++) {
        const listes = Array.from({ length: taille }, (_, k) => ou(couleur, debut + k));
        const vides = listes.filter((l) => !l.length).length;
        if (vides === 0) for (const p of produit(listes)) ajouter(p);
        else if (vides === 1 && jokers.length) for (const p of produit(listes.map((l) => (l.length ? l : jokers)))) ajouter(p);
      }
    }
  }
  return groupes;
}

const TIERCE_LIBRE = 1;
const SUIVI_LIBRE = 2;

export type Demande = {
  /** Ce que rapporte un groupe. */
  valeur: (g: Groupe) => number;
  /** Ce que rapporte une carte laissée seule ; -Infinity interdit de la laisser. */
  seule: (i: number) => number;
  /** Exiger un tiercé libre et un suivi libre. */
  libres?: boolean;
};

/** Rend une fonction qui donne le meilleur découpage d'un ensemble de cartes (un masque), ou null s'il n'y en a pas. */
export function rangeur(nb: number, groupes: readonly Groupe[], d: Demande): (masque: number) => { note: number; groupes: Groupe[] } | null {
  // Les groupes classés par leur première carte : c'est toujours elle qu'on place d'abord.
  const parCarte: Groupe[][] = Array.from({ length: nb }, () => []);
  for (const g of groupes) parCarte[31 - Math.clz32(g.masque & -g.masque)]!.push(g);
  const memoire = new Map<number, { note: number; g: Groupe | null }>();
  const attendu = d.libres ? TIERCE_LIBRE | SUIVI_LIBRE : 0;
  const drapeau = (g: Groupe) => (!g.libre || !d.libres ? 0 : g.combinaison.type === 'tierce' ? TIERCE_LIBRE : SUIVI_LIBRE);

  const meilleur = (masque: number, faits: number): number => {
    if (!masque) return faits === attendu ? 0 : -Infinity;
    const cle = masque * 4 + faits;
    const connu = memoire.get(cle);
    if (connu) return connu.note;
    const i = 31 - Math.clz32(masque & -masque);
    let note = d.seule(i);
    if (note > -Infinity) note += meilleur(masque & ~(1 << i), faits);
    let choisi: Groupe | null = null;
    for (const g of parCarte[i]!) {
      if ((g.masque & masque) !== g.masque) continue;
      const n = d.valeur(g) + meilleur(masque & ~g.masque, faits | drapeau(g));
      if (n > note) { note = n; choisi = g; }
    }
    memoire.set(cle, { note, g: choisi });
    return note;
  };

  return (depart) => {
    const note = meilleur(depart, 0);
    if (note === -Infinity) return null;
    const resultat: Groupe[] = [];
    for (let masque = depart, faits = 0; masque;) {
      const { g } = memoire.get(masque * 4 + faits)!;
      if (g) { resultat.push(g); masque &= ~g.masque; faits |= drapeau(g); }
      else masque &= masque - 1; // la première carte reste seule
    }
    return { note, groupes: resultat };
  };
}
