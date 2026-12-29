// Le chat du salon. Il vit hors de #app : la table se redessine à chaque coup,
// et ça effacerait le message qu'on est en train d'écrire.
//
// Comme dans LoL : Entrée ouvre, Entrée envoie et rend la main au jeu.

import type { MessageChat } from '../../serveur/src/protocole.ts';
import { el } from './affichage.ts';
import { envoyer } from './connexion.ts';
import { jeu } from './jeu.ts';
import { modeMobile } from './mobile.ts';

const racine = document.getElementById('chat')!;
const bulles = document.getElementById('bulles')!;

const liste = el('div', { className: 'fil', role: 'log' });
const champ = el('input', { id: 'message-chat', placeholder: 'Ton message', maxLength: 300, autocomplete: 'off' });
// Le titre est visible dans Atelier ; les autres thèmes gardent leur agencement.
const titre = el('h2', { className: 'titre-chat' }, 'Chat');
const fermerBouton = el('button', { type: 'button', className: 'chat-fermer mobile-only', ariaLabel: 'Fermer le chat', onclick: () => fermerChat() }, '×');
const envoyerBouton = el('button', { type: 'button', className: 'chat-envoyer mobile-only', onclick: () => envoyerMessage() }, 'Envoyer');
const panneau = el('section', { className: 'discussion', hidden: true, id: 'discussion-chat' },
  el('header', { className: 'chat-entete' }, titre, fermerBouton), liste,
  el('div', { className: 'chat-compose' }, champ, envoyerBouton));
panneau.setAttribute('aria-label', 'Chat du salon');
const compteur = el('b', {});
const touche = el('kbd', {});
const bouton = el('button', { type: 'button', className: 'ouvrir', onclick: () => (panneau.hidden ? ouvrir(true) : fermerChat()) }, 'Chat', compteur, touche);
bouton.setAttribute('aria-controls', panneau.id);
racine.append(panneau, bouton);

let nonLus = 0;
/** Ouvert avec le bouton, il reste ouvert ; ouvert avec la touche, il se referme après l'envoi. */
let epingle = false;

/** Montre ou cache le chat, selon qu'on est dans un salon, et met à jour le nom de la touche. */
export function actualiserChat(): void {
  racine.hidden = !jeu.etat;
  touche.textContent = jeu.raccourcis.nom('chat');
  compteur.textContent = nonLus ? String(nonLus) : '';
  bouton.setAttribute('aria-label', nonLus ? `Chat, ${nonLus} non lus` : 'Chat');
  bouton.setAttribute('aria-expanded', String(!panneau.hidden));
}

export function ouvrir(garder = false): void {
  epingle ||= garder;
  panneau.hidden = false;
  nonLus = 0;
  actualiserChat();
  liste.scrollTop = liste.scrollHeight;
  if (!modeMobile() || !garder) champ.focus();
}

function fermerChat(): void {
  epingle = false;
  panneau.hidden = true;
  champ.blur();
  bouton.setAttribute('aria-expanded', 'false');
}

function envoyerMessage(): void {
  const texte = champ.value.trim();
  if (texte) envoyer({ type: 'chat', texte });
  champ.value = '';
  if (epingle) champ.blur();
  else fermerChat();
}

champ.addEventListener('keydown', (e) => {
  e.stopPropagation(); // les raccourcis du jeu ne doivent pas réagir à ce qu'on écrit
  if (e.key === 'Escape') return fermerChat();
  if (e.key !== 'Enter' || e.isComposing) return;
  envoyerMessage();
});

export function viderChat(): void {
  liste.replaceChildren();
  bulles.replaceChildren();
  nonLus = 0;
  fermerChat();
}

/** `historique` : tout le fil, à l'arrivée dans le salon. Sinon, un nouveau message. */
export function recevoirChat(messages: readonly MessageChat[], historique: boolean): void {
  if (historique) liste.replaceChildren();
  const enBas = liste.scrollHeight - liste.scrollTop - liste.clientHeight < 40;
  for (const m of messages) {
    const heure = new Date(m.quand).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    liste.append(el('p', { className: m.de === jeu.moi ? 'moi' : '' }, el('strong', {}, m.nom), el('time', {}, heure), el('span', {}, m.texte)));
    if (historique) continue;
    if (panneau.hidden && m.de !== jeu.moi) nonLus++;
    montrerBulle(m);
  }
  while (liste.childElementCount > 200) liste.firstChild!.remove();
  if (enBas || historique) liste.scrollTop = liste.scrollHeight;
  actualiserChat();
}

/** La bulle à côté du joueur qui parle. Une seule à la fois par joueur. */
function montrerBulle(m: MessageChat): void {
  const plaque = document.querySelector<HTMLElement>(`[data-zone="siege:${CSS.escape(m.de)}"]`);
  if (!plaque) return;
  bulles.querySelector(`[data-de="${CSS.escape(m.de)}"]`)?.remove();
  const b = el('p', { className: 'bulle' }, m.texte);
  b.dataset.de = m.de;
  bulles.append(b);
  const p = plaque.getBoundingClientRect();
  const enBas = p.top > innerHeight / 2;
  const gauche = p.left + p.width / 2 - b.offsetWidth / 2;
  b.style.left = `${Math.min(Math.max(gauche, 8), innerWidth - b.offsetWidth - 8)}px`;
  b.style.top = `${enBas ? p.top - b.offsetHeight - 10 : p.bottom + 10}px`;
  b.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
  setTimeout(() => b.remove(), 4000 + m.texte.length * 60);
}
