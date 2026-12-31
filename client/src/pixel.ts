// Plan cathodique purement visuel. Pas de dépendance au jeu ni au réseau.
// Une seule texture et une seule boucle, même lorsque le client redessine le tapis.
import { effetsPixelActifs, themeCourant } from './theme.ts';

const W = 384, H = 168;
let graine = 93217;
const alea = () => {
  graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
  return graine / 4294967296;
};
const particules = Array.from({ length: 78 }, () => ({
  x: alea() * W, y: alea() * H, v: .3 + alea() * .8, w: alea() > .9 ? 3 : 1, p: alea() * 8,
}));

/** Toutes les interférences sont dessinées au-dessus des cartes, en faible contraste. */
export function dessinerEcran(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = '#6548dc';
  ctx.globalAlpha = .30;
  ctx.lineWidth = 1;
  for (let i = -6; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + i * 10, H * .43);
    ctx.lineTo(W / 2 + i * 42, H);
    ctx.stroke();
  }
  ctx.fillStyle = '#7951df';
  for (let i = 0; i < 9; i++) {
    const k = ((i / 9 + (t * .047) % 1) % 1) ** 2;
    ctx.fillRect(0, Math.round(H * .43 + k * H * .57), W, 1);
  }
  for (const p of particules) {
    const x = Math.floor((p.x + t * p.v * 4) % W), y = Math.floor(p.y);
    ctx.fillStyle = p.w === 3 ? '#64d6ff' : '#b58aff';
    ctx.globalAlpha = .17 + .23 * (.5 + .5 * Math.sin(t * .8 + p.p));
    ctx.fillRect(x, y, p.w, 1);
    if (p.w === 3) ctx.fillRect(x + 1, y - 1, 1, 3);
  }
  ctx.globalAlpha = 1;
  const bandes = [Math.floor((t * 10) % H), Math.floor((t * 5 + 64) % H)];
  bandes.forEach((y, i) => {
    ctx.fillStyle = i ? '#3b3dbb33' : '#75ceff35';
    ctx.fillRect(0, y, W, 2);
    for (let j = 0; j < 12; j++) {
      const x = (j * 37 + Math.floor(t * 4) * 11) % W;
      ctx.fillStyle = j % 3 === 0 ? '#fa4dee66' : '#7beeff55';
      ctx.fillRect(x, (y + j % 3) % H, 2 + j % 7, 1);
    }
  });
  // Balayage lent et doux ; aucun flash plein écran.
  const y = (t / 7 % 1) * (H + 55) - 48;
  const balayage = ctx.createLinearGradient(0, y, 0, y + 48);
  balayage.addColorStop(0, '#9defff00');
  balayage.addColorStop(.55, '#8befff13');
  balayage.addColorStop(.60, '#c3f6ff39');
  balayage.addColorStop(.66, '#3768d92c');
  balayage.addColorStop(1, '#9defff00');
  ctx.fillStyle = balayage;
  ctx.fillRect(0, y, W, 48);
  // Courte distorsion chromatique locale, non stroboscopique.
  const phase = t % 9.5;
  if (phase > 8.85 && phase < 9.19) {
    const ligne = 30 + Math.floor((t * 12) % 95);
    ctx.fillStyle = '#63abec26'; ctx.fillRect(3, ligne, W - 3, 2);
    ctx.fillStyle = '#af50dc30'; ctx.fillRect(0, ligne + 2, W - 8, 1);
  }
}

/** L'écran n'existe que dans une partie en Pixel. Sans canvas, le skin reste statique. */
export function initialiserPixel(app: HTMLElement): void {
  const toile = document.createElement('canvas');
  toile.className = 'pixel-ecran';
  toile.width = W; toile.height = H;
  toile.setAttribute('aria-hidden', 'true');
  const ctx = toile.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const calme = matchMedia('(prefers-reduced-motion: reduce)');
  let boucle: number | null = null;
  let dernier: number | null = null;
  let temps = 0;
  const actif = () => toile.isConnected && !document.hidden &&
    themeCourant() === 'pixel' && effetsPixelActifs() && !calme.matches;
  const arreter = () => {
    if (boucle !== null) cancelAnimationFrame(boucle);
    boucle = null; dernier = null;
  };
  function image(now: number): void {
    boucle = null;
    if (!actif()) { arreter(); return; }
    if (dernier === null) dernier = now;
    else if (now - dernier >= 80) {
      // Au maximum ~12 images/s, sans saut temporel lors d'une reprise.
      temps += Math.min(now - dernier, 100) / 1000;
      dernier = now;
      dessinerEcran(ctx!, temps);
    }
    boucle = requestAnimationFrame(image);
  }
  function actualiser(): void {
    const tapis = themeCourant() === 'pixel' ? app.querySelector('.tapis') : null;
    if (!tapis) { arreter(); toile.remove(); return; }
    if (toile.parentElement !== tapis) { tapis.append(toile); dessinerEcran(ctx!, temps); }
    if (actif()) {
      if (boucle === null) boucle = requestAnimationFrame(image);
    } else {
      arreter();
      dessinerEcran(ctx!, temps);
    }
  }
  const obs = new MutationObserver(actualiser);
  // Pas d'observation des descendants : le canvas n'entraîne aucun redessin.
  obs.observe(app, { childList: true });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-pixel-motion'] });
  calme.addEventListener('change', actualiser);
  document.addEventListener('visibilitychange', actualiser);
  actualiser();
}
