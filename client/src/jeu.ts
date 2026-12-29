// L'état de la page, et ce que fait chaque action. Aucun dessin ici.

import {
  completer, echangerJoker, estLibre, lireCombinaison, type Carte, type Combinaison, type Coup, type Vue,
} from '../../moteur/src/index.ts';
import type { MessageServeur } from '../../serveur/src/protocole.ts';
import { envoyer } from './connexion.ts';
import { Raccourcis, type Action } from './raccourcis.ts';
import { Rangement } from './rangement.ts';
import { modeMobile } from './mobile.ts';

export type Etat = Extract<MessageServeur, { type: 'etat' }>;
/** Un endroit de la table où la sélection peut aller. */
export type Cible = { combinaison: number; coup: Coup; cote: string };
export type Panneau = 'raccourcis' | 'salon' | 'defausses' | 'temps';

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
  /** La distribution pour laquelle j'ai choisi de garder ma main malgré un veto possible. */
  mainGardee: -1,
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

export const coup = (c: Coup) => envoyer({ type: 'coup', coup: c });
export const lancer = () => envoyer({ type: 'lancer', limite: Number(jeu.limite) });

/** Propose de rejouer la manche, ou vote oui si un vote est ouvert. */
export function dams(oui = true): void {
  if (!jeu.etat?.vue?.resultat) envoyer({ type: 'dams', oui });
}

/** L'hôte retire un joueur, après confirmation. */
export function exclure(id: string, nom: string): void {
  const suite = jeu.etat?.vue && !jeu.etat.vue.vainqueur ? ' La partie continue sans lui et ses points sont perdus.' : '';
  const bot = jeu.etat?.membres.find((m) => m.id === id)?.bot;
  if (bot && !jeu.etat?.vue) return envoyer({ type: 'exclure', id }); // avant la partie, un bot part sans question
  if (confirm(`Retirer ${nom} ?${suite}`)) envoyer({ type: 'exclure', id });
}

export const carteDe = (id: string) => jeu.etat?.vue?.main.find((c) => c.id === id);
export const cartesDe = (ids: readonly string[]) => ids.map(carteDe).filter((c): c is Carte => !!c);

/** Les groupes de la main qui forment une vraie combinaison. */
export const combinaisons = () => jeu.rangement.groupes
  .map((ids) => ({ ids, c: lireCombinaison(cartesDe(ids)) }))
  .filter((g): g is { ids: string[]; c: Combinaison } => !!g.c);

const rang = { pique: 0, coeur: 1, trefle: 2, carreau: 3 };
const trierPar = (cle: (c: Carte) => number) =>
  jeu.rangement.trier((a, b) => cle(carteDe(a)!) - cle(carteDe(b)!));

/**
 * Ce que « Taller / poser » enverrait : ce qui est sélectionné, sinon tous les groupes valables.
 * Une carte seule sélectionnée (celle qu'on vient de piocher) ne compte pas comme un choix.
 * `erreur` : des cartes choisies ne forment rien.
 */
export function aPoser(): { ids: string[][]; combinaisons: Combinaison[]; choisi: boolean; erreur: boolean } {
  const tous = combinaisons();
  const { selection } = jeu.rangement;
  const entiers = tous.filter((g) => g.ids.every((id) => selection.includes(id)));
  const reste = selection.filter((id) => !entiers.some((g) => g.ids.includes(id)));
  const seul = lireCombinaison(cartesDe(reste)); // des cartes choisies une à une, ou une partie d'un groupe
  if (seul) entiers.push({ ids: seul.cartes.map((c) => c.id), c: seul });
  const choisi = entiers.length > 0 || reste.length > 1;
  const pris = choisi ? entiers : tous;
  return { ids: pris.map((g) => g.ids), combinaisons: pris.map((g) => g.c), choisi, erreur: !seul && reste.length > 1 };
}

function poser(v: Vue): void {
  const { ids: groupes, erreur } = aPoser();
  if (erreur) return dire('Dans ta sélection, des cartes ne forment ni un tiercé ni un suivi.');
  if (!groupes.length) return dire('Groupe d’abord tes combinaisons.');
  if (!v.joueurs.find((j) => j.id === jeu.moi)?.aTalle) return coup({ type: 'taller', combinaisons: groupes });
  // La carte ramassée doit partir en premier.
  const presse = (g: string[]) => Number(g.includes(v.carteDuTour ?? ''));
  groupes.sort((a, b) => presse(b) - presse(a));
  for (const cartes of groupes) coup({ type: 'poser', cartes });
}

