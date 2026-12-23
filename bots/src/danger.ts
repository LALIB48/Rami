// Ce qu'un bot risque en jetant une carte : que le joueur suivant s'en serve.
// Il ne raisonne qu'avec ce qui est visible : la table, les défausses et le nombre de cartes de chacun.

import { completer, echangerJoker, type Carte, type CarteNormale, type Vue, type VueJoueur } from '../../moteur/src/index.ts';

const COULEURS = ['pique', 'coeur', 'carreau', 'trefle'] as const;

/** Ce que pèse le danger face à l'intérêt de garder la carte. Réglé en faisant jouer des bots entre eux. */
export const PRUDENCE = { poids: 30, sansTaller: .2, parTour: .045 };

/** Combien d'exemplaires d'une carte peuvent encore arriver, vu ce qui est visible. */
export function restantes(v: Vue, main: readonly Carte[]): (couleur: string, rang: number) => number {
  const vues = new Map<string, number>();
  const visibles = [...main, ...v.table.flatMap((c) => c.cartes), ...v.joueurs.flatMap((j) => j.defausse)];
  for (const c of new Map(visibles.map((x) => [x.id, x])).values()) {
    if (!c.joker) vues.set(`${c.couleur}${c.rang}`, (vues.get(`${c.couleur}${c.rang}`) ?? 0) + 1);
  }
  return (couleur, rang) => (rang < 1 || rang > 14 ? 0 : 2 - (vues.get(`${couleur}${rang === 14 ? 1 : rang}`) ?? 0));
}

/** Ceux qui pourront ramasser la carte que je jette : le suivant, ou toute la table pour la carte du donneur. */
function preneurs(v: Vue, moi: string): VueJoueur[] {
  const assis = v.joueurs.filter((j) => !j.elimine && !j.attend);
  if (carteDuDonneur(v, moi)) return assis.filter((j) => j.id !== moi);
  const suivant = assis[(assis.findIndex((j) => j.id === moi) + 1) % assis.length];
  // S'il a déjà pioché, ou s'il ne lui reste qu'une carte, il ne peut pas ramasser
  return suivant && suivant.id !== moi && !suivant.carteEnTrop && suivant.nbCartes > 1 ? [suivant] : [];
}

/** Vrai si je suis le donneur et que toute la table attend ma première carte. */
const carteDuDonneur = (v: Vue, moi: string) => v.donneur === moi && v.prochain === moi && v.joueurs.every((j) => !j.defausse.length);

/** Le danger de jeter une carte, de 0 (personne n'en voudra) à plus de 1 (un cadeau). */
export function danger(v: Vue, moi: string, main: readonly Carte[]): (c: CarteNormale) => number {
  const reste = restantes(v, main);
  const qui = preneurs(v, moi);
  const duDonneur = carteDuDonneur(v, moi);
  const jokersVus = [...main, ...v.table.flatMap((c) => c.cartes), ...v.joueurs.flatMap((j) => j.defausse)].filter((c) => c.joker).length;
  const inconnues = Math.max(1, v.nbPioche + v.joueurs.reduce((n, j) => n + (j.id === moi ? 0 : j.nbCartes), 0));

  /** La chance que ce joueur ait de quoi faire une combinaison avec la carte. */
  const chance = (c: CarteNormale, j: VueJoueur): number => {
    const part = Math.min(1, j.nbCartes / inconnues);
    // On jette rarement une carte dont on garde les voisines : ce qu'il a jeté lui-même l'intéresse peu
    const a = (couleur: string, rang: number) => reste(couleur, rang) * part
      * (j.defausse.some((d) => !d.joker && d.couleur === couleur && d.rang === (rang === 14 ? 1 : rang)) ? .3 : 1);
    const paires: number[] = [];
    const autres = COULEURS.filter((x) => x !== c.couleur);
    autres.forEach((x, i) => autres.slice(i + 1).forEach((y) => paires.push(a(x, c.rang) * a(y, c.rang))));
    const voisines = new Set<number>();
    for (const r of c.rang === 1 ? [1, 14] : [c.rang]) {
      for (const [x, y] of [[r - 2, r - 1], [r - 1, r + 1], [r + 1, r + 2]] as const) {
        if (x < 1 || y > 14) continue;
        paires.push(a(c.couleur, x) * a(c.couleur, y));
        voisines.add(x).add(y);
      }
    }
    // Avec un joker, une seule voisine lui suffit
    const seules = autres.reduce((n, x) => n + a(x, c.rang), 0) + [...voisines].reduce((n, r) => n + a(c.couleur, r), 0);
    const joker = Math.max(0, 4 - jokersVus) * part;
    return 1 - Math.exp(-paires.reduce((n, p) => n + p, 0) - seules * joker);
  };

  return (c) => {
    let sur = 1; // la chance que personne ne s'en serve
    let cadeau = 0;
    for (const j of qui) {
      if (duDonneur) sur *= 1 - chance(c, j); // elle peut se garder en main : pas besoin de taller
      else if (j.aTalle) {
        if (v.table.some((t) => echangerJoker(t, c))) cadeau = 1.5; // elle lui donne un joker
        else if (v.table.some((t) => completer(t, [c]))) cadeau = 1; // il la pose à coup sûr
        else sur *= 1 - chance(c, j);
        if (j.nbCartes < 5) cadeau *= 1.5; // il est près de finir
      } else {
        // Il ne peut la prendre que pour taller ou finir : de plus en plus probable, surtout avec une grosse carte
        const pret = Math.min(.7, PRUDENCE.sansTaller + PRUDENCE.parTour * j.defausse.length);
        const grosse = c.rang === 1 || c.rang >= 10 ? 1 : .4 + c.rang * .05;
        sur *= 1 - chance(c, j) * pret * grosse;
      }
    }
    return Math.max(cadeau, 1 - sur);
  };
}
