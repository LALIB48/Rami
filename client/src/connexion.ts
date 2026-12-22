// Le lien avec le serveur, qui se rétablit tout seul après une coupure.

import type { MessageClient, MessageServeur } from '../../serveur/src/protocole.ts';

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

let ws: WebSocket | null = null;

export function connecter(premier: () => MessageClient, recevoir: (m: MessageServeur) => void, etat: (texte: string) => void): void {
  const w = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  w.onopen = () => { etat(''); w.send(JSON.stringify(premier())); };
  w.onmessage = (e) => { if (w === ws) recevoir(JSON.parse(e.data)); };
  w.onclose = (e) => {
    if (w !== ws) return; // fermée volontairement
    if (e.code === 4000) return etat('Ta place est ouverte dans un autre onglet.');
    etat('Connexion perdue, nouvel essai…');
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
