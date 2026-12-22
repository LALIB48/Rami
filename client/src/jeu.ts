// L'état de la page, et ce que fait chaque action. Aucun dessin ici.

import {
  completer, echangerJoker, lireCombinaison, type Carte, type Combinaison, type Coup, type Vue,
} from '../../moteur/src/index.ts';
import type { MessageServeur } from '../../serveur/src/protocole.ts';
import { envoyer } from './connexion.ts';
import { Raccourcis, type Action } from './raccourcis.ts';
import { Rangement } from './rangement.ts';

export type Etat = Extract<MessageServeur, { type: 'etat' }>;
/** Un endroit de la table où la sélection peut aller. */
export type Cible = { combinaison: number; coup: Coup; cote: string };
export type Panneau = 'raccourcis' | 'salon' | 'defausses';

export const jeu = {
  etat: null as Etat | null,
  moi: '',
  nom: '',
  limite: '1000',
  /** Le rangement de la main, propre à cette page : le serveur ne s'en occupe pas. */
  rangement: new Rangement(),
  raccourcis: new Raccourcis(),
  /** L'action dont on est en train de changer la touche. */
  aChanger: null as Action | null,
  panneau: null as Panneau | null,
  /** Quand la sélection peut aller à plusieurs endroits : les choix, et celui qui est montré. */
  cibles: null as { liste: Cible[]; i: number } | null,
  /** Remplacé par main.ts. */
  dessiner: () => {},
};

const zoneMessage = document.getElementById('message')!;
let effacer = 0;
export function dire(texte: string): void {
  zoneMessage.textContent = texte;
  clearTimeout(effacer);
  if (texte) effacer = window.setTimeout(() => { zoneMessage.textContent = ''; }, 6000);
}
/** Message qui reste affiché, pour l'état de la connexion. */
export function afficher(texte: string): void {
  dire('');
  clearTimeout(effacer);
  zoneMessage.textContent = texte;
}

const coup = (c: Coup) => envoyer({ type: 'coup', coup: c });
export const lancer = () => envoyer({ type: 'lancer', limite: Number(jeu.limite) });

export const carteDe = (id: string) => jeu.etat?.vue?.main.find((c) => c.id === id);
export const cartesDe = (ids: readonly string[]) => ids.map(carteDe).filter((c): c is Carte => !!c);

/** Les groupes de la main qui forment une vraie combinaison. */
export const combinaisons = () => jeu.rangement.groupes
  .map((ids) => ({ ids, c: lireCombinaison(cartesDe(ids)) }))
  .filter((g): g is { ids: string[]; c: Combinaison } => !!g.c);

const rang = { pique: 0, coeur: 1, trefle: 2, carreau: 3 };
const trierPar = (cle: (c: Carte) => number) =>
  jeu.rangement.trier((a, b) => cle(carteDe(a)!) - cle(carteDe(b)!));

/** Taller avec tous les groupes valables. Après avoir tallé : poser le groupe sélectionné, sinon tous. */
function poser(v: Vue): void {
  let groupes = combinaisons().map((g) => g.ids);
  if (!groupes.length) return dire('Groupe d’abord tes combinaisons.');
  if (!v.joueurs.find((j) => j.id === jeu.moi)?.aTalle) return coup({ type: 'taller', combinaisons: groupes });
  const { selection } = jeu.rangement;
  const tenu = groupes.find((g) => g.length === selection.length && g.every((id) => selection.includes(id)));
  if (tenu) groupes = [tenu];
  // La carte ramassée doit partir en premier.
  const presse = (g: string[]) => Number(g.includes(v.carteDuTour ?? ''));
  groupes.sort((a, b) => presse(b) - presse(a));
  for (const cartes of groupes) coup({ type: 'poser', cartes });
}

function chercherCibles(v: Vue): Cible[] {
  const cartes = cartesDe(jeu.rangement.visees());
  const ids = cartes.map((c) => c.id);
  return v.table.flatMap((c, combinaison): Cible[] => {
    if (cartes.length === 1 && echangerJoker(c, cartes[0]!)) {
      return [{ combinaison, coup: { type: 'echangerJoker', combinaison, carte: ids[0]! }, cote: 'Prendre le joker' }];
    }
    const fin = completer(c, cartes);
    if (!fin) return [];
    const debut = completer(c, cartes, true)!;
    const cible = (auDebut: boolean, cote: string): Cible =>
      ({ combinaison, coup: { type: 'completer', combinaison, cartes: ids, auDebut }, cote });
    const deuxCotes = fin.type === 'suivi' && debut.type === 'suivi' && fin.debut !== debut.debut;
    return deuxCotes ? [cible(true, 'À gauche'), cible(false, 'À droite')] : [cible(false, 'Ajouter')];
  });
}

