// Interface tactile et rangement de la main : uniquement côté client, aucun coup réseau.
import type { Rangement } from './rangement.ts';

const REQUETE = '(max-width: 760px), (max-width: 1200px) and (pointer: coarse), (max-width: 1200px) and (max-height: 540px)';
export const modeMobile = () => document.documentElement.classList.contains('mobile-ui');

export function initialiserMobile(redessiner: () => void): void {
  const media = matchMedia(REQUETE);
  const adapter = () => document.documentElement.classList.toggle('mobile-ui', media.matches);
  adapter();
  media.addEventListener('change', () => { adapter(); redessiner(); });
}

export const DUREE_APPUI = 180;
export const SEUIL_GESTE = 8;
export type ModeGeste = 'attente' | 'defilement' | 'glisse';

/** Un geste bref défile, un appui maintenu déplace : un simple toucher reste un clic. */
export function determinerGeste(dx: number, dy: number, appuiLong: boolean): ModeGeste {
  if (Math.hypot(dx, dy) < SEUIL_GESTE) return 'attente';
  return appuiLong ? 'glisse' : 'defilement';
}

export type Depot = { id: string | null; apres: boolean };
type Intervalle = { id: string; gauche: number; droite: number };

/** Dépose à gauche/droite de la carte la plus proche, ou à la fin de la main. */
export function depotDepuisX(x: number, cartes: readonly Intervalle[], finVisible = true): Depot {
  const derniere = cartes.at(-1);
  if (!derniere || (finVisible && x > derniere.droite + 4)) return { id: null, apres: false };
  const plusProche = cartes.reduce((a, b) => {
    const distance = (c: Intervalle) => Math.abs(x - (c.gauche + c.droite) / 2);
    return distance(b) < distance(a) ? b : a;
  });
  return { id: plusProche.id, apres: x > (plusProche.gauche + plusProche.droite) / 2 };
}

type Geste = {
  pointer: number; source: HTMLElement; id: string; groupe: boolean;
  x: number; y: number; scroll: number; pret: boolean; mode: ModeGeste;
  cx: number; cy: number; minuterie: number; fantome?: HTMLElement;
};

/** Pointer Events : fonctionne avec le doigt, le stylet et la souris en vue mobile.
 * Le défilement horizontal se fait par glissement bref ; maintenir puis glisser réordonne.
 * Le seul endroit qui modifie l'ordre est la dépose valide, avec Rangement.glisser.
 */
