// La page : accueil, salon, puis table de jeu. À chaque message du serveur, tout est redessiné.

import {
  completer, echangerJoker, estLibre, JOUEURS_MAX, lireCombinaison, points, LIMITE_MAX, LIMITE_MIN,
  type Carte, type Combinaison, type Coup, type Vue,
} from '../../moteur/src/index.ts';
import type { MessageClient, MessageServeur } from '../../serveur/src/protocole.ts';
import { bouton, carte, el } from './affichage.ts';
import { Raccourcis, ACTIONS, NB_CARTES, nommer, type Action } from './raccourcis.ts';
import { Rangement } from './rangement.ts';
import { connecter, envoyer, fermer, garderPlace, lirePlace } from './connexion.ts';

type Etat = Extract<MessageServeur, { type: 'etat' }>;

const app = document.getElementById('app')!;
const zoneMessage = document.getElementById('message')!;

let etat: Etat | null = null;
let moi = '';
let nom = '';
/** Le rangement de la main, propre à cette page : le serveur ne s'en occupe pas. */
let rangement = new Rangement();
let limite = 1000;
const raccourcis = new Raccourcis();
/** L'action dont on est en train de changer la touche. */
let aChanger: Action | null = null;
let reglagesOuverts = false;
let salonOuvert = false;
/** Quand la sélection va à plusieurs endroits de la table : les choix, et celui qui est montré. */
let cibles: { liste: Cible[]; i: number } | null = null;
type Cible = { combinaison: number; coup: Coup; cote: string };

const dire = (texte: string) => { zoneMessage.textContent = texte; };
const coup = (c: Coup) => { dire(''); envoyer({ type: 'coup', coup: c }); };

// --- Entrer dans un salon ---

function entrer(demande: MessageClient): void {
  connecter(() => {
    const place = lirePlace();
    return place ? { type: 'rejoindre', ...place } : demande;
  }, recevoir, dire);
}

function recevoir(m: MessageServeur): void {
  if (m.type === 'bienvenue') {
    moi = m.id;
    garderPlace({ code: m.code, nom, jeton: m.jeton });
    history.replaceState(null, '', `?salon=${m.code}`);
  } else if (m.type === 'erreur') {
    dire(m.message);
    if (m.fatal) quitter(m.message);
  } else {
    if (m.donne !== etat?.donne) rangement = new Rangement();
    etat = m;
    cibles = null; // la table a pu changer
    rangement.synchroniser(m.vue?.main.map((c) => c.id) ?? [], m.vue?.carteDuTour ?? null);
    dessiner();
  }
}

function quitter(message = ''): void {
  fermer();
  garderPlace(null);
  etat = null;
  dessiner();
  dire(message);
}

// --- Écrans ---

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
addEventListener('pointerup', finGeste);
addEventListener('pointercancel', () => { if (!glisse) finGeste(); });
// Souris relâchée hors de la fenêtre : on s'en rend compte à son retour.
addEventListener('pointermove', (e) => { if (geste && !glisse && !e.buttons) finGeste(); });
addEventListener('dragend', () => { glisse = false; finGeste(); });

function dessiner(): void {
  enAttente = geste;
  if (geste) return;
  if (!etat) app.replaceChildren(...accueil());
  else if (!etat.vue) app.replaceChildren(...salon(etat));
  else app.replaceChildren(...table(etat, etat.vue));
}

function accueil(): Node[] {
  const pseudo = el('input', { value: nom, placeholder: 'Ton pseudo', maxLength: 20, id: 'pseudo' });
  const code = el('input', { value: new URLSearchParams(location.search).get('salon') ?? '', placeholder: 'Code du salon', size: 12, id: 'code' });
  const aller = (demande: () => MessageClient) => () => {
    nom = pseudo.value.trim();
    if (!nom) { dire('Choisis un pseudo.'); return pseudo.focus(); }
    entrer(demande());
  };
  const rejoindre = aller(() => ({ type: 'rejoindre', code: code.value, nom, jeton: null }));
  const creer = aller(() => ({ type: 'creer', nom }));
  const invite = !!code.value;
  pseudo.onkeydown = code.onkeydown = (e) => { if (e.key === 'Enter') (code.value ? rejoindre : creer)(); };
  return [
    el('h1', {}, 'Rami tallage'),
    el('div', { className: 'ligne' }, pseudo),
    el('div', { className: 'ligne' }, code, bouton('Rejoindre', rejoindre, true, invite ? 'principal' : '')),
    el('div', { className: 'ligne' }, bouton('Créer un salon', creer, true, invite ? '' : 'principal')),
  ];
}

