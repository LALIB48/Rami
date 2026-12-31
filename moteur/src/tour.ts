// Les coups. `jouer` est la seule porte d'entrée : elle reçoit une partie et un coup,
// et rend la partie d'après, ou lève une ErreurRegle sans rien changer.
//
// L'idée centrale : les prises de carte se font toujours dans l'ordre de la table
// (`manche.prochain`), mais tout le reste du tour est libre. Plusieurs joueurs
// peuvent donc avoir leur carte du tour en main au même moment.

import { melanger, type Carte, type Hasard } from './cartes.ts';
import { completer, compter, echangerJoker, estLibre, lireCombinaison } from './combinaisons.ts';
import { ErreurRegle } from './erreur.ts';
import { rejouerManche, type Manche, type Partie, type Place } from './partie.ts';
import { cloreManche, designerVainqueur } from './score.ts';

export const SEUIL = 71;

/** Les cartes sont désignées par leur id, les combinaisons par leur position sur la table. */
export type Coup =
  | { type: 'piocher' }
  | { type: 'ramasser' }
  | { type: 'rendre' }
  | { type: 'taller'; combinaisons: string[][] }
  | { type: 'poser'; cartes: string[] }
  | { type: 'completer'; combinaison: number; cartes: string[]; auDebut?: boolean }
  | { type: 'echangerJoker'; combinaison: number; carte: string }
  | { type: 'jeter'; carte: string }
  /** Pose tout ce qui reste et jette la dernière carte, d'un seul coup. Refusé en bloc si ça ne ferme pas. */
  | { type: 'finir'; combinaisons: string[][]; carte: string };

function exiger(condition: unknown, message: string): asserts condition {
  if (!condition) throw new ErreurRegle(message);
}

const suivant = (m: Manche, i: number) => (i + 1) % m.places.length;

/** Vrai si le joueur peut prendre une carte maintenant. */
export function peutPrendre(m: Manche, place: Place): boolean {
  return !m.resultat && !m.attendDonneur && m.places[m.prochain] === place && place.carteDuTour === null;
}

/**
 * Id de la carte de la défausse que ce joueur pourrait ramasser à son tour, ou null.
 * Au premier tour de table, c'est uniquement celle du donneur ; ensuite, celle du joueur précédent.
 */
export const carteOfferte = (m: Manche, place: Place): string | null =>
  place.prises === 0 ? m.carteDonneur : m.offre;

export function peutRamasser(m: Manche, place: Place): boolean {
  return peutPrendre(m, place) && carteOfferte(m, place) !== null && place.main.length > 1;
}

/**
 * Les joueurs qui ont pris leur carte avant celui-ci et n'ont pas encore jeté.
 * Tant qu'il en reste, il ne peut pas finir : ils pourraient finir avant lui.
 */
export function pasEncoreJete(m: Manche, place: Place): Place[] {
  const n = m.places.length;
  // Les cartes se prennent dans l'ordre : plus on est loin derrière `prochain`, plus on a pris tôt.
  const anciennete = (p: Place) => {
    if (p.doitPoser) return 0; // vient de ramasser : personne n'a pris après lui
    return ((m.prochain - m.places.indexOf(p) + n - 1) % n) + 1;
  };
  return m.places.filter((p) => p !== place && p.carteDuTour !== null && anciennete(p) > anciennete(place));
}

function exigerFin(partie: Partie, place: Place): void {
  const noms = pasEncoreJete(partie.manche, place).map((p) => partie.joueurs.find((j) => j.id === p.id)!.nom);
  exiger(!noms.length, `Pour finir, attends que ${noms.join(' et ')} ${noms.length > 1 ? 'aient' : 'ait'} joué : c'était avant toi.`);
}