/**
 * De quoi finir maintenant, ou null. Il faut que tout soit rangé en groupes valables, sauf une carte :
 * celle qu'on jettera. C'est donc le joueur qui voit qu'il peut finir et qui choisit sa dernière carte.
 */
export function pourFinir(v: Vue): { combinaisons: string[][]; carte: string } | null {
  const groupes = combinaisons();
  const seules = v.main.filter((c) => !groupes.some((g) => g.ids.includes(c.id)));
  if (v.resultat || v.carteDuTour === null || v.avantMoi.length || seules.length !== 1) return null;
  const carte = seules[0]!.id;
  if (v.doitPoser && carte === v.carteDuTour) return null; // la carte ramassée doit être posée
  const ramassee = v.doitPoser ? v.carteDuTour : null;
  const libre = (type: Combinaison['type']) => groupes.some((g) => g.c.type === type && estLibre(g.c, ramassee));
  if (!v.joueurs.find((j) => j.id === jeu.moi)?.aTalle && !(libre('tierce') && libre('suivi'))) return null;
  return { combinaisons: groupes.map((g) => g.ids), carte };
}

/** Là où la sélection peut aller sur la table, avec le coup correspondant. */
export function chercherCibles(v: Vue): Cible[] {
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

/**
 * Va sur la table avec la sélection. À la souris, `clic` dit sur quelle combinaison et de quel côté :
 * il n'y a alors plus rien à choisir.
 */
export function completerTable(v: Vue, clic?: { combinaison: number; aGauche: boolean }): void {
  if (!jeu.rangement.selection.length) return dire('Sélectionne d’abord une carte de ta main.');
  const liste = chercherCibles(v).filter((c) => !clic || c.combinaison === clic.combinaison);
  if (!liste.length) return dire('Cette sélection ne va pas ici.');
  if (clic) return coup(liste[clic.aGauche ? 0 : liste.length - 1]!.coup);
  if (liste.length === 1) return coup(liste[0]!.coup);
  jeu.cibles = { liste, i: 0 };
  const t = jeu.raccourcis;
  dire(modeMobile() ? 'Touche une combinaison surlignée pour choisir où poser.' : `Plusieurs places possibles : ${t.nom('gauche')} ${t.nom('droite')} pour choisir, ${t.nom('selectionner')} pour valider.`);
}

const DOUBLE = 320; // ms entre deux Espace pour faire un double appui
let dernierEspace = { id: '', quand: 0 };

/** Un appui sélectionne la carte (ou son groupe) ; deux appuis rapides laissent en chercher d'autres. */
function espace(groupe: boolean): void {
  const r = jeu.rangement;
  const quand = performance.now();
  const id = `${groupe}${r.curseur}`;
  if (r.curseur && id === dernierEspace.id && quand - dernierEspace.quand < DOUBLE) {
    r.poursuivre(groupe);
    dernierEspace = { id: '', quand: 0 };
    return;
  }
  dernierEspace = { id, quand };
  if (groupe) r.selectionnerGroupe();
  else r.selectionner();
}

export function agir(action: Action): void {
  const v = jeu.etat?.vue;
  if (!v) return;
  const { rangement, raccourcis } = jeu;
  if (jeu.panneau && (action === 'annuler' || action === jeu.panneau)) {
    jeu.panneau = null;
    return jeu.dessiner();
  }
  if (action === 'defausses' || action === 'temps') {
    jeu.panneau = action;
    return jeu.dessiner();
  }
  if (action === 'dams') return dams();
  if (action === 'veto') return v.veto ? envoyer({ type: 'veto' }) : dire('Veto : il faut trois doubles et un joker, ou quatre jokers, avant de jouer.');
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
    case 'selectionner': espace(false); break;
    case 'selectionnerGroupe': espace(true); break;
    case 'gauche': rangement.avancer(-1); break;
    case 'droite': rangement.avancer(1); break;
    case 'grouper':
      rangement.grouper((ids) => lireCombinaison(cartesDe(ids))?.cartes.map((c) => c.id) ?? ids);
      if (rangement.choix) dire(modeMobile() ? 'Touche les cartes désirées, puis Valider le groupe.' : `Coche les cartes avec ${raccourcis.nom('selectionner')}, puis appuie encore sur ${raccourcis.nom('grouper')}.`);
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
    case 'finir': {
      const fin = pourFinir(v);
      if (fin) coup({ type: 'finir', ...fin });
      else dire(v.avantMoi.length ? 'D’autres ont pris leur carte avant toi : attends qu’ils aient joué.' : 'Pour finir, groupe toutes tes cartes sauf celle que tu veux jeter.');
      break;
    }
  }
  jeu.dessiner();
}
