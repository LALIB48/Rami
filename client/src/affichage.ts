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

/** Une carte : un bouton si `onclick` est donné, un simple dessin sinon. */
export function carte(c: Carte, onclick?: () => void, classes = ''): HTMLElement {
  const teinte = c.joker ? 'joker' : c.couleur === 'coeur' || c.couleur === 'carreau' ? 'rouge' : '';
  const e = el(onclick ? 'button' : 'span', { className: `carte ${teinte} ${classes}`, title: nomCarte(c) },
    c.joker ? 'JK' : RANGS[c.rang] ?? String(c.rang), el('span', {}, c.joker ? '★' : `${SIGNES[c.couleur]}\uFE0E`));
  e.setAttribute('aria-label', nomCarte(c));
  if (onclick) e.onclick = onclick;
  return e;
}
