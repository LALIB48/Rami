// Les cartes qui volent. Le principe : on note où est chaque carte avant de redessiner,
// puis on fait partir la nouvelle carte de son ancienne place. Les cartes qu'on ne voit pas
// (la pioche d'un autre) sont représentées par des doublures, effacées à l'arrivée.
// Le jeu n'attend jamais une animation : on peut continuer à jouer pendant qu'elle se termine.

import type { Vue } from '../../moteur/src/index.ts';
import { desordre, dos, el } from './affichage.ts';
import { themeCourant, effetsPixelActifs } from './theme.ts';

type Point = { x: number; y: number; l: number };
type Photo = { cartes: Map<string, Point & { e: HTMLElement }>; zones: Map<string, Point> };

const calme = matchMedia('(prefers-reduced-motion: reduce)');
const DOUX = 'cubic-bezier(.22,.8,.3,1)';
const scene = document.getElementById('scene')!;

const point = (e: HTMLElement): Point => {
  const r = e.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: e.offsetWidth };
};

/** Où est chaque chose à l'écran, y compris les cartes en plein vol. */
export function photographier(racine: HTMLElement): Photo {
  const cartes: Photo['cartes'] = new Map();
  const zones: Photo['zones'] = new Map();
  for (const e of racine.querySelectorAll<HTMLElement>('[data-id]')) cartes.set(e.dataset.id!, { ...point(e), e });
  for (const e of racine.querySelectorAll<HTMLElement>('[data-zone]')) zones.set(e.dataset.zone!, point(e));
  return { cartes, zones };
}

/** Fait arriver `e` à sa place en partant de `de`. */
function venir(e: HTMLElement, de: Point, o: { duree?: number; attente?: number; tour?: number; cache?: boolean } = {}): void {
  const ici = point(e);
  const dx = de.x - ici.x;
  const dy = de.y - ici.y;
  if (Math.hypot(dx, dy) < 2) return;
  const tailles = o.cache === false ? de.l / ici.l : Math.min(de.l / ici.l, 1);
  const angle = parseFloat(e.style.rotate) || 0;
  const arc = Math.min(Math.hypot(dx, dy) * .12, 60);
  e.style.zIndex = '60';
  e.animate([
    { translate: `${dx}px ${dy}px`, scale: tailles, rotate: `${angle + (o.tour ?? 0)}deg`, opacity: o.cache ? 0 : 1 },
    { opacity: 1, offset: .08 },
    { translate: `${dx * .4}px ${dy * .4 - arc}px`, offset: .5 },
    { translate: '0 0', scale: 1, rotate: `${angle}deg` },
  ], { duration: o.duree ?? 420, delay: o.attente ?? 0, easing: DOUX, fill: 'backwards' })
    .finished.then(() => { e.style.zIndex = ''; }, () => {});
}

