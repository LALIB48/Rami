// Les écrans hors de la partie (accueil, salon), et les panneaux qui s'ouvrent par-dessus la table.

import { JOUEURS_MAX, LIMITE_MAX, LIMITE_MIN, type Vue } from '../../moteur/src/index.ts';
import type { MessageClient } from '../../serveur/src/protocole.ts';
import { bouton, carte, duree, el } from './affichage.ts';
import { adresseInvitation, serveurCourant } from './adresse.ts';
import { envoyer } from './connexion.ts';
import { dire, exclure, jeu, lancer, type Etat } from './jeu.ts';
import { ACTIONS } from './raccourcis.ts';
import { choixTheme } from './theme.ts';

export function accueil(entrer: (demande: MessageClient) => void): Node[] {
  const pseudo = el('input', { value: jeu.nom, placeholder: 'Ton pseudo', maxLength: 20, id: 'pseudo' });
  const code = el('input', { value: new URLSearchParams(location.search).get('salon') ?? '', placeholder: 'Code du salon', id: 'code' });
  const aller = (demande: () => MessageClient) => () => {
    jeu.nom = pseudo.value.trim();
    if (!jeu.nom) { dire('Choisis un pseudo.'); return pseudo.focus(); }
    entrer(demande());
  };
  const rejoindre = aller(() => ({ type: 'rejoindre', code: code.value, nom: jeu.nom, jeton: null, sauvegarde: null }));
  const creer = aller(() => ({ type: 'creer', nom: jeu.nom, bots: 0 }));
  const seul = aller(() => ({ type: 'creer', nom: jeu.nom, bots: 3 }));
  const invite = !!code.value;
  pseudo.onkeydown = code.onkeydown = (e) => { if (e.key === 'Enter') (code.value ? rejoindre : creer)(); };
  return [el('section', { className: 'accueil' },
    el('h1', {}, 'Rami tallage'),
    choixTheme(),
    pseudo,
    el('div', { className: 'ligne' }, code, bouton('Rejoindre', rejoindre, true, invite ? 'principal' : '')),
    bouton('Créer un salon', creer, true, invite ? '' : 'principal'),
    bouton('Jouer contre des bots', seul))];
}

function invitation(code: string): Node {
  const lien = el('input', { value: adresseInvitation(serveurCourant(), code), readOnly: true, id: 'lien', onclick: () => lien.select() });
  return el('div', { className: 'ligne' }, lien, bouton('Copier le lien', () => {
    if (navigator.clipboard) navigator.clipboard.writeText(lien.value).then(() => dire('Lien copié.'), () => lien.select());
    else lien.select();
  }));
}

const champLimite = () => el('label', {}, 'Éliminé à ', el('input', {
  id: 'limite', type: 'number', min: String(LIMITE_MIN), max: String(LIMITE_MAX), value: jeu.limite,
  oninput: (e) => { jeu.limite = (e.target as HTMLInputElement).value; },
}), ' points');

export function salon(e: Etat, quitter: () => void): Node[] {
  const presents = e.membres.filter((m) => m.connecte).length;
  return [el('section', { className: 'accueil' },
    el('h1', {}, `Salon ${e.code}`),
    choixTheme(),
    invitation(e.code),
    el('ul', {}, ...e.membres.map((m) => el('li', { className: m.connecte ? '' : 'absent' },
      m.nom, m.id === e.hote ? el('small', {}, 'hôte') : retirer(e, m)))),
    el('div', { className: 'ligne' }, el('p', {}, `${presents} sur ${JOUEURS_MAX} joueurs`), ajouterBot(e)),
    ...(e.hote === jeu.moi
      ? [champLimite(), bouton('Lancer la partie', lancer, presents >= 2, 'principal')]
      : [el('p', {}, "L'hôte va lancer la partie.")]),
    bouton('Quitter', quitter, true, 'discret'))];
}

/** Le bouton de l'hôte pour ajouter un bot, tant qu'il reste une place. */
const ajouterBot = (e: Etat) => e.hote === jeu.moi && e.membres.length < JOUEURS_MAX
  && bouton('Ajouter un bot', () => envoyer({ type: 'ajouterBot' }));

/** Le bouton de l'hôte pour retirer quelqu'un ; rien pour les autres joueurs. */
const retirer = (e: Etat, m: { id: string; nom: string }) =>
  e.hote === jeu.moi && m.id !== jeu.moi && bouton('Retirer', () => exclure(m.id, m.nom));

/** Le panneau ouvert, ou rien. */
export function panneau(e: Etat, v: Vue, quitter: () => void): Node | null {
  if (!jeu.panneau) return null;
  const fermer = () => { jeu.panneau = null; jeu.aChanger = null; jeu.dessiner(); };
  const contenu = { raccourcis: touches, salon: () => reglagesSalon(e, quitter), defausses: () => defausses(v), temps: () => temps(e, v) }[jeu.panneau]();
  const fond = el('div', { className: 'voile' },
    el('section', { className: `panneau ${jeu.panneau}` }, ...contenu, bouton('Fermer', fermer, true, 'principal', jeu.raccourcis.nom('annuler'))));
  fond.onclick = (ev) => { if (ev.target === fond) fermer(); };
  return fond;
}

