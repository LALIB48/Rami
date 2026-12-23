// Le cerveau d'un bot. Il reçoit la même vue qu'un joueur humain, et rend le coup qu'il veut jouer.
// Il est appelé après chaque changement : un tour se joue donc en plusieurs coups.

import {
  completer, compter, echangerJoker, SEUIL, type Carte, type CarteNormale, type Coup, type Vue,
} from '../../moteur/src/index.ts';
import { groupesPossibles, rangeur, type Groupe } from './ranger.ts';

const tout = (n: number) => (1 << n) - 1;
const ids = (groupes: readonly Groupe[]) => groupes.map((g) => g.ids);

/** Le coup du bot `moi`, ou null s'il n'a rien à faire ou doit attendre les autres. */
export function decider(v: Vue, moi: string): Coup | null {
  if (v.resultat) return null;
  if (v.peutPiocher) return { type: v.peutRamasser && veutRamasser(v, moi) ? 'ramasser' : 'piocher' };
  if (v.carteDuTour === null) return null;

  const aTalle = !!v.joueurs.find((j) => j.id === moi)?.aTalle;
  const ramassee = v.doitPoser ? v.carteDuTour : null;
  const fin = pourFinir(v.main, ramassee, aTalle);
  if (fin) return v.avantMoi.length ? null : { type: 'finir', ...fin };

  if (aTalle) {
    const coup = poserQuelqueChose(v, v.main, ramassee);
    if (coup) return coup;
  } else {
    const combinaisons = pourTaller(v.main, ramassee, v.record);
    if (combinaisons) return { type: 'taller', combinaisons };
  }
  if (v.doitPoser) return { type: 'rendre' };
  if (v.main.length === 1) return null; // sa dernière carte : il attend de pouvoir finir
  return { type: 'jeter', carte: moinsUtile(v, v.main, aTalle).id };
}

/** Ramasser n'a d'intérêt que si la carte sert tout de suite ; celle du donneur peut se garder. */
function veutRamasser(v: Vue, moi: string): boolean {
  const carte = v.offre!;
  const main = [...v.main, carte];
  const moiVu = v.joueurs.find((j) => j.id === moi)!;
  if (v.offreDuDonneur) return carte.joker || arranger(v, main, moiVu.aTalle)(tout(main.length))!.groupes.some((g) => g.ids.includes(carte.id));
  if (moiVu.aTalle) return poserQuelqueChose(v, main, carte.id) !== null;
  return pourTaller(main, carte.id, v.record) !== null || pourFinir(main, carte.id, false) !== null;
}

// --- Finir et taller ---

/** De quoi finir : tout ranger sauf une carte. Sans avoir tallé, on préfère jeter un joker, qui double les points. */
function pourFinir(main: readonly Carte[], ramassee: string | null, aTalle: boolean): { combinaisons: string[][]; carte: string } | null {
  const chercher = rangeur(main.length, groupesPossibles(main, ramassee), { valeur: () => 1, seule: () => -Infinity, libres: !aTalle });
  const ordre = main.map((c, i) => ({ c, i })).sort((a, b) => Number(b.c.joker) - Number(a.c.joker));
  for (const { c, i } of aTalle ? ordre.reverse() : ordre) {
    if (c.id === ramassee) continue;
    const r = chercher(tout(main.length) & ~(1 << i));
    if (r) return { combinaisons: ids(r.groupes), carte: c.id };
  }
  return null;
}

/** Les combinaisons à taller, ou null si on n'atteint pas la barre. Garde toujours une carte à jeter. */
function pourTaller(main: readonly Carte[], ramassee: string | null, record: number | null): string[][] | null {
  const groupes = groupesPossibles(main, ramassee);
  const seule = (i: number) => (main[i]!.id === ramassee ? -Infinity : 0);
  const assez = (gs: readonly Groupe[]) => {
    const { total, sansJoker } = compter(gs.map((g) => g.combinaison));
    return sansJoker >= SEUIL && total > (record ?? 0);
  };
  // D'abord le plus de points possible ; si les jokers en prennent trop, d'abord les points sans joker.
  for (const valeur of [(g: Groupe) => g.points, (g: Groupe) => (g.sansJoker ? g.points * 1000 : g.points)]) {
    const chercher = rangeur(main.length, groupes, { valeur, seule, libres: true });
    const r = chercher(tout(main.length));
    if (!r || !assez(r.groupes)) continue;
    if (r.groupes.reduce((n, g) => n + g.ids.length, 0) < main.length) return ids(r.groupes);
    for (const [i, c] of main.entries()) { // tout est rangé : il faut quand même garder une carte
      const s = c.id === ramassee ? null : chercher(tout(main.length) & ~(1 << i));
      if (s && assez(s.groupes)) return ids(s.groupes);
    }
  }
  return null;
}

// --- Après avoir tallé ---