export function jouer(avant: Partie, joueur: string, coup: Coup, hasard: Hasard): Partie {
  const partie = structuredClone(avant);
  const m = partie.manche;
  exiger(!m.resultat, 'La manche est finie.');
  const position = m.places.findIndex((p) => p.id === joueur);
  const place = m.places[position];
  exiger(place, 'Tu ne joues pas cette manche.');

  switch (coup.type) {
    case 'piocher': piocher(partie, place, hasard); break;
    case 'ramasser': ramasser(m, place); break;
    case 'rendre': rendre(m, place); break;
    case 'taller': taller(partie, place, coup.combinaisons); break;
    case 'poser': poser(m, place, coup.cartes); break;
    case 'completer': completerTable(m, place, coup.combinaison, coup.cartes, coup.auDebut); break;
    case 'echangerJoker': recupererJoker(m, place, coup.combinaison, coup.carte); break;
    case 'jeter': jeter(partie, place, position, coup.carte); break;
    case 'finir': finir(partie, place, position, coup.combinaisons, coup.carte); break;
    default: throw new ErreurRegle('Coup inconnu.');
  }
  return partie;
}

// --- Prendre une carte ---

function exigerPrise(m: Manche, place: Place): void {
  exiger(place.carteDuTour === null, "Jette d'abord ta carte.");
  exiger(!m.attendDonneur, "Le donneur n'a pas encore jeté sa première carte.");
  exiger(peutPrendre(m, place), "Le joueur précédent n'a pas encore pris sa carte.");
}

/** Refait une pioche avec toutes les défausses, sauf la dernière carte jetée. */
function remelanger(m: Manche, hasard: Hasard): void {
  const reste = (c: Carte) => c.id === m.derniereJetee;
  m.pioche = melanger(m.places.flatMap((p) => p.defausse.filter((c) => !reste(c))), hasard);
  for (const p of m.places) p.defausse = p.defausse.filter(reste);
}

function passerAuSuivant(m: Manche, place: Place): void {
  place.prises++;
  m.offre = null;
  m.prochain = suivant(m, m.prochain);
}

function piocher(partie: Partie, place: Place, hasard: Hasard): void {
  const m = partie.manche;
  exigerPrise(m, place);
  if (!m.pioche.length) remelanger(m, hasard);
  const carte = m.pioche.pop();
  if (!carte) return cloreManche(partie, null, false);
  place.main.push(carte);
  place.carteDuTour = carte.id;
  // Le donneur reprend une carte : le premier tour de table est fini.
  if (place.prises > 0) m.carteDonneur = null;
  passerAuSuivant(m, place);
}

function ramasser(m: Manche, place: Place): void {
  exigerPrise(m, place);
  const id = carteOfferte(m, place);
  exiger(id, place.prises > 0 ? 'Tu ne peux pas prendre la carte du joueur précédent.'
    : 'Au premier tour, on ne ramasse que la carte du donneur.');
  exiger(place.main.length > 1, 'Avec une seule carte en main, tu dois piocher.');
  const pile = m.places.find((p) => p.defausse.some((c) => c.id === id))!.defausse;
  const carte = pile.splice(pile.findIndex((c) => c.id === id), 1)[0]!;
  place.main.push(carte);
  place.carteDuTour = carte.id;
  if (place.prises === 0) {
    // La carte du donneur se prend comme si on l'avait piochée : aucune obligation de la poser.
    m.carteDonneur = null;
    return passerAuSuivant(m, place);
  }
  place.doitPoser = true;
  // `prochain` n'avance qu'une fois la carte posée : le suivant attend ce choix.
}

function rendre(m: Manche, place: Place): void {
  exiger(place.doitPoser, "Tu n'as pas de carte ramassée à rendre.");
  // Une carte à rendre vient toujours du joueur précédent.
  const precedent = m.places.at(m.places.indexOf(place) - 1)!;
  precedent.defausse.push(...retirer(place, [place.carteDuTour!]));
  place.carteDuTour = null;
  place.doitPoser = false;
}

// --- Poser des cartes ---

/** Retire des cartes de la main et les rend, dans l'ordre demandé. */
function retirer(place: Place, ids: readonly string[]): Carte[] {
  return ids.map((id) => {
    const i = place.main.findIndex((c) => c.id === id);
    exiger(i >= 0, "Cette carte n'est pas dans ta main.");
    return place.main.splice(i, 1)[0]!;
  });
}