function touches(): Node[] {
  return [
    el('h2', {}, 'Raccourcis clavier'),
    el('p', {}, 'Clique sur une touche, puis appuie sur la nouvelle. Si elle sert déjà, les deux actions échangent leurs touches.'),
    el('p', {}, `Plusieurs cartes à la fois : Ctrl + clic, ou deux fois ${jeu.raccourcis.nom('selectionner')} sur chaque carte. Les flèches les déplacent ensuite ensemble, et ${jeu.raccourcis.nom('grouper')} les groupe d'un coup.`),
    el('p', {}, `${jeu.raccourcis.nom('defaire')} annule ton dernier rangement (déplacement, groupe, tri), jamais un coup joué. Dans un groupe, déplace une carte seule pour changer l'ordre.`),
    el('p', {}, `Groupe entier : ${jeu.raccourcis.nom('selectionnerGroupe')}, ou clic sur son étiquette.`),
    el('p', {}, `Taller ou poser une partie seulement : sélectionne les groupes voulus (Ctrl + clic sur les étiquettes, ou deux fois ${jeu.raccourcis.nom('selectionnerGroupe')} sur chacun), puis ${jeu.raccourcis.nom('poser')}. Sans sélection, tous tes groupes partent.`),
    el('div', { className: 'touches' }, ...ACTIONS.map(([a, nom]) => el('div', {}, nom,
      bouton(jeu.aChanger === a ? 'Appuie…' : jeu.raccourcis.nom(a), () => {
        jeu.aChanger = jeu.aChanger === a ? null : a;
        jeu.dessiner();
      }, true, jeu.aChanger === a ? 'principal' : '')))),
    bouton('Touches de départ', () => { jeu.aChanger = null; jeu.raccourcis.reinitialiser(); jeu.dessiner(); }),
  ];
}

function reglagesSalon(e: Etat, quitter: () => void): (Node | string)[] {
  return [
    el('h2', {}, `Salon ${e.code}`),
    choixTheme(),
    invitation(e.code),
    el('p', {}, 'On peut arriver en cours de partie : on joue dès la manche suivante, avec le score de celui qui a le plus de points.'),
    el('ul', { className: 'membres' }, ...e.membres.map((m) => el('li', {},
      el('span', {}, m.nom, el('small', {}, [m.id === e.hote && 'hôte', !m.connecte && 'déconnecté'].filter(Boolean).join(', '))),
      retirer(e, m)))),
    ajouterBot(e) || '',
    bouton('Quitter la partie', quitter),
  ];
}

function temps(e: Etat, v: Vue): Node[] {
  const t = e.temps;
  const moyenne = (id: string) => { const x = t.joueurs[id]; return x?.tours ? x.total / x.tours : 0; };
  const joueurs = v.joueurs.filter((j) => t.joueurs[j.id]?.tours).sort((a, b) => moyenne(b.id) - moyenne(a.id));
  const max = Math.max(...joueurs.map((j) => moyenne(j.id)), 1);
  return [
    el('h2', {}, 'Temps de jeu'),
    el('p', {}, `${duree(t.total)} de jeu, ${t.manches} manche${t.manches > 1 ? 's' : ''}. Une pause compte pour 2 minutes au plus.`),
    joueurs.length ? el('table', {},
      el('thead', {}, el('tr', {}, ...['Joueur', 'Par tour', '', 'Plus long', 'Total', 'Tours'].map((x) => el('th', {}, x)))),
      el('tbody', {}, ...joueurs.map((j) => {
        const x = t.joueurs[j.id]!;
        const barre = el('span', { className: 'barre' });
        barre.style.width = `${(moyenne(j.id) / max) * 100}%`;
        return el('tr', {}, el('td', {}, j.nom), el('td', {}, duree(moyenne(j.id))), el('td', {}, barre),
          el('td', {}, duree(x.plusLong)), el('td', {}, duree(x.total)), el('td', {}, String(x.tours)));
      }))) : el('p', {}, 'Personne n’a encore fini un tour.'),
  ];
}

function defausses(v: Vue): Node[] {
  const jouent = v.joueurs.filter((j) => !j.elimine || j.defausse.length);
  return [
    el('h2', {}, 'Défausses'),
    ...jouent.map((j) => el('div', { className: 'etalage' },
      el('h3', {}, j.nom, el('small', {}, j.defausse.length ? 'la plus récente à gauche' : 'rien jeté')),
      el('div', { className: 'ligne' }, ...j.defausse.toReversed().map((c) => {
        const x = carte(c);
        delete x.dataset.id; // une copie : l'animation ne doit suivre que la vraie carte
        return x;
      })))),
  ];
}
