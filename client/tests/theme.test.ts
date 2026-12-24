import assert from 'node:assert/strict';
import { test } from 'node:test';
import { garderTheme, lireTheme, normaliserTheme } from '../src/theme.ts';

test('Normal est le thème par défaut et le thème de secours', () => {
  for (const valeur of [null, '', 'ancien-theme', 'BLED']) assert.equal(normaliserTheme(valeur), 'normal');
  assert.equal(normaliserTheme('normal'), 'normal');
  assert.equal(normaliserTheme('bled'), 'bled');
  assert.equal(normaliserTheme('arcane'), 'arcane');
  assert.equal(normaliserTheme('pixel'), 'pixel');
  assert.equal(normaliserTheme('atelier'), 'atelier');
});

test('le choix du thème est une préférence locale indépendante', () => {
  const valeurs = new Map<string, string>([['rami-place', 'place du joueur']]);
  const stockage = {
    getItem: (cle: string) => valeurs.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => { valeurs.set(cle, valeur); },
  };
  assert.equal(lireTheme(stockage), 'normal');
  garderTheme(stockage, 'bled');
  assert.equal(lireTheme(stockage), 'bled');
  garderTheme(stockage, 'arcane');
  assert.equal(lireTheme(stockage), 'arcane');
  garderTheme(stockage, 'pixel');
  assert.equal(lireTheme(stockage), 'pixel');
  garderTheme(stockage, 'atelier');
  assert.equal(lireTheme(stockage), 'atelier');
  garderTheme(stockage, 'normal');
  assert.equal(lireTheme(stockage), 'normal');
  assert.equal(valeurs.get('rami-place'), 'place du joueur');
});

test('un navigateur refusant le stockage peut toujours jouer', () => {
  const refuse = () => { throw new Error('Stockage refusé'); };
  const stockage = { getItem: refuse, setItem: refuse };
  assert.equal(lireTheme(stockage), 'normal');
  assert.doesNotThrow(() => garderTheme(stockage, 'bled'));
  assert.doesNotThrow(() => garderTheme(stockage, 'arcane'));
  assert.doesNotThrow(() => garderTheme(stockage, 'pixel'));
  assert.doesNotThrow(() => garderTheme(stockage, 'atelier'));
});
