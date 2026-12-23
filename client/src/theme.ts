// Le thème appartient uniquement au navigateur : il ne fait partie ni du salon ni d'une partie.
import { el } from './affichage.ts';

const THEMES = { normal: 'Normal', bled: 'Bled', arcane: 'Arcane' } as const;
export type Theme = keyof typeof THEMES;
const CLE_THEME = 'rami-theme';
type Stockage = Pick<Storage, 'getItem' | 'setItem'>;

export const normaliserTheme = (valeur: string | null): Theme =>
  valeur === 'bled' || valeur === 'arcane' ? valeur : 'normal';

export function lireTheme(stockage: Stockage): Theme {
  try { return normaliserTheme(stockage.getItem(CLE_THEME)); } catch { return 'normal'; }
}

export function garderTheme(stockage: Stockage, theme: Theme): void {
  try { stockage.setItem(CLE_THEME, theme); } catch { /* le thème reste actif pour cet onglet */ }
}

export function themeCourant(): Theme {
  return normaliserTheme(document.documentElement.dataset.theme ?? null);
}

function appliquerTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll<HTMLButtonElement>('[data-choix-theme]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.choixTheme === theme)));
}

export function initialiserTheme(): void {
  try { appliquerTheme(lireTheme(localStorage)); } catch { appliquerTheme('normal'); }
}

/** Une simple préférence visuelle : pas de redessin de la main ni de message réseau. */
export function changerTheme(theme: Theme): void {
  appliquerTheme(theme);
  try { garderTheme(localStorage, theme); } catch { /* stockage indisponible */ }
}

export function choixTheme(): HTMLElement {
  const options = (Object.keys(THEMES) as Theme[]).map((theme) => {
    const b = el('button', { type: 'button', onclick: () => changerTheme(theme) },
      THEMES[theme]);
    b.dataset.choixTheme = theme;
    b.setAttribute('aria-pressed', String(themeCourant() === theme));
    return b;
  });
  return el('fieldset', { className: 'choix-theme' }, el('legend', {}, 'Apparence'),
    el('div', { className: 'options-theme' }, ...options));
}
