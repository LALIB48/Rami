// La table de jeu : les joueurs autour, leurs défausses, la pioche et les combinaisons au milieu, ma main en bas.

import { compter, estLibre, lireCombinaison, points, type Vue, type VueJoueur } from '../../moteur/src/index.ts';
import { bouton, carte, desordre, dos, duree, el } from './affichage.ts';
import { agir, aPoser, carteDe, cartesDe, chercherCibles, completerTable, coup, dams, dire, exclure, jeu, lancer, pourFinir, type Etat, type Panneau } from './jeu.ts';
import { NB_CARTES, type Action } from './raccourcis.ts';
import { installerGestesMain, modeMobile } from './mobile.ts';

/** Où s'assoient les autres, de gauche à droite. Le nombre est en % de la largeur. */
const PLACES: Record<number, ('gauche' | 'droite' | number)[]> = {
  1: [50], 2: [30, 70], 3: ['gauche', 50, 'droite'], 4: ['gauche', 33, 67, 'droite'],
  5: ['gauche', 26, 50, 74, 'droite'], 6: ['gauche', 20, 40, 60, 80, 'droite'],
};
/** Cartes dessinées dans un tas : celles du dessous ne se verraient pas. */
const TAS_VISIBLE = 16;

const action = (a: Action, texte: string, actif = true, classe = '') => {
  const b = bouton(texte, () => agir(a), actif, classe, jeu.raccourcis.nom(a));
  b.dataset.action = a; // identité graphique, indépendante du texte et du raccourci
  return b;
};

export function table(e: Etat, v: Vue): Node[] {
  const i = v.joueurs.findIndex((j) => j.id === jeu.moi);
  const moi = v.joueurs[i];
  // Sens trigonométrique : le joueur suivant est à ma droite, le précédent à ma gauche.
  const autres = [...v.joueurs.slice(i + 1), ...v.joueurs.slice(0, Math.max(i, 0))].reverse();
  const places = PLACES[autres.length]!;
  const ouvrir = (p: Panneau) => () => { jeu.panneau = p; jeu.dessiner(); };
  return [
    el('nav', { className: 'gauche desktop-nav' }, !v.resultat && bouton('Dams', () => agir('dams'), !e.vote, '', jeu.raccourcis.nom('dams')),
      bouton('Temps', ouvrir('temps'), true, '', jeu.raccourcis.nom('temps'))),
    el('nav', { className: 'desktop-nav' }, bouton('Défausses', ouvrir('defausses'), true, '', jeu.raccourcis.nom('defausses')),
      bouton('Touches', ouvrir('raccourcis')), bouton('Salon', ouvrir('salon'))),
    el('nav', { className: 'mobile-nav', ariaLabel: 'Menu de la partie' },
      bouton(`Salon ${e.code}`, ouvrir('salon'), true, 'mobile-salon'),
      el('div', { className: 'mobile-nav-outils' },
        !v.resultat && bouton('Dams', () => agir('dams'), !e.vote),
        bouton('Temps', ouvrir('temps')), bouton('Défausses', ouvrir('defausses')))),
    e.vote ? scrutin(e, e.vote) : v.veto && jeu.mainGardee !== e.donne && proposerVeto(e, v),
    el('div', { className: `tapis ${places.includes('gauche') ? 'cotes' : ''}` },
      el('div', { className: 'sieges' }, ...autres.map((j, k) => siege(e, v, j, places[k]!))),
      centre(v),
      moi && tas(v, moi)),
    el('div', { className: 'devant' },
      moi && plaque(e, v, moi),
      v.resultat ? resultat(e, v) : moi && v.main.length ? maMain(v, moi) : el('p', { className: 'statut' }, moi?.elimine ? 'Tu es éliminé : tu regardes la suite.'
          : moi?.attend ? `Bienvenue ! Tu joues dès la prochaine manche, avec le plus haut score de la table (${moi.score} pour l’instant).` : 'Tu regardes la partie.')),
  ].filter((x): x is HTMLElement => !!x);
}

