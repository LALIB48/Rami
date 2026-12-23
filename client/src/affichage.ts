// Petites aides pour fabriquer la page. Les textes passent toujours par `append`,
// donc un pseudo ne peut jamais être interprété comme du HTML.

import type { Carte } from '../../moteur/src/cartes.ts';

type Enfant = Node | string | false | null | undefined;

export function el<K extends keyof HTMLElementTagNameMap>(
  nom: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...enfants: Enfant[]
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(nom), props);
  e.append(...enfants.filter((x): x is Node | string => !!x));
  return e;
}

/** `touche` est le nom du raccourci, affiché dans le bouton. */
export const bouton = (texte: string, onclick: () => void, actif = true, className = '', touche = '') =>
  el('button', { type: 'button', onclick, disabled: !actif, className }, texte, touche && el('kbd', {}, touche));

const SIGNES = { pique: '♠', coeur: '♥', carreau: '♦', trefle: '♣' };
const NOMS = { pique: 'pique', coeur: 'cœur', carreau: 'carreau', trefle: 'trèfle' };
const RANGS: Record<number, string> = { 1: 'A', 11: 'V', 12: 'D', 13: 'R' };

export const nomCarte = (c: Carte) => (c.joker ? 'Joker' : `${RANGS[c.rang] ?? c.rang} ${NOMS[c.couleur]}`);

/** Une carte, face visible : un bouton si `onclick` est donné, un simple dessin sinon. */
export function carte(c: Carte, onclick?: (e: MouseEvent) => void, classes = ''): HTMLElement {
  const teinte = c.joker ? 'joker' : c.couleur === 'coeur' || c.couleur === 'carreau' ? 'rouge' : '';
  const signe = c.joker ? '★' : `${SIGNES[c.couleur]}\uFE0E`;
  const e = el(onclick ? 'button' : 'span', { className: `carte ${teinte} ${classes}`, title: nomCarte(c) },
    el('b', {}, c.joker ? 'JK' : RANGS[c.rang] ?? String(c.rang), el('small', {}, signe)), el('i', {}, signe));
  e.dataset.id = c.id;
  if (!c.joker) {
    e.dataset.rang = String(c.rang);
    e.dataset.couleur = c.couleur;
  }
  e.setAttribute('aria-label', nomCarte(c));
  if (onclick) e.onclick = onclick as (e: Event) => void;
  return e;
}

/** 75000 -> « 1 min 15 s » */
export function duree(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.floor(s / 60);
  return min < 60 ? `${min} min ${s % 60} s` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

export const dos = (classes = '') => el('span', { className: `carte dos ${classes}` });

/** Nombre entre -1 et 1, toujours le même pour un même texte : une carte jetée garde sa place dans le tas. */
export function desordre(texte: string, sel: number): number {
  let h = sel * 7919;
  for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 2147483648 - 1;
}