/** Un coup qui vide la main : reprendre un joker, poser un groupe, compléter la table. */
function poserQuelqueChose(v: Vue, main: readonly Carte[], ramassee: string | null): Coup | null {
  if (main.length < 2) return null;
  const permise = (c: Carte) => ramassee === null || c.id === ramassee; // elle doit partir en premier

  for (const c of main.filter(permise)) {
    const combinaison = v.table.findIndex((t) => echangerJoker(t, c));
    if (combinaison >= 0) return { type: 'echangerJoker', combinaison, carte: c.id };
  }
  const chercher = rangeur(main.length, groupesPossibles(main, ramassee), {
    valeur: (g) => g.ids.length, seule: (i) => (main[i]!.id === ramassee ? -Infinity : 0),
  });
  const ranges = chercher(tout(main.length))?.groupes ?? [];
  const groupe = ranges.find((g) => g.ids.length < main.length && (ramassee === null || g.ids.includes(ramassee)));
  if (groupe) return { type: 'poser', cartes: groupe.ids };

  // Les jokers en dernier : ils vont presque partout, les autres cartes non.
  for (const c of main.filter(permise).sort((a, b) => Number(a.joker) - Number(b.joker))) {
    const combinaison = v.table.findIndex((t) => completer(t, [c]));
    if (combinaison >= 0) return { type: 'completer', combinaison, cartes: [c.id] };
  }
  return null;
}

// --- Choisir la carte à jeter ---

/** Combien d'exemplaires d'une carte peuvent encore arriver, vu ce qui est visible. */
function restantes(v: Vue, main: readonly Carte[]): (couleur: string, rang: number) => number {
  const vues = new Map<string, number>();
  const visibles = [...main, ...v.table.flatMap((c) => c.cartes), ...v.joueurs.flatMap((j) => j.defausse)];
  for (const c of new Map(visibles.map((x) => [x.id, x])).values()) {
    if (!c.joker) vues.set(`${c.couleur}${c.rang}`, (vues.get(`${c.couleur}${c.rang}`) ?? 0) + 1);
  }
  return (couleur, rang) => (rang < 1 || rang > 14 ? 0 : 2 - (vues.get(`${couleur}${rang === 14 ? 1 : rang}`) ?? 0));
}

/** L'intérêt d'une carte seule : combien de cartes encore à venir en feraient une combinaison. */
function promesse(c: CarteNormale, main: readonly Carte[], reste: ReturnType<typeof restantes>): number {
  let sorties = 0;
  for (const d of main) {
    if (d.joker || d.id === c.id) continue;
    if (d.rang === c.rang && d.couleur !== c.couleur) {
      for (const couleur of ['pique', 'coeur', 'carreau', 'trefle']) {
        if (couleur !== c.couleur && couleur !== d.couleur) sorties += reste(couleur, c.rang);
      }
    } else if (d.couleur === c.couleur && d.rang !== c.rang) {
      // L'as compte aussi après le roi
      for (const [a, b] of [[c.rang, d.rang], [c.rang === 1 ? 14 : c.rang, d.rang === 1 ? 14 : d.rang]] as const) {
        const [bas, haut] = a < b ? [a, b] : [b, a];
        if (haut - bas === 1) sorties += reste(c.couleur, bas - 1) + reste(c.couleur, haut + 1);
        else if (haut - bas === 2) sorties += reste(c.couleur, bas + 1);
        if (c.rang !== 1 && d.rang !== 1) break;
      }
    }
  }
  return Math.min(sorties, 8);
}

/** Le rangeur qui juge une main : cartes placées, puis promesses des cartes seules. */
function arranger(v: Vue, main: readonly Carte[], aTalle: boolean) {
  const reste = restantes(v, main);
  const valeurs = main.map((c) => {
    if (c.joker) return 9;
    const p = promesse(c, main, reste) * .7;
    return aTalle ? p : p + (c.rang === 1 ? 10 : Math.min(c.rang, 10)) * .12; // les grosses cartes aident à atteindre 71
  });
  return rangeur(main.length, groupesPossibles(main), {
    valeur: (g) => {
      const naturelles = g.ids.length - (g.sansJoker ? 0 : 1);
      return naturelles * 10 + (g.sansJoker ? 3 : 1) + (aTalle ? 0 : g.points * .15);
    },
    seule: (i) => valeurs[i]!,
  });
}

/** La carte dont l'absence abîme le moins la main. Jamais un joker, sauf s'il n'y a que ça. */
function moinsUtile(v: Vue, main: readonly Carte[], aTalle: boolean): Carte {
  const juger = arranger(v, main, aTalle);
  let choix = main[0]!;
  let meilleure = -Infinity;
  main.forEach((c, i) => {
    const note = juger(tout(main.length) & ~(1 << i))!.note - (c.joker ? 100 : 0);
    if (note > meilleure) { meilleure = note; choix = c; }
  });
  return choix;
}
