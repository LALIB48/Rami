import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COULEURS, creerPaquet } from '../../moteur/src/cartes.ts';

test('Atelier a une case de planche distincte pour les 52 cartes et le joker', () => {
  const css = readFileSync(new URL('../theme-atelier.css', import.meta.url), 'utf8');
  // La planche par défaut est celle des piques. Les trois autres couleurs
  // dirigent vers leur propre atlas. Aucun attribut d'identité du jeu ne change.
  assert.ok(css.includes("--atelier-planche: url('/assets/atelier-pique.webp')"));
  for (const couleur of COULEURS.filter(c => c !== 'pique')) {
    assert.ok(css.includes(`.carte[data-couleur="${couleur}"] { --atelier-planche: url('/assets/atelier-${couleur}.webp'); }`));
  }
  const cases = new Map<number, string>();
  for (const m of css.matchAll(/\.carte\[data-rang="(\d+)"\]\s*\{\s*--atelier-x:\s*([\d.]+)%;\s*--atelier-y:\s*([\d.]+)%;\s*\}/g)) {
    const rang = Number(m[1]);
    const x = Math.round(Number(m[2]) * 3 / 100);
    const y = Math.round(Number(m[3]) * 3 / 100);
    assert.deepEqual([x,y], [(rang-1)%4, Math.floor((rang-1)/4)]);
    cases.set(rang, `${x}:${y}`);
  }
  assert.equal(cases.size, 13);
  assert.equal(new Set(cases.values()).size, 13);
  assert.ok(css.includes('.carte.joker { --atelier-x: 33.333333%; --atelier-y: 100%;'));
  assert.ok(css.includes("url('/assets/atelier-pique.webp') 66.666667% 100% / 400% 400%"));
  const atlas = new Set(creerPaquet().map(c => c.joker ? 'pique:1:3' : `${c.couleur}:${cases.get(c.rang)}`));
  assert.equal(atlas.size, 53);
});