/** Retire des cartes pour les mettre sur la table, avec les vérifications communes. */
function sortir(m: Manche, place: Place, ids: readonly string[]): Carte[] {
  exiger(place.carteDuTour !== null, "Prends d'abord une carte.");
  // Une fois tallé, on peut préparer la place de la carte ramassée, par exemple avec un joker.
  const laPose = place.doitPoser && ids.includes(place.carteDuTour);
  exiger(!place.doitPoser || laPose || place.aTalle, "Pose d'abord la carte ramassée, ou rends-la.");
  const cartes = retirer(place, ids);
  exiger(place.main.length > 0, 'Garde une carte à jeter pour finir.');
  exiger(!place.doitPoser || laPose || place.main.length > 1, 'Garde une carte à jeter, en plus de la carte ramassée.');
  if (laPose) {
    place.doitPoser = false;
    m.carteDonneur = null; // le premier tour de table est fini
    passerAuSuivant(m, place);
  }
  return cartes;
}

function taller(partie: Partie, place: Place, groupes: readonly string[][]): void {
  const m = partie.manche;
  exiger(!place.aTalle, 'Tu as déjà tallé.');
  const ramassee = place.doitPoser ? place.carteDuTour : null;
  const cartes = sortir(m, place, groupes.flat());
  const combinaisons = groupes.map((g) => {
    const c = lireCombinaison(cartes.splice(0, g.length));
    exiger(c, 'Une des combinaisons ne forme ni un tiercé ni un suivi.');
    return c;
  });
  for (const [type, nom] of [['tierce', 'tiercé'], ['suivi', 'suivi']] as const) {
    exiger(combinaisons.some((c) => c.type === type && estLibre(c, ramassee)),
      `Il faut un ${nom} libre pour taller : sans joker ni carte ramassée.`);
  }
  // 71 points sans joker ouvrent le droit de taller ; ensuite, les jokers comptent dans le total.
  const { total, sansJoker } = compter(combinaisons);
  const assez = sansJoker >= SEUIL && total > (m.record ?? 0);
  if (!assez && place.main.length === 1) {
    exigerFin(partie, place); // sans les points, on ne pose que pour finir tout de suite
  } else {
    exiger(sansJoker >= SEUIL, `Tu as ${sansJoker} points sans joker : il en faut au moins ${SEUIL}.`);
    exiger(total > (m.record ?? 0), `Tu as ${total} points : il en faut plus de ${m.record}.`);
  }
  // Un joueur qui finit d'un coup sous le seuil ne doit pas abaisser la barre.
  if (assez) m.record = total;
  m.table.push(...combinaisons);
  place.aTalle = true;
  place.vientDeTaller = true;
}

function poser(m: Manche, place: Place, ids: readonly string[]): void {
  exiger(place.aTalle, "Il faut d'abord taller.");
  const c = lireCombinaison(sortir(m, place, ids));
  exiger(c, 'Ces cartes ne forment ni un tiercé ni un suivi.');
  m.table.push(c);
}

function completerTable(m: Manche, place: Place, i: number, ids: readonly string[], auDebut?: boolean): void {
  exiger(place.aTalle, "Il faut d'abord taller.");
  const cible = m.table[i];
  exiger(cible, "Cette combinaison n'existe pas.");
  const c = completer(cible, sortir(m, place, ids), auDebut);
  exiger(c, 'Ces cartes ne vont pas sur cette combinaison.');
  m.table[i] = c;
}

function recupererJoker(m: Manche, place: Place, i: number, id: string): void {
  exiger(place.aTalle, "Il faut d'abord taller.");
  exiger(place.carteDuTour !== null, "Prends d'abord une carte.");
  const cible = m.table[i];
  const carte = place.main.find((c) => c.id === id);
  exiger(cible, "Cette combinaison n'existe pas.");
  exiger(carte, "Cette carte n'est pas dans ta main.");
  const echange = echangerJoker(cible, carte);
  exiger(echange, 'Cette carte ne remplace pas de joker ici.');
  // Le joker entre avant que la carte sorte : la main ne passe jamais par zéro carte.
  place.main.push(echange.joker);
  sortir(m, place, [id]);
  m.table[i] = echange.combinaison;
}

// --- Finir et jeter ---

function finir(partie: Partie, place: Place, position: number, groupes: readonly string[][], carte: string): void {
  exiger(place.carteDuTour !== null, "Prends d'abord une carte.");
  exigerFin(partie, place);
  if (groupes.length && !place.aTalle) taller(partie, place, groupes);
  else for (const g of groupes) poser(partie.manche, place, g);
  exiger(place.main.length === 1, 'Pour finir, il ne doit rester qu\'une carte à jeter.');
  jeter(partie, place, position, carte);
}

