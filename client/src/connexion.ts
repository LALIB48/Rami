// Le lien avec le serveur, qui se rétablit tout seul après une coupure.

import type { MessageClient, MessageServeur } from '../../serveur/src/protocole.ts';
import { adresseSocket, serveurCourant } from './adresse.ts';

/** La place du joueur, gardée par onglet : deux onglets sont donc deux joueurs différents. */
export type Place = { code: string; nom: string; jeton: string };
const CLE = 'rami-place';

export function lirePlace(): Place | null {
  try { return JSON.parse(sessionStorage.getItem(CLE) ?? 'null'); } catch { return null; }
}
export function garderPlace(place: Place | null): void {
  if (place) sessionStorage.setItem(CLE, JSON.stringify(place));
  else sessionStorage.removeItem(CLE);
}

const CLE_COPIE = 'rami-partie';
/** La copie chiffrée de la partie, partagée par tous les onglets et gardée même navigateur fermé. */
export function garderCopie(code: string, sauvegarde: string): void {
  try { localStorage.setItem(CLE_COPIE, JSON.stringify({ code, sauvegarde })); } catch { /* stockage refusé : tant pis */ }
}
export function lireCopie(code: string): string | null {
  try {
    const c = JSON.parse(localStorage.getItem(CLE_COPIE) ?? 'null');
    return c?.code === code.trim().toUpperCase() ? c.sauvegarde : null;
  } catch { return null; }
}

let ws: WebSocket | null = null;

export function connecter(premier: () => MessageClient, recevoir: (m: MessageServeur) => void, etat: (texte: string) => void): void {
  const w = ws = new WebSocket(adresseSocket(serveurCourant()));
  w.onopen = () => { etat(''); w.send(JSON.stringify(premier())); };
  w.onmessage = (e) => { if (w === ws) recevoir(JSON.parse(e.data)); };
  w.onclose = (e) => {
    if (w !== ws) return; // fermée volontairement
    if (e.code === 4000) return etat('Ta place est ouverte dans un autre onglet.');
    etat('Connexion au serveur… S’il dormait, il lui faut environ une minute. La partie est gardée.');
    setTimeout(() => { if (w === ws) connecter(premier, recevoir, etat); }, 1500);
  };
}

export function fermer(): void {
  const w = ws;
  ws = null;
  w?.close();
}

export function envoyer(m: MessageClient): void {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
}

// Un joueur qui réfléchit ou une pause pizza ne doivent pas endormir le serveur (15 min sur Render).
setInterval(() => envoyer({ type: 'present' }), 5 * 60_000);