/** Ma main distribuée me donne droit à un veto : à moi de choisir. */
function proposerVeto(e: Etat, v: Vue): HTMLElement {
  return el('div', { className: 'scrutin', role: 'alertdialog' },
    el('strong', {}, v.veto === 'jokers' ? 'Quatre jokers !' : 'Trois doubles et un joker !'),
    el('span', {}, 'Tu peux mettre un veto et faire rejouer la manche, tant que tu n’as pas joué.'),
    action('veto', 'Veto', true, 'principal'),
    bouton('Garder ma main', () => { jeu.mainGardee = e.donne; jeu.dessiner(); }));
}

/** Le vote « Dams » pour rejouer la manche. */
function scrutin(e: Etat, vote: NonNullable<Etat['vote']>): HTMLElement {
  const noms = (ids: string[]) => ids.map((id) => e.membres.find((m) => m.id === id)?.nom).join(', ');
  return el('div', { className: 'scrutin', role: 'alertdialog' },
    el('strong', {}, 'Dams ! On rejoue la manche ? Les scores ne bougent pas.'),
    el('span', {}, `Oui : ${noms(vote.oui)}. On attend ${noms(vote.attendus)}.`),
    vote.attendus.includes(jeu.moi) && bouton('Oui', () => dams(), true, 'principal', jeu.raccourcis.nom('dams')),
    bouton(vote.attendus.includes(jeu.moi) ? 'Non' : 'Annuler', () => dams(false)));
}

// --- Les joueurs ---

function plaque(e: Etat, v: Vue, j: VueJoueur): HTMLElement {
  const connecte = !!e.membres.find((m) => m.id === j.id)?.connecte;
  const attendu = !v.resultat && v.prochain === j.id;
  const etat = j.elimine ? 'éliminé' : j.attend ? 'prochaine manche' : !connecte ? 'déconnecté' : v.resultat ? ''
    : j.carteEnTrop ? 'doit jeter' : attendu ? 'doit piocher' : '';
  const p = el('div', { className: `plaque ${attendu ? 'attendu' : ''} ${j.elimine || !connecte ? 'absent' : ''}` },
    el('strong', {}, j.id === jeu.moi ? `${j.nom} (toi)` : j.nom, 
      j.id === v.donneur && el('span', { className: 'jeton', title: 'Donneur' }, 'D'),
      j.aTalle && el('span', { className: 'jeton or', title: 'A tallé' }, 'T')),
    el('span', {}, `${j.score} / ${v.limite}`),
    el('small', {}, `${j.nbCartes} carte${j.nbCartes > 1 ? 's' : ''}`),
    el('small', { className: `etat${etat ? '' : ' etat-vide'}` }, etat || '\u00A0')); // ligne stable sur ordinateur
  // Raccourci de l'hôte pour ceux qu'on veut le plus souvent retirer : absents, ou en attente.
  if (e.hote === jeu.moi && j.id !== jeu.moi && (j.attend || !connecte)) {
    const b = bouton('✕', () => exclure(j.id, j.nom), true, 'retirer');
    b.title = `Retirer ${j.nom}`;
    b.setAttribute('aria-label', b.title);
    p.append(b);
  }
  p.dataset.zone = `siege:${j.id}`;
  return p;
}

function siege(e: Etat, v: Vue, j: VueJoueur, place: 'gauche' | 'droite' | number): HTMLElement {
  const s = el('div', { className: `siege ${typeof place === 'number' ? 'haut' : place}` },
    el('div', { className: 'personne' }, plaque(e, v, j),
      el('div', { className: 'eventail', title: `${j.nbCartes} cartes` }, ...Array.from({ length: j.nbCartes }, () => dos()))),
    tas(v, j));
  if (typeof place === 'number') s.style.left = `${place}%`;
  return s;
}