function invitation(): Node {
  const lien = el('input', { value: location.href, readOnly: true, size: 40, onclick: () => lien.select() });
  return el('div', { className: 'ligne' }, 'Lien à envoyer :', lien, bouton('Copier', () => {
    navigator.clipboard?.writeText(lien.value).then(() => dire('Lien copié.'), () => lien.select());
    if (!navigator.clipboard) lien.select();
  }));
}

function champLimite(): HTMLElement {
  return el('label', {}, 'Éliminé à ', el('input', {
    id: 'limite', type: 'number', min: String(LIMITE_MIN), max: String(LIMITE_MAX), value: String(limite),
    oninput: (e) => { limite = Number((e.target as HTMLInputElement).value); },
  }), ' points ');
}

const lancer = () => envoyer({ type: 'lancer', limite });

function salon(e: Etat): Node[] {
  const presents = e.membres.filter((m) => m.connecte).length;
  return [
    el('h1', {}, `Salon ${e.code}`),
    invitation(),
    el('h2', {}, `Joueurs (${presents} sur ${JOUEURS_MAX})`),
    el('div', { className: 'ligne' }, ...e.membres.map((m) =>
      el('span', { className: `joueur ${m.connecte ? '' : 'absent'}` }, m.nom, m.id === e.hote && ' (hôte)'))),
    el('div', { className: 'ligne' }, ...(e.hote === moi
      ? [champLimite(), bouton('Lancer la partie', lancer, presents >= 2, 'principal')]
      : ["L'hôte va lancer la partie."])),
    bouton('Quitter', () => quitter()),
  ];
}

// --- La partie : ce que font les actions ---

const carteDe = (id: string) => etat?.vue?.main.find((c) => c.id === id);
const cartesDe = (ids: readonly string[]) => ids.map(carteDe).filter((c): c is Carte => !!c);
const rang = { pique: 0, coeur: 1, trefle: 2, carreau: 3 };
const trierPar = (cle: (c: Carte) => number) =>
  rangement.trier((a, b) => cle(carteDe(a)!) - cle(carteDe(b)!));

/** Les groupes de la main qui forment une vraie combinaison. */
const combinaisons = () => rangement.groupes
  .map((ids) => ({ ids, c: lireCombinaison(cartesDe(ids)) }))
  .filter((g): g is { ids: string[]; c: Combinaison } => !!g.c);

/** Taller avec tous les groupes valables, ou les poser si on a déjà tallé. */
function poser(v: Vue): void {
  const groupes = combinaisons().map((g) => g.ids);
  if (!groupes.length) return dire('Groupe d’abord tes combinaisons.');
  if (!v.joueurs.find((j) => j.id === moi)?.aTalle) return coup({ type: 'taller', combinaisons: groupes });
  // La carte ramassée doit partir en premier.
  groupes.sort((a, b) => Number(b.includes(v.carteDuTour ?? '')) - Number(a.includes(v.carteDuTour ?? '')));
  for (const cartes of groupes) coup({ type: 'poser', cartes });
}

/** Tous les endroits de la table où la sélection peut aller. */
function chercherCibles(v: Vue): Cible[] {
  const cartes = cartesDe(rangement.selection());
  const ids = cartes.map((c) => c.id);
  return v.table.flatMap((c, combinaison): Cible[] => {
    if (cartes.length === 1 && echangerJoker(c, cartes[0]!)) {
      return [{ combinaison, coup: { type: 'echangerJoker', combinaison, carte: ids[0]! }, cote: 'Prendre le joker' }];
    }
    const fin = completer(c, cartes);
    if (!fin) return [];
    const debut = completer(c, cartes, true)!;
    const deuxCotes = fin.type === 'suivi' && debut.type === 'suivi' && fin.debut !== debut.debut;
    const cible = (auDebut: boolean, cote: string): Cible =>
      ({ combinaison, coup: { type: 'completer', combinaison, cartes: ids, auDebut }, cote });
    return deuxCotes ? [cible(true, 'À gauche'), cible(false, 'À droite')] : [cible(false, 'Ajouter')];
  });
}

