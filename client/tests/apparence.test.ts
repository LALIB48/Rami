import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creerPaquet } from '../../moteur/src/cartes.ts';
import { carte, dos, nomCarte } from '../src/affichage.ts';
import { changerTheme, choixTheme, initialiserTheme, themeCourant, effetsPixelActifs } from '../src/theme.ts';

// Un DOM minimal : on vérifie les données affichées, sans dépendance de navigateur.
class ElementTest {
  dataset: Record<string, string> = {};
  attributs = new Map<string, string>();
  enfants: (ElementTest | string)[] = [];
  className = '';
  title = '';
  onclick?: () => void;
  constructor(_nom: string) {}
  append(...enfants: (ElementTest | string)[]) { this.enfants.push(...enfants); }
  setAttribute(nom: string, valeur: string) { this.attributs.set(nom, valeur); }
  get texte(): string { return this.enfants.map(x => typeof x === 'string' ? x : x.texte).join(''); }
}

test('la bascule des cinq apparences conserve les données des 108 cartes', (t) => {
  const boutons: ElementTest[] = [];
  const effets: ElementTest[] = [];
  const racine = new ElementTest('html');
  const valeurs = new Map<string, string>([['rami-place', 'jeton de partie'], ['rami-theme', 'arcane']]);
  const simuler = (nom: string, valeur: unknown) => {
    const ancien = Object.getOwnPropertyDescriptor(globalThis, nom);
    Object.defineProperty(globalThis, nom, { value: valeur, configurable: true });
    t.after(() => {
      if (ancien) Object.defineProperty(globalThis, nom, ancien);
      else Reflect.deleteProperty(globalThis, nom);
    });
  };
  simuler('document', {
    documentElement: racine,
    createElement: (nom: string) => new ElementTest(nom),
    querySelectorAll: (s: string) => {
      if (s === '[data-effets-pixel]') return effets;
      assert.equal(s, '[data-choix-theme]');
      return boutons;
    },
  });
  simuler('localStorage', {
    getItem: (cle: string) => valeurs.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => valeurs.set(cle, valeur),
  });
  initialiserTheme();
  assert.equal(themeCourant(), 'arcane');
  const selecteur = choixTheme() as unknown as ElementTest;
  boutons.push(...(selecteur.enfants[1] as ElementTest).enfants as ElementTest[]);
  assert.deepEqual(boutons.map(x => x.texte), ['Normal', 'Bled', 'Arcane', 'Pixel CRT', 'Atelier']);
  assert.deepEqual(boutons.map(x => x.attributs.get('aria-pressed')), ['false', 'false', 'true', 'false', 'false']);

  const paquet = creerPaquet();
  const elements = paquet.map(c => carte(c) as unknown as ElementTest);
  const instantane = () => elements.map(x => ({
    ...x.dataset, texte: x.texte, label: x.attributs.get('aria-label'), classes: x.className,
  }));
  const avant = instantane();
  const rangs = { 1: 'A', 11: 'V', 12: 'D', 13: 'R' } as Record<number, string>;
  const signes = { pique: '♠', coeur: '♥', carreau: '♦', trefle: '♣' };
  paquet.forEach((c, i) => {
    const x = elements[i]!;
    assert.equal(x.dataset.id, c.id);
    assert.equal(x.attributs.get('aria-label'), nomCarte(c));
    if (c.joker) {
      assert.ok(x.className.includes('joker'));
      assert.ok(x.texte.startsWith('JK'));
      assert.equal(x.dataset.rang, undefined);
      assert.equal(x.dataset.couleur, undefined);
    } else {
      assert.equal(x.dataset.rang, String(c.rang));
      assert.equal(x.dataset.couleur, c.couleur);
      assert.ok(x.texte.startsWith((rangs[c.rang] ?? String(c.rang)) + signes[c.couleur]));
      assert.equal(x.className.includes('rouge'), c.couleur === 'coeur' || c.couleur === 'carreau');
    }
  });
  for (const [i, theme] of (['normal', 'bled', 'arcane', 'pixel', 'atelier'] as const).entries()) {
    boutons[i]!.onclick!();
    assert.equal(themeCourant(), theme);
    assert.equal(valeurs.get('rami-theme'), theme);
    assert.deepEqual(boutons.map(x => x.attributs.get('aria-pressed')),
      Array.from({length: 5}, (_, j) => String(i === j)));
    assert.deepEqual(instantane(), avant);
  }
  const toggle = selecteur.enfants[2] as ElementTest;
  effets.push(toggle);
  assert.equal(effetsPixelActifs(), true);
  toggle.onclick!();
  assert.equal(effetsPixelActifs(), false);
  assert.equal(toggle.attributs.get('aria-pressed'), 'false');
  assert.equal(valeurs.get('rami-pixel-motion'), 'off');
  initialiserTheme();
  assert.equal(effetsPixelActifs(), false);
  assert.equal(themeCourant(), 'atelier');
  assert.deepEqual(instantane(), avant);
  toggle.onclick!();
  assert.equal(effetsPixelActifs(), true);
  changerTheme('normal');
  assert.equal(valeurs.get('rami-place'), 'jeton de partie');
  assert.equal((dos() as unknown as ElementTest).dataset.id, undefined);
});