export function installerGestesMain(main: HTMLElement, rangement: Rangement, redessiner: () => void): void {
  let geste: Geste | null = null;
  let ignorerClic = false;
  let cibleVisuelle: HTMLElement | null = null;
  let frame = 0;

  function retirerMarque(): void {
    cibleVisuelle?.classList.remove('depot-avant', 'depot-apres');
    cibleVisuelle = null;
  }

  function destination(g: Geste): Depot | undefined {
    const cadre = main.getBoundingClientRect();
    if (g.cx < cadre.left - 10 || g.cx > cadre.right + 10 || g.cy < cadre.top - 20 || g.cy > cadre.bottom + 12) return;
    const cartes = Array.from(main.querySelectorAll<HTMLElement>('.carte[data-id]'))
      .map(e => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.right > cadre.left && r.left < cadre.right)
      .map(({ e, r }) => ({ id: e.dataset.id!, gauche: r.left, droite: r.right }));
    const finVisible = main.scrollLeft + main.clientWidth >= main.scrollWidth - 2;
    return depotDepuisX(g.cx, cartes, finVisible);
  }

  function afficherDepot(g: Geste): void {
    retirerMarque();
    const depot = destination(g);
    if (!depot) return;
    const id = depot.id ?? rangement.ordre.at(-1);
    cibleVisuelle = Array.from(main.querySelectorAll<HTMLElement>('.carte[data-id]')).find(e => e.dataset.id === id) ?? null;
    cibleVisuelle?.classList.add(depot.id === null || depot.apres ? 'depot-apres' : 'depot-avant');
  }

  function faireDefilerBords(): void {
    frame = 0;
    if (!geste || geste.mode !== 'glisse') return;
    const cadre = main.getBoundingClientRect();
    if (geste.cy >= cadre.top - 24 && geste.cy <= cadre.bottom + 18) {
      if (geste.cx < cadre.left + 38) main.scrollLeft -= 7;
      else if (geste.cx > cadre.right - 38) main.scrollLeft += 7;
    }
    afficherDepot(geste);
    frame = requestAnimationFrame(faireDefilerBords);
  }

  function placerFantome(g: Geste): void {
    if (!g.fantome) {
      const carte = g.groupe ? g.source.parentElement?.querySelector<HTMLElement>('.carte[data-id]') : g.source;
      if (!carte) return;
      const r = carte.getBoundingClientRect();
      const copie = carte.cloneNode(true) as HTMLElement;
      copie.classList.remove('choisie', 'curseur', 'appui-mobile', 'en-glisse-mobile', 'depot-avant', 'depot-apres');
      copie.classList.add('fantome-mobile');
      copie.style.setProperty('--l', `${r.width}px`);
      copie.style.width = `${r.width}px`;
      copie.style.height = `${r.height}px`;
      copie.setAttribute('aria-hidden', 'true');
      copie.setAttribute('tabindex', '-1');
      copie.querySelectorAll('kbd').forEach(e => e.remove());
      g.fantome = copie;
      document.body.append(copie);
      g.source.classList.add('en-glisse-mobile');
      frame = requestAnimationFrame(faireDefilerBords);
    }
    g.fantome.style.left = `${g.cx}px`;
    g.fantome.style.top = `${g.cy - 10}px`;
    afficherDepot(g);
  }

  main.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || geste) return;
    const source = (e.target as Element).closest<HTMLElement>('.carte[data-id], [data-groupe-id]');
    if (!source || !main.contains(source)) return;
    const id = source.dataset.groupeId ?? source.dataset.id;
    if (!id) return;
    ignorerClic = false;
    const g: Geste = { pointer: e.pointerId, source, id, groupe: !!source.dataset.groupeId,
      x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, scroll: main.scrollLeft,
      mode: 'attente', pret: false, minuterie: 0 };
    g.minuterie = window.setTimeout(() => { if (geste === g) { g.pret = true; source.classList.add('appui-mobile'); } }, DUREE_APPUI);
    geste = g;
    try { source.setPointerCapture(e.pointerId); } catch { /* capture implicite sur certains écrans */ }
  });

  main.addEventListener('pointermove', e => {
    const g = geste;
    if (!g || g.pointer !== e.pointerId) return;
    g.cx = e.clientX; g.cy = e.clientY;
    if (g.mode === 'attente') {
      g.mode = determinerGeste(g.cx - g.x, g.cy - g.y, g.pret);
      if (g.mode === 'attente') return;
      clearTimeout(g.minuterie);
    }
    e.preventDefault();
    if (g.mode === 'defilement') main.scrollLeft = g.scroll + g.x - g.cx;
    else placerFantome(g);
  });

  function terminer(e: PointerEvent, annule = false): void {
    const g = geste;
    if (!g || g.pointer !== e.pointerId) return;
    geste = null;
    clearTimeout(g.minuterie);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    g.source.classList.remove('appui-mobile', 'en-glisse-mobile');
    g.fantome?.remove();
    retirerMarque();
    if (g.mode !== 'attente' || annule) {
      ignorerClic = true;
      e.preventDefault();
      if (!annule && g.mode === 'glisse') {
        g.cx = e.clientX; g.cy = e.clientY;
        const depot = destination(g);
        if (depot) {
          if (g.groupe) { rangement.selection = [...(rangement.groupeDe(g.id) ?? [g.id])]; rangement.curseur = g.id; }
          rangement.glisser(g.id, depot.id, depot.apres);
          redessiner();
        }
      }
    }
  }
  main.addEventListener('pointerup', e => terminer(e));
  main.addEventListener('pointercancel', e => terminer(e, true));
  main.addEventListener('lostpointercapture', e => terminer(e, true));
  main.addEventListener('click', e => {
    if (ignorerClic) { ignorerClic = false; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  main.addEventListener('contextmenu', e => e.preventDefault());
}