/** Une doublure va de `de` à `vers`, puis disparaît. */
function doublure(e: HTMLElement, de: Point, vers: Point, attente = 0, duree = 420): void {
  Object.assign(e.style, { left: `${de.x}px`, top: `${de.y}px`, rotate: '', translate: '' });
  e.style.setProperty('--l', `${de.l}px`);
  scene.append(e);
  const dx = vers.x - de.x;
  const dy = vers.y - de.y;
  e.animate([
    { transform: 'translate(-50%, -50%)', opacity: 0 },
    { opacity: 1, offset: .05 },
    { opacity: 1, offset: .85 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${dx > 0 ? 170 : -170}deg) scale(${Math.min(vers.l / de.l, 1) * .7})`, opacity: 0 },
  ], { duration: duree, delay: attente, easing: DOUX, fill: 'both' }).finished.then(() => e.remove(), () => e.remove());
}

/** Le paquet se coupe en deux, les moitiés s'entremêlent, puis tout se remet au carré. */
function melanger(p: Point, attente: number): void {
  const N = 14;
  for (let i = 0; i < N; i++) {
    const e = dos();
    const cote = i % 2 ? 1 : -1;
    Object.assign(e.style, { left: `${p.x}px`, top: `${p.y - i}px` });
    e.style.setProperty('--l', `${p.l}px`);
    scene.append(e);
    const pose = (x: number, y: number, a: number) => `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${a}deg)`;
    const retour = .42 + (i / N) * .34; // les cartes retombent une à une, en alternant les côtés
    e.animate([
      { transform: pose(0, 0, 0) },
      { transform: pose(cote * p.l * .85, -8, cote * 9), offset: .24, easing: 'ease-in' },
      { transform: pose(cote * p.l * .85, -8, cote * 9), offset: retour },
      { transform: pose(cote * p.l * .1, -p.l * .28, cote * -3), offset: Math.min(retour + .12, .9) },
      { transform: pose(0, 0, 0) },
    ], { duration: 950, delay: attente, easing: 'ease-in-out', fill: 'both' }).finished.then(() => e.remove(), () => e.remove());
  }
}

/** Un mot qui s'élève au-dessus d'un joueur. */
function crier(texte: string, p: Point): void {
  const e = el('strong', { className: 'cri' }, texte);
  Object.assign(e.style, { left: `${p.x}px`, top: `${p.y - 44}px` });
  scene.append(e);
  e.animate([
    { transform: 'translate(-50%, 0) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%, -34px) scale(1.12)', opacity: 1, offset: .2 },
    { transform: 'translate(-50%, -38px) scale(1)', opacity: 1, offset: .75 },
    { transform: 'translate(-50%, -64px) scale(1)', opacity: 0 },
  ], { duration: 1500, easing: 'ease-out' }).finished.then(() => e.remove(), () => e.remove());
}

/** Fin de manche : les cartes posées font la vague, et des couleurs jaillissent de chez le gagnant. */
function feter(racine: HTMLElement, p: Point | undefined): void {
  racine.querySelectorAll<HTMLElement>('.posees .carte').forEach((e, i) => e.animate([
    { transform: 'none' }, { transform: 'translateY(-16px) rotate(-3deg)' }, { transform: 'none' },
  ], { duration: 480, delay: 450 + i * 45, easing: 'ease-in-out' }));
  if (p) {
    for (let i = 0; i < 28; i++) {
      const e = el('span', { className: `eclat ${i % 2 ? 'or' : ''}` }, `${'♠♥♣♦'[i % 4]}\uFE0E`);
      Object.assign(e.style, { left: `${p.x}px`, top: `${p.y}px` });
      scene.append(e);
      const a = (i / 28) * Math.PI * 2;
      const d = 90 + 90 * Math.abs(desordre(String(i), 5));
      e.animate([
        { transform: 'translate(-50%, -50%) scale(.3)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 40}px) rotate(${a * 90}deg) scale(1)`, opacity: 1, offset: .6 },
        { transform: `translate(${Math.cos(a) * d * 1.15}px, ${Math.sin(a) * d + 50}px) rotate(${a * 140}deg) scale(.8)`, opacity: 0 },
      ], { duration: 1500, delay: 250, easing: DOUX, fill: 'backwards' }).finished.then(() => e.remove(), () => e.remove());
    }
  }
  racine.querySelector('.resultat')?.animate([
    { transform: 'translateY(30px)', opacity: 0 }, { transform: 'none', opacity: 1 },
  ], { duration: 420, delay: 700, easing: DOUX, fill: 'backwards' });
}

/** Les cartes en jeu reviennent au paquet, on mélange, puis on distribue une carte à la fois. */
function distribuer(racine: HTMLElement, avant: Photo | null, vue: Vue, moi: string): void {
  const { zones } = photographier(racine);
  const pioche = zones.get('pioche');
  if (!pioche) return;
  scene.replaceChildren();
  let t = 0;
  if (avant?.cartes.size) {
    [...avant.cartes.values()].forEach((c, i) => doublure(c.e.cloneNode(true) as HTMLElement, c, pioche, i * 7, 380));
    t = 420 + avant.cartes.size * 7;
  }
  melanger(pioche, t);
  t += 950;
  // Le donneur est servi en dernier, et reçoit la quinzième carte.
  const d = vue.joueurs.findIndex((j) => j.id === vue.donneur);
  const tour = [...vue.joueurs.slice(d + 1), ...vue.joueurs.slice(0, d + 1)].filter((j) => !j.elimine);
  const mienne = [...racine.querySelectorAll<HTMLElement>('.main .carte')];
  const pas = Math.min(34, 1500 / (tour.length * 14));
  for (let n = 0; n < 15; n++) {
    tour.forEach((j, k) => {
      if (n >= j.nbCartes) return;
      const attente = t + (n * tour.length + k) * pas;
      if (j.id === moi) { if (mienne[n]) venir(mienne[n]!, pioche, { attente, tour: -120, cache: true, duree: 380 }); return; }
      const vers = zones.get(`siege:${j.id}`);
      if (vers) doublure(dos(), pioche, { ...vers, l: pioche.l * .6 }, attente, 380);
    });
  }
}