/** La défausse d'un joueur, en pagaille devant lui. */
function tas(v: Vue, j: VueJoueur): HTMLElement {
  const proposee = v.offre && j.defausse.some((c) => c.id === v.offre!.id) ? v.offre.id : null;
  const t = el('div', { className: `tas ${j.id === jeu.moi ? 'mien' : ''}`, title: `Défausse de ${j.nom} : ${j.defausse.length} cartes` },
    ...j.defausse.slice(-TAS_VISIBLE).map((c) => {
      const x = carte(c, () => {
        if (c.id === proposee && v.peutRamasser) return agir('ramasser');
        jeu.panneau = 'defausses';
        jeu.dessiner();
      }, c.id === proposee && v.peutRamasser ? 'offerte' : '');
      x.style.left = `${50 + desordre(c.id, 1) * 26}%`;
      x.style.top = `${50 + desordre(c.id, 2) * 18}%`;
      x.style.rotate = `${desordre(c.id, 3) * 48}deg`;
      return x;
    }));
  t.dataset.zone = `tas:${j.id}`;
  return t;
}

// --- Le milieu : pioche et combinaisons ---

function centre(v: Vue): HTMLElement {
  const paquet = el('button', { type: 'button', className: 'pioche', onclick: () => agir('piocher'), disabled: !v.peutPiocher, title: `${v.nbPioche} cartes dans la pioche` },
    ...Array.from({ length: Math.ceil(v.nbPioche / 9) }, (_, i) => {
      const d = dos();
      d.style.translate = `${-i * 1.5}px ${-i * 2}px`;
      return d;
    }), el('small', {}, String(v.nbPioche)));
  paquet.dataset.zone = 'pioche';

  const visee = jeu.cibles?.liste[jeu.cibles.i];
  // Ce que la sélection peut compléter est mis en avant, avec un « + » de chaque côté s'il y a le choix.
  const aTalle = !!v.joueurs.find((j) => j.id === jeu.moi)?.aTalle;
  const possibles = aTalle && v.carteDuTour && !v.resultat ? chercherCibles(v) : [];
  const nb = v.table.reduce((n, c) => n + c.cartes.length, 0);
  const posees = v.table.map((c, i) => {
    const ici = possibles.filter((p) => p.combinaison === i);
    const b = el('button', { type: 'button', className: `combi ${visee?.combinaison === i ? 'visee' : ''} ${ici.length ? 'possible' : ''}` },
      el('span', {}, ...c.cartes.map((x) => carte(x))), visee?.combinaison === i && el('small', {}, visee.cote));
    b.onclick = (ev) => { // un joker se pose à gauche ou à droite selon le côté cliqué
      const cadre = b.getBoundingClientRect();
      dire('');
      jeu.cibles = null;
      completerTable(v, { combinaison: i, aGauche: ev.clientX < cadre.left + cadre.width / 2 });
      jeu.dessiner();
    };
    if (ici.length < 2) return b;
    const [gauche, droite] = ici.map((p) => {
      const plus = bouton('+', () => { jeu.cibles = null; coup(p.coup); }, true, 'plus');
      plus.title = `Poser ${p.cote.toLowerCase()}`;
      plus.setAttribute('aria-label', plus.title);
      return plus;
    });
    return el('div', { className: 'encadree' }, gauche, b, droite);
  });
  return el('div', { className: 'centre' }, paquet,
    el('div', { className: `posees ${nb > 48 ? 'minuscules' : nb > 26 ? 'petites' : ''}` },
      ...(posees.length ? posees : [el('p', { className: 'devise' }, 'Rami tallage')])));
}

// --- Ma main ---

