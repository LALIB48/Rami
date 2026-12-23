// Les messages échangés entre la page et le serveur, et la vérification de ce qui arrive.

import type { Coup, Vue } from '../../moteur/src/index.ts';
import type { Chrono } from './chrono.ts';

export type MessageClient =
  /** `bots` : nombre de bots déjà assis, pour jouer seul. */
  | { type: 'creer'; nom: string; bots: number }
  | { type: 'rejoindre'; code: string; nom: string; jeton: string | null; /** Copie de la partie, si le serveur l'a perdue. */ sauvegarde: string | null }
  | { type: 'lancer'; limite: number }
  | { type: 'coup'; coup: Coup }
  | { type: 'mancheSuivante' }
  /** « Dams » : propose de rejouer la manche, ou vote. */
  | { type: 'dams'; oui: boolean }
  /** L'hôte retire un joueur du salon et de la partie. */
  /** Refuse sa main (trois doubles et un joker, ou quatre jokers) : la manche est rejouée. */
  | { type: 'veto' }
  | { type: 'exclure'; id: string }
  | { type: 'chat'; texte: string }
  /** L'hôte ajoute un bot ; pour l'enlever, `exclure`. */
  | { type: 'ajouterBot' }
  /** Envoyé de temps en temps pour qu'un hébergeur gratuit ne s'endorme pas en pleine partie. */
  | { type: 'present' };

export type Membre = { id: string; nom: string; connecte: boolean; bot: boolean };

/** `de` est l'id du joueur, `quand` une date en millisecondes. */
export type MessageChat = { de: string; nom: string; texte: string; quand: number };
export const CHAT_MAX = 300;

export type MessageServeur =
  /** `jeton` est le secret qui permet au joueur de retrouver sa place. */
  | { type: 'bienvenue'; code: string; id: string; jeton: string }
  | { type: 'etat'; code: string; /** Change à chaque distribution. */ donne: number; hote: string | null; membres: Membre[]; vue: Vue | null; temps: Chrono;
    /** Le vote en cours pour rejouer la manche : ids de ceux qui ont dit oui, et de ceux qu'on attend. */
    vote: { oui: string[]; attendus: string[] } | null;
    /** Copie chiffrée du salon, à garder et à rendre en cas de redémarrage du serveur. */ sauvegarde: string }
  /** `historique` : tout le fil, à l'arrivée. Sinon, seulement le nouveau message. */
  | { type: 'chat'; messages: MessageChat[]; historique: boolean }
  /** Une nouvelle à afficher à toute la table. */
  | { type: 'info'; message: string }
  /** `fatal` : l'entrée dans le salon a échoué, il faut revenir à l'accueil. */
  | { type: 'erreur'; message: string; fatal: boolean };

const texte = (x: unknown): x is string => typeof x === 'string' && x.length <= 100;
const textes = (x: unknown): x is string[] => Array.isArray(x) && x.length <= 20 && x.every(texte);
const entier = (x: unknown): x is number => Number.isInteger(x);

function coupValide(c: any): c is Coup {
  switch (c?.type) {
    case 'piocher': case 'ramasser': case 'rendre': return true;
    case 'taller': return Array.isArray(c.combinaisons) && c.combinaisons.length <= 10 && c.combinaisons.every(textes);
    case 'poser': return textes(c.cartes);
    case 'completer': return entier(c.combinaison) && textes(c.cartes) && ['boolean', 'undefined'].includes(typeof c.auDebut);
    case 'echangerJoker': return entier(c.combinaison) && texte(c.carte);
    case 'jeter': return texte(c.carte);
    case 'finir': return texte(c.carte) && Array.isArray(c.combinaisons) && c.combinaisons.length <= 10 && c.combinaisons.every(textes);
    default: return false;
  }
}

/** Rend le message s'il a la bonne forme, sinon null. Rien de ce qui vient du réseau n'est cru sur parole. */
export function lireMessage(brut: string): MessageClient | null {
  let m: any;
  try { m = JSON.parse(brut); } catch { return null; }
  switch (m?.type) {
    case 'creer': return texte(m.nom) && entier(m.bots) && m.bots >= 0 && m.bots <= 5 ? m : null;
    case 'rejoindre': return texte(m.code) && texte(m.nom) && (m.jeton === null || texte(m.jeton))
      && (m.sauvegarde === null || (typeof m.sauvegarde === 'string' && m.sauvegarde.length <= 50_000)) ? m : null;
    case 'lancer': return typeof m.limite === 'number' ? m : null;
    case 'dams': return typeof m.oui === 'boolean' ? m : null;
    case 'exclure': return texte(m.id) ? m : null;
    case 'chat': return typeof m.texte === 'string' && m.texte.length <= CHAT_MAX ? m : null;
    case 'coup': return coupValide(m.coup) ? m : null;
    case 'mancheSuivante': case 'present': case 'ajouterBot': case 'veto': return m;
    default: return null;
  }
}