/** Compare l'écran d'avant et celui d'après, et anime ce qui a changé. */
export function animer(racine: HTMLElement, avant: Photo | null, vueAvant: Vue | null, vue: Vue, moi: string, nouvelleDonne: boolean): void {
  if (calme.matches) return;
  if (nouvelleDonne) return distribuer(racine, avant, vue, moi);
  if (!avant || !vueAvant) return;
  const ici = photographier(racine);
  const pioche = ici.zones.get('pioche');
  const siege = (id: string | undefined) => ici.zones.get(`siege:${id}`);
  const ancien = (id: string) => vueAvant.joueurs.find((j) => j.id === id);
  const remelange = vue.nbPioche > vueAvant.nbPioche;
  /** Celui qui vient de poser : sa main a diminué. */
  const poseur = vue.joueurs.find((j) => j.nbCartes < (ancien(j.id)?.nbCartes ?? 0));

  let rang = 0;
  for (const [id, { e }] of ici.cartes) {
    const de = avant.cartes.get(id);
    const zone = e.closest<HTMLElement>('.tas')?.dataset.zone;
    if (zone) { // une défausse : la carte est lancée, donc elle tourne
      const jeteur = zone.slice('tas:'.length);
      const jetee = !ancien(jeteur)?.defausse.some((c) => c.id === id);
      const depart = de ?? siege(jeteur);
      if (depart) venir(e, depart, jetee ? { duree: 520, tour: desordre(id, 4) > 0 ? 260 : -260, cache: false } : {});
    } else if (e.closest('.posees')) {
      const deja = vueAvant.table.some((c) => c.cartes.some((x) => x.id === id));
      const depart = de ?? siege(poseur?.id);
      const attente = deja || !depart ? 0 : rang++ * 55;
      if (depart) venir(e, depart, deja ? { duree: 300 } : { duree: 520, attente, cache: !de });
      if (!deja && themeCourant() === 'pixel' && effetsPixelActifs()) {
        // Un effet sur l'illustration seule à l'arrivée, jamais sur sa zone de clic.
        e.style.setProperty('--pixel-attente', `${attente + (depart ? 380 : 0)}ms`);
        e.classList.add('pixel-reception');
      }
    } else { // ma main : déjà là, ou qui arrive de la pioche
      const depart = de ?? pioche;
      if (depart) venir(e, depart, de ? { duree: 220, cache: false } : { duree: 460, tour: -100 });
    }
  }

  // Ce qui a quitté l'écran : ramassé par un autre, ou remélangé dans la pioche.
  const pris = vue.joueurs.find((j) => j.id !== moi && j.carteEnTrop && !ancien(j.id)?.carteEnTrop);
  let k = 0;
  for (const [id, c] of avant.cartes) {
    if (ici.cartes.has(id) || !vueAvant.joueurs.some((j) => j.defausse.some((x) => x.id === id))) continue;
    if (vue.joueurs.some((j) => j.defausse.some((x) => x.id === id))) continue; // seulement enfouie sous le tas
    const vers = remelange ? pioche : siege(pris?.id);
    if (vers) doublure(c.e.cloneNode(true) as HTMLElement, c, vers, remelange ? k++ * 12 : 0);
  }
  if (remelange && pioche) melanger(pioche, 420 + k * 12);
  if (pris && pioche && vue.nbPioche !== vueAvant.nbPioche) {
    const vers = siege(pris.id);
    if (vers) doublure(dos(), pioche, vers, remelange ? 1400 : 0);
  }

  for (const j of vue.joueurs) {
    const p = siege(j.id);
    if (p && j.aTalle && ancien(j.id) && !ancien(j.id)!.aTalle) crier(vue.record ? `Tallé ! ${vue.record}` : 'Tallé !', p);
  }
  if (vue.resultat && !vueAvant.resultat) {
    feter(racine, siege(vue.resultat.gagnant ?? undefined));
  }
}