/** Ce que j'ai à faire, ou qui on attend et pourquoi. */
function statut(v: Vue): string {
  if (v.doitPoser) return 'Pose la carte ramassée, ou rends-la.';
  if (v.carteDuTour) {
    if (v.main.length === 1 && v.avantMoi.length) {
      const noms = v.avantMoi.map((id) => v.joueurs.find((j) => j.id === id)?.nom);
      return `Pour fermer, attends que ${noms.join(' et ')} ${noms.length > 1 ? 'aient' : 'ait'} joué : c’était avant toi.`;
    }
    return v.prochain === jeu.moi ? 'Tout le monde t’attend : jette une carte.' : 'Pose tes combinaisons si tu peux, puis jette une carte.';
  }
  const attendu = v.joueurs.find((j) => j.id === v.prochain);
  if (v.prochain === v.donneur && attendu?.carteEnTrop && v.joueurs.every((j) => !j.defausse.length)) {
    return `On attend que ${attendu.nom} jette la première carte.`;
  }
  if (v.peutPiocher) return v.peutRamasser ? 'À toi : pioche, ou ramasse la carte qui brille.' : 'À toi de piocher.';
  return attendu?.carteEnTrop ? `On attend que ${attendu.nom} joue et jette sa carte.` : `On attend que ${attendu?.nom} pioche.`;
}

function maMain(v: Vue, moi: VueJoueur): HTMLElement {
  const r = jeu.rangement;
  const mobile = modeMobile();
  const ramassee = v.doitPoser ? v.carteDuTour : null;
  const enJeu = v.carteDuTour !== null;

  const dessinerCarte = (id: string) => {
    const n = r.ordre.indexOf(id);
    const choisie = r.selection.includes(id) || !!r.choix?.has(id);
    const b = carte(carteDe(id)!, (ev) => {
      if (mobile || ev.ctrlKey || ev.metaKey) r.basculer(id);
      else r.selectionner(id);
      jeu.dessiner();
    }, `${choisie ? 'choisie' : ''} ${r.curseur === id ? 'curseur' : ''} ${id === v.carteDuTour ? 'nouvelle' : ''}`);
    b.setAttribute('aria-pressed', String(choisie));
    if (n < NB_CARTES) b.append(el('kbd', {}, jeu.raccourcis.nom(`carte${n + 1}`)));
    b.draggable = !mobile;
    b.ondragstart = (ev) => ev.dataTransfer?.setData('text/plain', id);
    b.ondragover = (ev) => ev.preventDefault();
    b.ondrop = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const cadre = b.getBoundingClientRect();
      r.glisser(ev.dataTransfer?.getData('text/plain') ?? '', id, ev.clientX > cadre.left + cadre.width / 2);
      jeu.dessiner();
    };
    return b;
  };
  const main = el('div', { className: 'main' }, ...r.blocs().map((ids) => {
    if (ids.length === 1) return dessinerCarte(ids[0]!);
    const c = lireCombinaison(cartesDe(ids));
    const valeur = c && `${c.type === 'tierce' ? 'tiercé' : 'suivi'}${estLibre(c, ramassee) ? ' libre' : ''}, ${points(c)}`;
    const etiquette = el('button', { type: 'button', draggable: !mobile, title: 'Sélectionner tout le groupe' }, valeur ?? 'groupe');
    etiquette.dataset.groupeId = ids[0]!;
    etiquette.onclick = (ev) => { r.selectionnerGroupe(ids[0], mobile || ev.ctrlKey || ev.metaKey); jeu.dessiner(); };
    etiquette.ondragstart = (ev) => { r.selection = [...ids]; ev.dataTransfer?.setData('text/plain', ids[0]!); };
    const tenu = ids.every((id) => r.selection.includes(id));
    return el('div', { className: `groupe ${c ? 'valable' : ''} ${tenu ? 'tenu' : ''}` }, el('span', {}, ...ids.map(dessinerCarte)), etiquette);
  }));
  main.ondragover = (ev) => ev.preventDefault();
  main.ondrop = (ev) => { // lâchée à côté des cartes : à la fin
    ev.preventDefault();
    if (ev.target !== main) return; // sur le bord d'un groupe : rien
    r.glisser(ev.dataTransfer?.getData('text/plain') ?? '', null);
    jeu.dessiner();
  };
  if (mobile) installerGestesMain(main, r, jeu.dessiner);

  const prets = aPoser();
  const { total, sansJoker } = compter(prets.combinaisons);
  const peutPoser = enJeu && !prets.erreur && prets.ids.length > 0;
  const ferme = v.main.length === 1 && v.avantMoi.length > 0; // fermer trop tôt
  const seuil = v.record === null ? '71 sans joker' : `71 sans joker et plus de ${v.record} au total`;
  const detail = sansJoker < total ? ` dont ${sansJoker} sans joker` : '';
  const nbSelection = r.choix?.size ?? r.selection.length;
  const fleche = (a: 'gauche' | 'droite', symbole: string, label: string) => {
    const b = action(a, symbole, r.selection.length > 0, 'mobile-only mobile-fleche');
    b.title = label; b.setAttribute('aria-label', label);
    return b;
  };
  return el('div', { className: 'zone-main' },
    el('p', { className: 'statut' }, el('span', { className: 'statut-tour' }, statut(v)), !moi.aTalle && el('span', { className: 'statut-points' }, `${total} points ${prets.choisi ? 'sélectionnés' : 'groupés'}${detail}. Pour taller : ${seuil}`),
      el('span', { className: 'mobile-only mobile-selection' }, nbSelection ? `${nbSelection} sélectionnée${nbSelection > 1 ? 's' : ''}` : 'Toucher pour choisir · Maintenir pour glisser')),
    main,
    el('div', { className: 'actions' },
      el('div', { className: 'actions-jeu', ariaLabel: 'Actions de jeu' },
        action('piocher', 'Piocher', v.peutPiocher, 'principal'),
        v.doitPoser ? action('rendre', 'Rendre') : action('ramasser', 'Ramasser', v.peutRamasser, 'principal'),
        action('jeter', 'Jeter', enJeu && !v.doitPoser && !ferme && r.selection.length === 1, 'principal'),
        action('poser', moi.aTalle ? 'Poser' : peutPoser ? `Taller ${total}` : 'Taller', peutPoser, 'principal'),
        action('completer', 'Compléter', enJeu && moi.aTalle && r.selection.length > 0, 'principal'),
        action('finir', 'Finir', !!pourFinir(v), 'principal')),
      el('div', { className: 'actions-rangement', ariaLabel: 'Ranger la main' },
        action('grouper', r.choix ? 'Valider le groupe' : 'Grouper', !mobile || !!r.choix || r.selection.length >= 2),
        action('degrouper', 'Dégrouper', !!r.groupeDe(r.curseur)),
        action('defaire', 'Défaire'),
        action('trierCouleur', 'Tri couleur'),
        action('trierValeur', 'Tri valeur'),
        action('annuler', 'Effacer', nbSelection > 0 || !!jeu.cibles || !!r.choix, 'mobile-only'),
        fleche('gauche', '←', 'Déplacer la sélection à gauche'),
        fleche('droite', '→', 'Déplacer la sélection à droite'))));
}