function completerTable(v: Vue, combinaison?: number): void {
  if (!rangement.tenue) return dire('Sélectionne d’abord une carte de ta main.');
  const liste = chercherCibles(v).filter((c) => combinaison === undefined || c.combinaison === combinaison);
  if (!liste.length) return dire('Cette sélection ne va pas ici.');
  if (liste.length === 1) return coup(liste[0]!.coup);
  cibles = { liste, i: 0 };
  dire(`Plusieurs places possibles : ${raccourcis.nom('gauche')} ${raccourcis.nom('droite')} pour choisir, ${raccourcis.nom('selectionner')} pour valider.`);
}

function agir(action: Action): void {
  const v = etat?.vue;
  if (!v) return;
  if (v.resultat) {
    if (action === 'suite' && !v.vainqueur) envoyer({ type: 'mancheSuivante' });
    return;
  }
  if (cibles) {
    // Choix d'une place sur la table : les flèches changent de place, Espace valide.
    const n = cibles.liste.length;
    if (action === 'gauche') cibles.i = (cibles.i + n - 1) % n;
    else if (action === 'droite') cibles.i = (cibles.i + 1) % n;
    else {
      const choisie = cibles.liste[cibles.i]!;
      cibles = null;
      dire('');
      if (action === 'selectionner' || action === 'suite' || action === 'completer') coup(choisie.coup);
    }
    return dessiner();
  }
  dire('');
  const numero = /^carte(\d+)$/.exec(action)?.[1];
  if (numero) rangement.aller(Number(numero) - 1);
  switch (action) {
    case 'selectionner': rangement.selectionner(); break;
    case 'gauche': rangement.avancer(-1); break;
    case 'droite': rangement.avancer(1); break;
    case 'grouper':
      rangement.grouper((ids) => lireCombinaison(cartesDe(ids))?.cartes.map((c) => c.id) ?? ids);
      if (rangement.choix) dire(`Coche les cartes avec ${raccourcis.nom('selectionner')}, puis appuie encore sur ${raccourcis.nom('grouper')}.`);
      break;
    case 'degrouper': rangement.degrouper(); break;
    case 'annuler': rangement.annuler(); break;
    case 'trierCouleur': trierPar((c) => (c.joker ? 999 : rang[c.couleur] * 20 + c.rang)); break;
    case 'trierValeur': trierPar((c) => (c.joker ? 999 : c.rang * 10 + rang[c.couleur])); break;
    case 'piocher': case 'ramasser': case 'rendre': coup({ type: action }); break;
    case 'jeter':
      if (rangement.tenue) coup({ type: 'jeter', carte: rangement.tenue });
      else dire('Sélectionne d’abord la carte à jeter.');
      break;
    case 'poser': poser(v); break;
    case 'completer': completerTable(v); break;
  }
  dessiner();
}

addEventListener('keydown', (e) => {
  if (aChanger) {
    e.preventDefault();
    raccourcis.changer(aChanger, { code: e.code, nom: nommer(e.code, e.key) });
    aChanger = null;
    return dessiner();
  }
  const cible = e.target as HTMLElement;
  if (e.ctrlKey || e.metaKey || e.altKey || cible.tagName === 'INPUT') return;
  // Quelqu'un qui navigue avec Tab doit pouvoir activer un bouton normalement.
  if (cible.matches('button:focus-visible, summary:focus-visible') && (e.code === 'Space' || e.code === 'Enter')) return;
  const action = raccourcis.action(e.code);
  if (!action || !etat?.vue) return;
  e.preventDefault();
  if (!e.repeat || action === 'gauche' || action === 'droite') agir(action);
});

