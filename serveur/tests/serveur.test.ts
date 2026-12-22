// Vrai serveur, vraies connexions : on joue à travers le réseau, comme le feront les navigateurs.

import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import type { MessageClient, MessageServeur } from '../src/protocole.ts';
import { creerServeur } from '../src/serveur.ts';

const { http, salons } = creerServeur();
let adresse = '';
const ouverts: WebSocket[] = [];
before(async () => {
  http.listen(0);
  await once(http, 'listening');
  adresse = `localhost:${(http.address() as AddressInfo).port}`;
});
after(() => { ouverts.forEach((w) => w.terminate()); http.close(); });

type De<T> = Extract<MessageServeur, { type: T }>;
async function client() {
  const ws = new WebSocket(`ws://${adresse}`);
  ouverts.push(ws);
  const recus: MessageServeur[] = [];
  ws.on('message', (d) => recus.push(JSON.parse(d.toString())));
  await once(ws, 'open');
  return {
    ws, recus,
    dire: (m: MessageClient | string) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    /** Attend le prochain message de ce type qui convient, et oublie ceux d'avant. */
    async attendre<T extends MessageServeur['type']>(type: T, ok: (m: De<T>) => boolean = () => true): Promise<De<T>> {
      for (let i = 0; i < 200; i++) {
        const k = recus.findIndex((m) => m.type === type && ok(m as De<T>));
        if (k >= 0) return recus.splice(0, k + 1).at(-1) as De<T>;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`Message "${type}" jamais reçu`);
    },
  };
}
async function salonDe(...noms: string[]) {
  const hote = await client();
  hote.dire({ type: 'creer', nom: noms[0]! });
  const b = await hote.attendre('bienvenue');
  const joueurs = [{ ...hote, ...b }];
  for (const nom of noms.slice(1)) {
    const c = await client();
    c.dire({ type: 'rejoindre', code: b.code.toLowerCase(), nom, jeton: null });
    joueurs.push({ ...c, ...(await c.attendre('bienvenue')) });
  }
  return joueurs;
}

test('trois joueurs entrent, l’hôte lance, chacun ne reçoit que sa main', async () => {
  const js = await salonDe('Bill', 'Inès', 'Karim');
  js[1]!.dire({ type: 'lancer', limite: 500 });
  assert.match((await js[1]!.attendre('erreur')).message, /hôte/);
  js[0]!.dire({ type: 'lancer', limite: 500 });
  const vues = await Promise.all(js.map(async (j) => (await j.attendre('etat', (m) => !!m.vue)).vue!));
  assert.deepEqual(vues.map((v) => v.main.length).sort(), [14, 14, 15]);
  assert.equal(new Set(vues.flatMap((v) => v.main.map((c) => c.id))).size, 43);
  for (const [i, v] of vues.entries()) {
    const texte = JSON.stringify(v);
    for (const [k, autre] of vues.entries()) if (i !== k) for (const c of autre.main) assert.ok(!texte.includes(c.id + '"'));
  }
});

test('piocher en avance fonctionne à travers le réseau', async () => {
  const js = await salonDe('A', 'B', 'C');
  js[0]!.dire({ type: 'lancer', limite: 1000 });
  await js[0]!.attendre('etat', (m) => !!m.vue);
  const ordre = salons.get(js[0]!.code)!.partie!.manche.places.map((p) => js.find((j) => j.id === p.id)!);
  // Le donneur a déjà ses 15 cartes : le deuxième peut piocher, pas encore le troisième.
  ordre[2]!.dire({ type: 'coup', coup: { type: 'piocher' } });
  assert.match((await ordre[2]!.attendre('erreur')).message, /précédent/);
  for (const j of ordre.slice(1)) {
    j.dire({ type: 'coup', coup: { type: 'piocher' } });
    await ordre[2]!.attendre('etat', (m) => !!m.vue?.joueurs.find((x) => x.id === j.id)!.carteEnTrop);
  }
  assert.deepEqual(salons.get(js[0]!.code)!.partie!.manche.places.map((p) => p.main.length), [15, 15, 15]);
});

test('on retrouve sa place et sa main après une coupure', async () => {
  const [a, b] = await salonDe('A', 'B');
  a!.dire({ type: 'lancer', limite: 1000 });
  const avant = (await b!.attendre('etat', (m) => !!m.vue)).vue!.main;
  b!.ws.close();
  await a!.attendre('etat', (m) => m.membres.some((x) => !x.connecte));
  const c = await client();
  c.dire({ type: 'rejoindre', code: b!.code, nom: 'B', jeton: b!.jeton });
  assert.equal((await c.attendre('bienvenue')).id, b!.id);
  assert.deepEqual((await c.attendre('etat')).vue!.main, avant);
});

test('pseudo déjà pris, salon inconnu, message illisible', async () => {
  const [a] = await salonDe('Bill');
  const c = await client();
  c.dire({ type: 'rejoindre', code: a!.code, nom: 'bill', jeton: null });
  assert.match((await c.attendre('erreur')).message, /déjà pris/);
  c.dire({ type: 'rejoindre', code: 'ZZZZZ', nom: 'X', jeton: null });
  assert.match((await c.attendre('erreur')).message, /existe pas/);
  c.dire({ type: 'present' }); // accepté en silence
  for (const m of ['pas du json', 'null', '{"type":"coup","coup":{"type":"taller","combinaisons":[1]}}']) {
    c.dire(m);
    assert.match((await c.attendre('erreur')).message, /illisible/);
  }
});

test('le serveur ne sert que les fichiers du jeu', async () => {
  const code = async (c: string) => (await fetch(`http://${adresse}${c}`)).status;
  assert.equal(await code('/'), 200);
  assert.equal(await code('/moteur/src/index.ts'), 200);
  for (const c of ['/package.json', '/serveur/src/salon.ts', '/moteur/src/..%2f..%2fpackage.json']) assert.equal(await code(c), 404);
});