/** Va sur la table avec la sélection ; `combinaison` limite la recherche à celle qu'on a cliquée. */
export function completerTable(v: Vue, combinaison?: number): void {
  if (!jeu.rangement.selection.length) return dire('Sélectionne d’abord une carte de ta main.');
  const liste = chercherCibles(v).filter((c) => combinaison === undefined || c.combinaison === combinaison);
  if (!liste.length) return dire('Cette sélection ne va pas ici.');
  if (liste.length === 1) return coup(liste[0]!.coup);
  jeu.cibles = { liste, i: 0 };
  const t = jeu.raccourcis;
  dire(`Plusieurs places possibles : ${t.nom('gauche')} ${t.nom('droite')} pour choisir, ${t.nom('selectionner')} pour valider.`);
}

const DOUBLE = 320; // ms entre deux Espace pour faire un double appui
let dernierEspace = { id: '', quand: 0 };

function espace(): void {
  const r = jeu.rangement;
  const quand = performance.now();
  if (r.curseur && r.curseur === dernierEspace.id && quand - dernierEspace.quand < DOUBLE) {
    r.poursuivre();
    dernierEspace = { id: '', quand: 0 };
    return;
  }
  dernierEspace = { id: r.curseur ?? '', quand };
  r.selectionner();
}

export function agir(action: Action): void {
  const v = jeu.etat?.vue;
  if (!v) return;
  const { rangement, raccourcis } = jeu;
  if (jeu.panneau && (action === 'annuler' || action === jeu.panneau)) {
    jeu.panneau = null;
    return jeu.dessiner();
  }
  if (action === 'defausses') {
    jeu.panneau = 'defausses';
    return jeu.dessiner();
  }
  if (v.resultat) {
    if (action === 'suite' && !v.vainqueur) envoyer({ type: 'mancheSuivante' });
    return;
  }
  if (jeu.cibles) {
    // Choix d'une place sur la table : les flèches changent de place, Espace valide.
    const { liste, i } = jeu.cibles;
    if (action === 'gauche') jeu.cibles.i = (i + liste.length - 1) % liste.length;
    else if (action === 'droite') jeu.cibles.i = (i + 1) % liste.length;
    else {
      jeu.cibles = null;
      dire('');
      if (action === 'selectionner' || action === 'suite' || action === 'completer') coup(liste[i]!.coup);
    }
    return jeu.dessiner();
  }
  dire('');
  const numero = /^carte(\d+)$/.exec(action)?.[1];
  if (numero) rangement.aller(Number(numero) - 1);
  switch (action) {
    case 'selectionner': espace(); break;
    case 'selectionnerGroupe': rangement.selectionnerGroupe(); break;
    case 'gauche': rangement.avancer(-1); break;
    case 'droite': rangement.avancer(1); break;
    case 'grouper':
      rangement.grouper((ids) => lireCombinaison(cartesDe(ids))?.cartes.map((c) => c.id) ?? ids);
      if (rangement.choix) dire(`Coche les cartes avec ${raccourcis.nom('selectionner')}, puis appuie encore sur ${raccourcis.nom('grouper')}.`);
      break;
    case 'degrouper': rangement.degrouper(); break;
    case 'annuler': rangement.annuler(); break;
    case 'defaire': if (!rangement.defaire()) dire('Aucun rangement à défaire.'); break;
    case 'trierCouleur': trierPar((c) => (c.joker ? 999 : rang[c.couleur] * 20 + c.rang)); break;
    case 'trierValeur': trierPar((c) => (c.joker ? 999 : c.rang * 10 + rang[c.couleur])); break;
    case 'piocher': case 'ramasser': case 'rendre': coup({ type: action }); break;
    case 'jeter':
      if (rangement.selection.length === 1) coup({ type: 'jeter', carte: rangement.selection[0]! });
      else dire('Sélectionne une seule carte à jeter.');
      break;
    case 'poser': poser(v); break;
    case 'completer': completerTable(v); break;
  }
  jeu.dessiner();
}
