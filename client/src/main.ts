// Le point de départ : reçoit les messages du serveur, redessine la page, écoute le clavier et la souris.

import type { Vue } from '../../moteur/src/index.ts';
import type { MessageClient, MessageServeur } from '../../serveur/src/protocole.ts';
import { animer, photographier } from './animations.ts';
import { actualiserChat, ouvrir, recevoirChat, viderChat } from './chat.ts';
import { connecter, fermer, garderCopie, garderPlace, lireCopie, lirePlace } from './connexion.ts';
import { accueil, panneau, salon } from './ecrans.ts';
import { afficher, agir, dire, jeu } from './jeu.ts';
import { lireTouche } from './raccourcis.ts';
import { Rangement } from './rangement.ts';
import { table } from './table.ts';
import { initialiserPixel } from './pixel.ts';
import { initialiserTheme } from './theme.ts';
import { initialiserMobile, modeMobile } from './mobile.ts';

const app = document.getElementById('app')!;
initialiserTheme();
initialiserPixel(app);
initialiserMobile(() => jeu.dessiner());

const CLE_NOM = 'rami-pseudo';

function entrer(demande: MessageClient): void {
  try { localStorage.setItem(CLE_NOM, jeu.nom); } catch { /* tant pis */ }
  // Refait à chaque essai : après une coupure, on reprend sa place avec la copie la plus récente.
  connecter(() => {
    const place = lirePlace();
    const m: MessageClient = place ? { type: 'rejoindre', ...place, sauvegarde: null } : demande;
    return m.type === 'rejoindre' ? { ...m, sauvegarde: lireCopie(m.code) } : m;
  }, recevoir, afficher);
}

function recevoir(m: MessageServeur): void {
  if (m.type === 'bienvenue') {
    jeu.moi = m.id;
    garderPlace({ code: m.code, nom: jeu.nom, jeton: m.jeton });
    history.replaceState(null, '', `?salon=${m.code}`);
  } else if (m.type === 'chat') {
    recevoirChat(m.messages, m.historique);
  } else if (m.type === 'info') {
    dire(m.message);
  } else if (m.type === 'erreur') {
    dire(m.message);
    if (m.fatal) quitter(m.message);
  } else {
    if (m.donne !== jeu.etat?.donne) jeu.rangement = new Rangement();
    const tableAvant = JSON.stringify(jeu.etat?.vue?.table);
    jeu.etat = m;
    garderCopie(m.code, m.sauvegarde);
    if (JSON.stringify(m.vue?.table) !== tableAvant) jeu.cibles = null; // les places ne sont plus les mêmes
    jeu.rangement.synchroniser(m.vue?.main.map((c) => c.id) ?? [], m.vue?.carteDuTour ?? null);
    dessiner();
  }
}

function quitter(message = ''): void {
  fermer();
  garderPlace(null);
  jeu.etat = null;
  jeu.panneau = null;
  viderChat();
  dessiner();
  dire(message);
}

// --- Dessiner ---

/**
 * Redessiner pendant un clic ou un glisser ferait perdre le geste en cours, or les coups
 * des autres arrivent à tout moment. On attend donc que la souris soit relâchée.
 */
let geste = false;
let glisse = false;
let enAttente = false;
const finGeste = () => setTimeout(() => {
  geste = false;
  if (enAttente) dessiner();
});
addEventListener('pointerdown', () => { geste = true; });
addEventListener('dragstart', () => { glisse = true; });
addEventListener('pointerup', finGeste);
addEventListener('pointercancel', () => { if (!glisse) finGeste(); });
addEventListener('dragend', () => { glisse = false; finGeste(); });
// Souris relâchée hors de la fenêtre : on s'en rend compte à son retour.
addEventListener('pointermove', (e) => { if (geste && !glisse && e.pointerType === 'mouse' && !e.buttons) finGeste(); });

/** Ce qui est à l'écran, pour savoir quoi animer. */
let affichee: { vue: Vue; donne: number } | null = null;

