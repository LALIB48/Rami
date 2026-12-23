import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creerPartie, vuePour, type Partie } from '../../moteur/src/index.ts';
import { cartes, graine } from '../../moteur/tests/outils.ts';
import { Ambiance, TEMPS_PAROLE } from '../src/ambiance.ts';
import { noter, REPERES } from '../src/juger.ts';
import { REPLIQUES } from '../src/repliques.ts';

Object.assign(TEMPS_PAROLE, { min: 0, max: 1, silence: 0, lenteur: 5 });

const NULLE = '2p 4c 6k 8t 10p 3c 5t 7p 9k 2k 4t 6p 8c 10k';
const SUPER = 'Rp Rc Rk 9c 10c Vc Dc 4t 5t 6t JK Ap Ac 8p';
const DOUBLES = '2p 2p 5c 5c 9k 9k JK 3t 4k 7t 7p 8c 10t 6k';

/** Une table où `B` est un bot avec la main donnée. Note tout ce qu'il fait. */
function table(main: string, sorte: number) {
  const partie: Partie = creerPartie([{ id: 'A', nom: 'Bill' }, { id: 'B', nom: 'Bot Momo' }], 1000, () => 0);
  partie.manche.places[1]!.main = cartes(main);
  const fait = { dit: [] as string[], votes: [] as boolean[], vetos: 0 };
  const ambiance = new Ambiance({
    bots: () => [{ id: 'B', nom: 'Bot Momo' }], nom: () => 'Bill', vue: (id) => vuePour(partie, id), ecoute: () => true,
    ecrire: (_, texte) => fait.dit.push(texte), donne: () => 1, voteOuvert: () => true,
    dams: (_, oui) => fait.votes.push(oui), veto: () => { fait.vetos++; },
  }, graine(sorte));
  return { ambiance, fait, partie };
}
const attendre = (ms = 15) => new Promise((r) => setTimeout(r, ms));

/** Sur 200 votes, combien de oui avec cette main ? */
async function ouis(main: string, prepare: (p: Partie) => void = () => {}): Promise<number> {
  const essais = Array.from({ length: 200 }, (_, i) => table(main, i));
  for (const t of essais) { prepare(t.partie); t.ambiance.voter(['B']); }
  await attendre(40);
  return essais.filter((t) => t.fait.votes[0]).length;
}

test('la note d’une main sépare les bonnes des mauvaises', () => {
  assert.ok(noter(cartes(NULLE)) < REPERES.mauvaise, String(noter(cartes(NULLE))));
  assert.ok(noter(cartes(SUPER)) > REPERES.bonne);
});

test('un bot accepte un Dams avec une mauvaise main, le refuse avec une bonne ou s’il a tallé', async () => {
  assert.ok(await ouis(NULLE) > 170);
  assert.ok(await ouis(SUPER) < 25);
  assert.equal(await ouis(NULLE, (p) => { p.manche.places[1]!.aTalle = true; }), 0);
});

test('veto : le bot l’utilise avec trois doubles, mais garde quatre jokers', async () => {
  Object.assign(TEMPS_PAROLE, { min: 0, max: 1 });
  const doubles = table(DOUBLES, 1);
  assert.ok(noter(cartes(DOUBLES)) < 17);
  doubles.ambiance.regarderMain(-1800); // sans attendre la distribution
  const jokers = table('JK JK JK JK 3t 5c 8k 9p Vt 2c 6k 7p Dk Ap', 1);
  jokers.ambiance.regarderMain(-1800);
  await attendre();
  assert.deepEqual([doubles.fait.vetos, jokers.fait.vetos], [1, 0]);
});

test('ils parlent selon ce qui arrive, avec le bon nom et sans trou dans les phrases', async () => {
  const { ambiance, fait } = table(NULLE, 3);
  for (const autres of Object.keys(REPLIQUES) as (keyof typeof REPLIQUES)[]) {
    for (let i = 0; i < 12; i++) ambiance.reagir({ qui: 'A', autres, total: 84, chance: 1, important: true });
  }
  ambiance.reagir({ qui: 'A', autres: 'ilFinit', chance: 0 });
  await attendre(40);
  assert.equal(fait.dit.length, Object.keys(REPLIQUES).length * 12);
  assert.ok(fait.dit.every((t) => t && !/[{}]/.test(t)));
  assert.ok(fait.dit.some((t) => t.includes('Bill')) && fait.dit.some((t) => t.includes('84')));
});

test('ils répondent quand on leur parle, et s’impatientent une seule fois', async () => {
  let reponses = 0;
  for (let i = 0; i < 40; i++) {
    const { ambiance, fait } = table(NULLE, i);
    ambiance.entendre('A', 'momo t’es nul');
    ambiance.entendre('A', 'il fait beau');
    await attendre(4);
    assert.ok(fait.dit.length <= 1);
    reponses += fait.dit.length;
  }
  assert.ok(reponses > 20);
  const { ambiance, fait } = table(NULLE, 1);
  ambiance.attendre('A');
  await attendre(40);
  assert.ok(fait.dit.length <= 1);
});
