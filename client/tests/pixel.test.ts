import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dessinerEcran } from '../src/pixel.ts';

test('le balayage CRT reste décoratif, déterministe et animé à faible opacité', () => {
  const traces: unknown[] = [];
  const contexte = {
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    clearRect(...a: number[]) { traces.push(['clear', ...a]); },
    fillRect(...a: number[]) { traces.push(['rect', this.fillStyle, this.globalAlpha, ...a]); },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
  };
  const ctx = contexte as unknown as CanvasRenderingContext2D;
  dessinerEcran(ctx, 0);
  assert.deepEqual(traces[0], ['clear', 0, 0, 384, 168]);
  assert.ok(traces.length > 100);
  const premier = JSON.stringify(traces);
  traces.length = 0;
  dessinerEcran(ctx, 0);
  assert.equal(JSON.stringify(traces), premier);
  traces.length = 0;
  dessinerEcran(ctx, 3.2);
  assert.notEqual(JSON.stringify(traces), premier);
  assert.equal(contexte.globalAlpha, 1);
});

test('un unique écran survit aux redessins, se met en pause et disparaît hors de Pixel', async (t) => {
  const { initialiserPixel } = await import('../src/pixel.ts');
  const racine = { dataset: { theme: 'normal', pixelMotion: 'on' } };
  const ctx = {
    imageSmoothingEnabled: true, clearRect() {}, fillRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
  };
  type Tapis = { append(e: typeof toile): void };
  const toile = {
    parentElement: null as Tapis | null,
    get isConnected() { return this.parentElement !== null; },
    setAttribute() {}, getContext: () => ctx,
    remove() { this.parentElement = null; },
  };
  const creerTapis = (): Tapis => ({ append(e) { e.parentElement = this; } });
  let tapis: Tapis | null = creerTapis();
  let actualiser = () => {};
  const frames = new Map<number, (ms: number) => void>();
  let prochain = 0;
  const documentTest = {
    documentElement: racine, hidden: false,
    createElement: (tag: string) => { assert.equal(tag, 'canvas'); return toile; },
    addEventListener() {},
  };
  const media = { matches: false, addEventListener() {} };
  const simuler = (nom: string, valeur: unknown) => {
    const ancien = Object.getOwnPropertyDescriptor(globalThis, nom);
    Object.defineProperty(globalThis, nom, { value: valeur, configurable: true });
    t.after(() => {
      if (ancien) Object.defineProperty(globalThis, nom, ancien);
      else Reflect.deleteProperty(globalThis, nom);
    });
  };
  simuler('document', documentTest);
  simuler('matchMedia', () => media);
  simuler('MutationObserver', class {
    constructor(fn: () => void) { actualiser = fn; }
    observe() {}
  });
  simuler('requestAnimationFrame', (fn: (ms: number) => void) => { frames.set(++prochain, fn); return prochain; });
  simuler('cancelAnimationFrame', (id: number) => { frames.delete(id); });
  initialiserPixel({ querySelector: () => tapis } as unknown as HTMLElement);
  assert.equal(toile.parentElement, null);
  assert.equal(frames.size, 0);
  racine.dataset.theme = 'pixel';
  actualiser();
  assert.equal(toile.parentElement, tapis);
  assert.equal(frames.size, 1);
  actualiser();
  assert.equal(frames.size, 1);
  tapis = creerTapis();
  toile.remove(); // replaceChildren du client
  actualiser();
  assert.equal(toile.parentElement, tapis);
  assert.equal(frames.size, 1);
  racine.dataset.pixelMotion = 'off';
  actualiser();
  assert.equal(toile.parentElement, tapis);
  assert.equal(frames.size, 0);
  racine.dataset.pixelMotion = 'on';
  actualiser();
  assert.equal(frames.size, 1);
  documentTest.hidden = true;
  actualiser();
  assert.equal(frames.size, 0);
  documentTest.hidden = false;
  media.matches = true;
  actualiser();
  assert.equal(frames.size, 0);
  media.matches = false;
  actualiser();
  assert.equal(frames.size, 1);
  racine.dataset.theme = 'arcane';
  actualiser();
  assert.equal(toile.parentElement, null);
  assert.equal(frames.size, 0);
  racine.dataset.theme = 'pixel';
  tapis = null;
  actualiser();
  assert.equal(toile.parentElement, null);
  assert.equal(frames.size, 0);
});
