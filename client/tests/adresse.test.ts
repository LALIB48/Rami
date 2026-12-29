import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adresseInvitation, adresseSocket, origineServeur } from '../src/adresse.ts';

test('le client historique conserve le serveur de sa page', () => {
  assert.equal(origineServeur({ protocol: 'http:', host: 'localhost:3000' }), 'http://localhost:3000');
  assert.equal(adresseSocket('http://localhost:3000'), 'ws://localhost:3000/');
  assert.equal(adresseSocket('https://jeu.example'), 'wss://jeu.example/');
});

test('le client Capacitor utilise le serveur distant, pas son localhost', () => {
  const serveur = origineServeur({ protocol: 'https:', host: 'localhost' }, 'https://rami-tallage.onrender.com/');
  assert.equal(adresseSocket(serveur), 'wss://rami-tallage.onrender.com/');
  assert.equal(adresseInvitation(serveur, 'ABCDE'), 'https://rami-tallage.onrender.com/?salon=ABCDE');
});

test('une invitation est un lien partageable même si le code contient des caractères spéciaux', () => {
  const url = new URL(adresseInvitation('https://jeu.example', 'A+B'));
  assert.equal(url.searchParams.get('salon'), 'A+B');
});