function table(e: Etat, v: Vue): Node[] {
  const connecte = (id: string) => !!e.membres.find((m) => m.id === id)?.connecte;
  const moiVue = v.joueurs.find((j) => j.id === moi);
  const ramassee = v.doitPoser ? v.carteDuTour : null;
  const enJeu = v.carteDuTour !== null && !v.resultat;
  /** Un bouton qui fait la même chose qu'un raccourci, et qui l'affiche. */
  const action = (a: Action, texte: string, actif = true, classe = '') =>
    bouton(texte, () => agir(a), actif, classe, raccourcis.nom(a));

  const joueurs = v.joueurs.map((j) => el('div', {
    className: `joueur ${j.carteEnTrop && !v.resultat ? 'doit' : ''} ${j.elimine ? 'elimine' : ''} ${connecte(j.id) ? '' : 'absent'}`,
  }, el('strong', {}, j.nom, j.id === moi && ' (toi)'),
  el('small', {}, `${j.score} / ${v.limite} points`),
  el('small', {}, j.elimine ? 'éliminé'
    : `${j.nbCartes} cartes${j.id === v.donneur ? ', donneur' : ''}${j.aTalle ? ', a tallé' : ''}${connecte(j.id) ? '' : ', déconnecté'}`)));

  const dessus = v.offre ?? v.dessusDefausse;
  const piles = el('div', { className: 'ligne' },
    el('div', { className: 'pile' }, el('span', { className: 'carte dos' }, String(v.nbPioche)),
      action('piocher', 'Piocher', v.peutPiocher, 'principal')),
    el('div', { className: 'pile' }, dessus ? carte(dessus) : el('span', { className: 'carte' }),
      action('ramasser', 'Ramasser', v.peutRamasser)),
    v.doitPoser && action('rendre', 'Rendre la carte'));

  const visee = cibles?.liste[cibles.i];
  const posees = v.table.map((c, i) => {
    const b = el('button', { type: 'button', className: `combi ${visee?.combinaison === i ? 'visee' : ''}` },
      el('span', {}, ...c.cartes.map((x) => carte(x))), visee?.combinaison === i && visee.cote);
    b.onclick = () => {
      if (cibles && visee?.combinaison === i) return agir('selectionner');
      dire('');
      cibles = null;
      completerTable(v, i);
      dessiner();
    };
    return b;
  });

  // La main, bloc par bloc : un groupe est entouré, avec ce qu'il vaut.
  const dessinerCarte = (id: string) => {
    const n = rangement.ordre.indexOf(id);
    const b = carte(carteDe(id)!, () => { rangement.selectionner(id); dessiner(); }, [
      rangement.tenue === id || rangement.choix?.has(id) ? 'choisie' : '',
      rangement.curseur === id ? 'curseur' : '', id === v.carteDuTour ? 'nouvelle' : ''].join(' '));
    b.setAttribute('aria-pressed', String(rangement.tenue === id || !!rangement.choix?.has(id)));
    if (n < NB_CARTES) b.append(el('kbd', {}, raccourcis.nom(`carte${n + 1}`)));
    b.draggable = true;
    b.ondragstart = (ev) => { glisse = true; ev.dataTransfer?.setData('text/plain', id); };
    b.ondragover = (ev) => ev.preventDefault();
    b.ondrop = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      rangement.glisser(ev.dataTransfer?.getData('text/plain') ?? '', id);
      dessiner();
    };
    return b;
  };
  const main = el('div', { className: 'ligne', id: 'main' }, ...rangement.blocs().map((ids) => {
    if (ids.length === 1) return dessinerCarte(ids[0]!);
    const c = lireCombinaison(cartesDe(ids));
    return el('div', { className: `combi ${c ? 'valable' : ''}` }, el('span', {}, ...ids.map(dessinerCarte)),
      c ? `${c.type === 'tierce' ? 'tiercé' : 'suivi'}${estLibre(c, ramassee) ? ' libre' : ''}, ${points(c)}` : 'groupe');
  }));
  main.ondragover = (ev) => ev.preventDefault();
  main.ondrop = (ev) => { // lâchée à côté des cartes : à la fin
    ev.preventDefault();
    rangement.glisser(ev.dataTransfer?.getData('text/plain') ?? '', null);
    dessiner();
  };

  const prets = combinaisons();
  const total = prets.reduce((n, g) => n + points(g.c), 0);
  const seuil = v.record === null ? 'il faut au moins 71' : `il faut plus de ${v.record}`;
  const aTalle = !!moiVue?.aTalle;
  return [
    el('div', { className: 'ligne' }, ...joueurs),
    v.resultat ? fin(e, v) : piles,
    el('h2', {}, 'Table'),
    el('div', { className: 'ligne' }, ...(posees.length ? posees : ['Personne n’a tallé.'])),
    ...(v.main.length ? [
      el('h2', {}, aTalle ? 'Ta main' : `Ta main : ${total} points groupés (${seuil})`),
      main,
      el('div', { className: 'ligne' },
        action('jeter', 'Jeter', enJeu && !v.doitPoser && !!rangement.tenue, 'principal'),
        action('poser', aTalle ? 'Poser' : 'Taller', enJeu && prets.length > 0, 'principal'),
        aTalle && action('completer', 'Compléter', enJeu && !!rangement.tenue),
        action('grouper', rangement.choix ? 'Valider le groupe' : 'Grouper'),
        action('degrouper', 'Dégrouper', !!rangement.groupeDe(rangement.curseur)),
        (rangement.choix || rangement.tenue || cibles) && action('annuler', 'Annuler'),
        action('trierCouleur', 'Trier par couleur'),
        action('trierValeur', 'Trier par valeur')),
    ] : []),
    reglages(),
    el('details', { open: salonOuvert, ontoggle: (ev) => { salonOuvert = (ev.target as HTMLDetailsElement).open; } },
      el('summary', {}, `Salon ${e.code}`), invitation(),
      e.hote === moi && !v.vainqueur && el('div', { className: 'ligne' }, champLimite(), bouton('Tout recommencer', () => {
        if (confirm('Abandonner la partie en cours et en lancer une nouvelle ?')) lancer();
      })),
      bouton('Quitter', () => quitter())),
  ];
}