function jeter(partie: Partie, place: Place, position: number, id: string): void {
  const m = partie.manche;
  exiger(place.carteDuTour !== null, "Prends d'abord une carte.");
  exiger(!place.doitPoser, "Pose d'abord la carte ramassée, ou rends-la.");
  const carte = retirer(place, [id])[0]!;
  if (!place.main.length) exigerFin(partie, place);
  place.defausse.push(carte);
  m.derniereJetee = carte.id;
  const dUnCoup = place.vientDeTaller;
  place.carteDuTour = null;
  place.vientDeTaller = false;
  if (!place.main.length) return cloreManche(partie, place.id, dUnCoup && carte.joker);

  // La toute première carte du donneur est proposée à chacun, à son premier tour.
  if (m.attendDonneur) {
    m.carteDonneur = carte.id;
    m.attendDonneur = false;
    return;
  }
  // Le joueur suivant ne peut ramasser que s'il attend sa carte à cet instant précis.
  // S'il a déjà pioché, ou s'il lui reste sa carte du tour précédent, c'est perdu.
  const apres = suivant(m, position);
  if (m.prochain === apres && m.places[apres]!.carteDuTour === null) m.offre = carte.id;
}

// --- Veto ---

export type Veto = 'doubles' | 'jokers';

/** Ce qui permet de refuser une main : quatre jokers, ou un joker et trois paires de cartes identiques. */
export function motifVeto(main: readonly Carte[]): Veto | null {
  const jokers = main.filter((c) => c.joker).length;
  if (jokers === 4) return 'jokers';
  const simples = new Set(main.map((c) => (c.joker ? '' : `${c.couleur}${c.rang}`)).filter(Boolean));
  const doubles = main.length - jokers - simples.size;
  return jokers && doubles >= 3 ? 'doubles' : null;
}

/** Le veto possible pour ce joueur. Il se joue sur la main distribuée, donc avant son premier coup. */
export function vetoPossible(m: Manche, place: Place): Veto | null {
  const intacte = place.prises === 0 || (m.attendDonneur && m.places[0] === place);
  return !m.resultat && intacte ? motifVeto(place.main) : null;
}

/** Un joueur refuse sa main : la manche est rejouée, sans vote. */
export function mettreVeto(partie: Partie, id: string, hasard: Hasard): Partie {
  const place = partie.manche.places.find((p) => p.id === id);
  exiger(place && vetoPossible(partie.manche, place), 'Tu ne peux pas mettre de veto.');
  return rejouerManche(partie, hasard);
}

// --- Retirer un joueur ---

/**
 * Retire un joueur, même en pleine manche. Ses combinaisons restent sur la table ;
 * sa main et sa défausse retournent, mélangées, sous la pioche.
 */
export function retirerJoueur(avant: Partie, id: string, hasard: Hasard): Partie {
  const partie = structuredClone(avant);
  const m = partie.manche;
  const rang = partie.joueurs.findIndex((j) => j.id === id);
  exiger(rang >= 0, 'Ce joueur ne joue pas cette partie.');
  // Le tour de donneur continue comme si de rien n'était : le suivant distribuera.
  if (partie.donneur === id) partie.donneur = partie.joueurs.at(rang - 1)!.id;
  partie.joueurs.splice(rang, 1);

  const i = m.places.findIndex((p) => p.id === id);
  if (i >= 0) {
    const [parti] = m.places.splice(i, 1);
    const rendues = [...parti!.main, ...parti!.defausse];
    const rendue = (carte: string | null) => rendues.some((c) => c.id === carte);
    m.pioche.unshift(...melanger(rendues, hasard));
    if (rendue(m.offre)) m.offre = null;
    if (rendue(m.carteDonneur)) m.carteDonneur = null;
    if (rendue(m.derniereJetee)) m.derniereJetee = null;
    if (i === 0) m.attendDonneur = false; // plus de première carte à attendre
    if (i < m.prochain) m.prochain--;
    m.prochain %= Math.max(m.places.length, 1);
  }
  if (m.resultat) {
    delete m.resultat.points[id];
    designerVainqueur(partie);
  } else if (m.places.length < 2) {
    cloreManche(partie, null, false); // plus personne contre qui jouer : manche nulle
  }
  return partie;
}