function dessiner(): void {
  enAttente = geste;
  if (geste) return;
  const e = jeu.etat;
  const vue = e?.vue ?? null;
  const avant = affichee && photographier(app);
  const champ = document.activeElement?.id; // un champ en cours de saisie garde le curseur
  const defilement = app.querySelector('.panneau')?.scrollTop ?? 0;
  const mainAvant = app.querySelector<HTMLElement>('.main');
  const poseesAvant = app.querySelector<HTMLElement>('.posees');
  const mainGauche = mainAvant?.scrollLeft ?? 0;
  const tableHaut = poseesAvant?.scrollTop ?? 0;
  const tableGauche = poseesAvant?.scrollLeft ?? 0;

  document.body.classList.toggle('en-partie', !!vue);
  actualiserChat();
  if (!e) app.replaceChildren(...accueil(entrer));
  else if (!vue) app.replaceChildren(...salon(e, () => quitter()));
  else {
    const p = panneau(e, vue, () => quitter());
    app.replaceChildren(...table(e, vue), ...(p ? [p] : []));
    if (p) app.querySelector('.panneau')!.scrollTop = defilement;
    if (modeMobile()) {
      const main = app.querySelector<HTMLElement>('.main');
      const posees = app.querySelector<HTMLElement>('.posees');
      if (main) {
        main.scrollLeft = mainGauche;
        const nouvelle = vue.carteDuTour && !affichee?.vue.main.some(c => c.id === vue.carteDuTour);
        if (nouvelle && jeu.rangement.selection.includes(vue.carteDuTour!)) {
          const carte = Array.from(main.querySelectorAll<HTMLElement>('.carte[data-id]')).find(c => c.dataset.id === vue.carteDuTour);
          if (carte) {
            const m = main.getBoundingClientRect(), c = carte.getBoundingClientRect();
            if (c.right > m.right) main.scrollLeft += c.right - m.right + 10;
            if (c.left < m.left) main.scrollLeft -= m.left - c.left + 10;
          }
        }
      }
      if (posees) { posees.scrollTop = tableHaut; posees.scrollLeft = tableGauche; }
    }
    animer(app, avant, affichee?.vue ?? null, vue, jeu.moi, affichee?.donne !== e.donne && !vue.resultat && enTrainDeDistribuer(vue));
  }
  affichee = e && vue ? { vue, donne: e.donne } : null;
  if (champ) document.getElementById(champ)?.focus();
}

/** Vrai juste après une distribution. Après un rechargement en pleine manche, on ne redistribue pas. */
const enTrainDeDistribuer = (v: Vue) => !v.table.length && v.joueurs.every((j) => !j.defausse.length);

jeu.dessiner = dessiner;

// --- Clavier ---

addEventListener('keydown', (e) => {
  if (jeu.aChanger) {
    e.preventDefault();
    const touche = lireTouche(e);
    if (!touche) return;
    jeu.raccourcis.changer(jeu.aChanger, touche);
    jeu.aChanger = null;
    return dessiner();
  }
  const cible = e.target as HTMLElement;
  if (e.altKey || cible.tagName === 'INPUT') return;
  // Quelqu'un qui navigue avec Tab doit pouvoir activer un bouton normalement.
  if (cible.matches('button:focus-visible') && (e.code === 'Space' || e.code === 'Enter')) return;
  const action = jeu.raccourcis.actionTapee(e);
  if (!action || !jeu.etat) return;
  if (action === 'chat') { // aussi dans le salon, avant la partie
    e.preventDefault();
    return ouvrir();
  }
  if (!jeu.etat.vue) return;
  e.preventDefault();
  if (!e.repeat || action === 'gauche' || action === 'droite') agir(action);
});

// --- Démarrage : après un rechargement, on reprend sa place ---

const place = lirePlace();
const codeLien = new URLSearchParams(location.search).get('salon');
if (place && (!codeLien || codeLien === place.code)) {
  jeu.nom = place.nom;
  entrer({ type: 'rejoindre', ...place, sauvegarde: null });
} else {
  try { jeu.nom = localStorage.getItem(CLE_NOM) ?? ''; } catch { /* tant pis */ }
  garderPlace(null);
  dessiner();
}