function resultat(e: Etat, v: Vue): HTMLElement {
  const r = v.resultat!;
  const nomDe = (id: string | null) => v.joueurs.find((j) => j.id === id)?.nom ?? '';
  const titre = v.vainqueur ? `${nomDe(v.vainqueur)} gagne la partie !`
    : r.gagnant ? `${nomDe(r.gagnant)} a fini${r.double ? ' avec un joker : points doublés' : ' la manche'}` : 'Manche nulle';
  const parTour = (id: string) => { const t = e.temps.joueurs[id]; return t?.tours ? `${duree(t.total / t.tours)} par tour` : ''; };
  return el('div', { className: 'resultat' },
    el('h2', {}, titre),
    el('ul', {}, ...v.joueurs.filter((j) => j.id in r.points).map((j) =>
      el('li', { className: j.elimine ? 'absent' : '' }, el('span', {}, j.nom), el('b', {}, `+${r.points[j.id]}`),
        el('small', {}, `${j.score}${j.elimine ? ', éliminé' : ''}`), el('small', {}, parTour(j.id))))),
    v.vainqueur
      ? e.hote === jeu.moi ? bouton('Nouvelle partie', lancer, true, 'principal') : el('p', {}, "L'hôte peut lancer une nouvelle partie.")
      : v.joueurs.some((j) => j.id === jeu.moi) && action('suite', 'Manche suivante', true, 'principal'));
}