function reglages(): HTMLElement {
  return el('details', { open: reglagesOuverts, ontoggle: (ev) => { reglagesOuverts = (ev.target as HTMLDetailsElement).open; } },
    el('summary', {}, 'Raccourcis clavier'),
    el('p', {}, 'Clique sur une touche, puis appuie sur la nouvelle. Si elle sert déjà, les deux actions échangent leurs touches.'),
    el('div', { className: 'touches' }, ...ACTIONS.map(([a, nom]) => el('div', {}, nom,
      bouton(aChanger === a ? 'Appuie…' : raccourcis.nom(a), () => { aChanger = aChanger === a ? null : a; dessiner(); }, true, aChanger === a ? 'principal' : '')))),
    bouton('Remettre les touches de départ', () => { aChanger = null; raccourcis.reinitialiser(); dessiner(); }));
}

function fin(e: Etat, v: Vue): HTMLElement {
  const r = v.resultat!;
  const nomDe = (id: string | null) => v.joueurs.find((j) => j.id === id)?.nom ?? '';
  return el('div', {},
    el('h2', {}, v.vainqueur ? `${nomDe(v.vainqueur)} gagne la partie !`
      : r.gagnant ? `${nomDe(r.gagnant)} a fini la manche${r.double ? ' avec un joker : points doublés' : ''}` : 'Manche nulle : plus de cartes'),
    el('table', {}, ...v.joueurs.filter((j) => j.id in r.points).map((j) =>
      el('tr', {}, el('td', {}, j.nom), el('td', {}, `+${r.points[j.id]}`), el('td', {}, `${j.score} points`), el('td', {}, j.elimine && 'éliminé')))),
    el('div', { className: 'ligne' }, v.vainqueur
      ? e.hote === moi ? bouton('Nouvelle partie', lancer, true, 'principal') : "L'hôte peut lancer une nouvelle partie."
      : v.joueurs.some((j) => j.id === moi) && bouton('Manche suivante', () => agir('suite'), true, 'principal', raccourcis.nom('suite'))));
}

// --- Démarrage : après un rechargement, on reprend sa place ---

const place = lirePlace();
const codeLien = new URLSearchParams(location.search).get('salon');
if (place && (!codeLien || codeLien === place.code)) {
  nom = place.nom;
  entrer({ type: 'rejoindre', ...place });
} else {
  garderPlace(null);
  dessiner();
}
