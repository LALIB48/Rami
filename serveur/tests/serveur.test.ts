// Vrai serveur, vraies connexions : on joue à travers le réseau, comme le feront les navigateurs.

import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { WebSocket } from 'ws';
import { TEMPS_PAROLE } from '../../bots/src/ambiance.ts';
import { creerPartie, jouer, vuePour } from '../../moteur/src/index.ts';
import { cartes } from '../../moteur/tests/outils.ts';
import { finirTour, nouveauChrono, PAUSE, pointer } from '../src/chrono.ts';
import type { MessageClient, MessageServeur } from '../src/protocole.ts';
import { RYTHME } from '../src/salon.ts';
import { creerServeur } from '../src/serveur.ts';

Object.assign(TEMPS_PAROLE, { min: 1, max: 3, silence: 0, lenteur: 200 });
Object.assign(RYTHME, { min: 1, max: 3, suite: 1, distribution: 0 }); // des bots pressés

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
async function client(ou = adresse) {
  const ws = new WebSocket(`ws://${ou}`);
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
  hote.dire({ type: 'creer', nom: noms[0]!, bots: 0 });
  const b = await hote.attendre('bienvenue');
  const joueurs = [{ ...hote, ...b }];
  for (const nom of noms.slice(1)) {
    const c = await client();
    c.dire({ type: 'rejoindre', code: b.code.toLowerCase(), nom, jeton: null, sauvegarde: null });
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
  ordre[0]!.dire({ type: 'coup', coup: { type: 'jeter', carte: salons.get(js[0]!.code)!.partie!.manche.places[0]!.main[0]!.id } });
  await ordre[2]!.attendre('etat', (m) => m.vue?.joueurs.some((j) => j.defausse.length > 0) ?? false);
  ordre[2]!.dire({ type: 'coup', coup: { type: 'piocher' } });
  assert.match((await ordre[2]!.attendre('erreur')).message, /précédent/);
  for (const j of ordre.slice(1)) {
    j.dire({ type: 'coup', coup: { type: 'piocher' } });
    await ordre[2]!.attendre('etat', (m) => !!m.vue?.joueurs.find((x) => x.id === j.id)!.carteEnTrop);
  }
  assert.deepEqual(salons.get(js[0]!.code)!.partie!.manche.places.map((p) => p.main.length), [14, 15, 15]);
});

test('on retrouve sa place et sa main après une coupure', async () => {
  const [a, b] = await salonDe('A', 'B');
  a!.dire({ type: 'lancer', limite: 1000 });
  const avant = (await b!.attendre('etat', (m) => !!m.vue)).vue!.main;
  b!.ws.close();
  await a!.attendre('etat', (m) => m.membres.some((x) => !x.connecte));
  const c = await client();
  c.dire({ type: 'rejoindre', code: b!.code, nom: 'B', jeton: b!.jeton, sauvegarde: null });
  assert.equal((await c.attendre('bienvenue')).id, b!.id);
  assert.deepEqual((await c.attendre('etat')).vue!.main, avant);
});

test('pseudo déjà pris, salon inconnu, message illisible', async () => {
  const [a] = await salonDe('Bill');
  const c = await client();
  c.dire({ type: 'rejoindre', code: a!.code, nom: 'bill', jeton: null, sauvegarde: null });
  assert.match((await c.attendre('erreur')).message, /déjà pris/);
  c.dire({ type: 'rejoindre', code: 'ZZZZZ', nom: 'X', jeton: null, sauvegarde: null });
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
  assert.equal(await code('/style-mobile.css'), 200);
  assert.equal(await code('/client/src/mobile.ts'), 200);
  assert.equal(await code('/moteur/src/index.ts'), 200);
  for (const c of ['/package.json', '/serveur/src/salon.ts', '/moteur/src/..%2f..%2fpackage.json', '/assets/inconnu.webp', '/assets/..%2fpackage.json']) assert.equal(await code(c), 404);
});

test('les thèmes Bled, Arcane, Pixel et Atelier sont servis comme des ressources graphiques publiques', async () => {
  for (const theme of ['bled', 'arcane', 'pixel', 'atelier']) {
    const css = await fetch(`http://${adresse}/theme-${theme}.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type') ?? '', /text\/css/);
    assert.ok((await css.text()).includes(`data-theme="${theme}"`));
  }
  for (const fichier of ['bled-palais.webp', 'bled-figures.webp',
    'arcane-tapis.webp', 'arcane-salle.webp', 'arcane-cartes.webp',
    'atelier-tapis.webp', 'atelier-pique.webp', 'atelier-coeur.webp',
    'atelier-carreau.webp', 'atelier-trefle.webp']) {
    const res = await fetch(`http://${adresse}/assets/${fichier}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/webp');
    const octets = Buffer.from(await res.arrayBuffer());
    assert.equal(octets.subarray(0, 4).toString(), 'RIFF');
    assert.equal(octets.subarray(8, 12).toString(), 'WEBP');
  }
  for (const fichier of ['pixel-tapis.png', 'pixel-cartes.png', 'pixel-ecran.png']) {
    const res = await fetch(`http://${adresse}/assets/${fichier}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()).subarray(0, 8),
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  const module = await fetch(`http://${adresse}/client/src/pixel.ts`);
  assert.equal(module.status, 200);
  assert.match(module.headers.get('content-type') ?? '', /text\/javascript/);
  assert.equal((await fetch(`http://${adresse}/client/art/pixel.mjs`)).status, 404);
  assert.equal((await fetch(`http://${adresse}/client/art/atelier.py`)).status, 404);
  assert.equal((await fetch(`http://${adresse}/assets/atelier-inconnu.webp`)).status, 404);
});

/** Un autre serveur, à la mémoire vide : ce que devient Render après une sieste. */
async function redemarrer(secret?: string) {
  const s = creerServeur(secret);
  s.http.listen(0);
  await once(s.http, 'listening');
  after(() => s.http.close());
  return { ...s, adresse: `localhost:${(s.http.address() as AddressInfo).port}` };
}

test('la partie reprend sur un serveur redémarré, avec la copie la plus récente', async () => {
  const un = await redemarrer('secret');
  const [a, b] = [await client(un.adresse), await client(un.adresse)];
  a.dire({ type: 'creer', nom: 'Bill', bots: 0 });
  const ba = await a.attendre('bienvenue');
  b.dire({ type: 'rejoindre', code: ba.code, nom: 'Inès', jeton: null, sauvegarde: null });
  const bb = await b.attendre('bienvenue');
  a.dire({ type: 'lancer', limite: 500 });
  const vieille = (await a.attendre('etat', (m) => !!m.vue)).sauvegarde;
  await b.attendre('etat', (m) => !!m.vue);

  // Le donneur jette, puis l'autre pioche : sa copie est plus récente que `vieille`
  const { donneur, manche } = un.salons.get(ba.code)!.partie!;
  const [autre, badge, premier] = donneur === ba.id ? [b, bb, a] : [a, ba, b];
  premier.dire({ type: 'coup', coup: { type: 'jeter', carte: manche.places[0]!.main[0]!.id } });
  await autre.attendre('etat', (m) => !!m.vue?.peutPiocher);
  autre.dire({ type: 'coup', coup: { type: 'piocher' } });
  const etat = await autre.attendre('etat', (m) => m.vue?.main.length === 15);
  const main = etat.vue!.main;
  assert.ok(!etat.sauvegarde.includes(main[0]!.id));

  const deux = await redemarrer('secret');
  const x = await client(deux.adresse);
  const absent = badge === ba ? bb : ba;
  x.dire({ type: 'rejoindre', code: ba.code, nom: 'x', jeton: absent.jeton, sauvegarde: vieille });
  assert.equal((await x.attendre('bienvenue')).id, absent.id);
  const y = await client(deux.adresse);
  y.dire({ type: 'rejoindre', code: ba.code, nom: 'y', jeton: badge.jeton, sauvegarde: etat.sauvegarde });
  const repris = await y.attendre('etat', (m) => !!m.vue);
  assert.deepEqual(repris.vue!.main, main);
  assert.equal(repris.membres.every((m) => m.connecte), true);

  // Dès qu'on a rejoué, une copie d'avant ne peut plus rien écraser
  y.dire({ type: 'coup', coup: { type: 'jeter', carte: main[0]!.id } });
  await y.attendre('etat', (m) => m.vue?.main.length === 14);
  y.ws.close();
  const z = await client(deux.adresse);
  z.dire({ type: 'rejoindre', code: ba.code, nom: 'z', jeton: badge.jeton, sauvegarde: etat.sauvegarde });
  assert.equal((await z.attendre('etat')).vue!.main.length, 14);
});

test('une copie falsifiée ou faite avec une autre clé est refusée', async () => {
  const un = await redemarrer('secret');
  const a = await client(un.adresse);
  a.dire({ type: 'creer', nom: 'Bill', bots: 0 });
  const { code, sauvegarde } = await a.attendre('etat');
  const essais: [string, string][] = [['autre', sauvegarde], ['secret', `A${sauvegarde.slice(1)}`.replace(/^AA/, 'BB')], ['secret', 'nimporte']];
  for (const [cle, copie] of essais) {
    const c = await client((await redemarrer(cle)).adresse);
    c.dire({ type: 'rejoindre', code, nom: 'Bill', jeton: null, sauvegarde: copie });
    assert.match((await c.attendre('erreur')).message, /existe pas/);
  }
});

test('on rejoint une partie en cours, assis pour la prochaine manche', async () => {
  const [a] = await salonDe('A', 'B');
  a!.dire({ type: 'lancer', limite: 1000 });
  await a!.attendre('etat', (m) => !!m.vue);
  const salon = salons.get(a!.code)!;
  salon.partie!.joueurs[1]!.score = 240;
  const c = await client();
  c.dire({ type: 'rejoindre', code: a!.code, nom: 'C', jeton: null, sauvegarde: null });
  const { id } = await c.attendre('bienvenue');
  const vue = (await c.attendre('etat')).vue!;
  assert.deepEqual([vue.main.length, vue.joueurs.at(-1)!.id, vue.joueurs.at(-1)!.score], [0, id, 240]);
  assert.match((await a!.attendre('info')).message, /C arrive avec 240 points/);
});

test('Dams : la manche est rejouée si tous votent oui, les scores ne bougent pas', async () => {
  const [a, b, c] = await salonDe('A', 'B', 'C');
  a!.dire({ type: 'lancer', limite: 700 });
  const { donne, vue } = await a!.attendre('etat', (m) => !!m.vue);
  a!.dire({ type: 'lancer', limite: 700 });
  assert.match((await a!.attendre('erreur')).message, /déjà en cours/);
  b!.dire({ type: 'dams', oui: true });
  assert.deepEqual((await a!.attendre('etat', (m) => !!m.vote)).vote, { oui: [b!.id], attendus: [a!.id, c!.id] });
  c!.dire({ type: 'dams', oui: false });
  assert.match((await a!.attendre('info')).message, /C a voté non/);
  // Nouveau vote ; C s'en va, on n'attend plus que A et B
  salons.get(a!.code)!.partie!.joueurs[0]!.score = 99;
  b!.dire({ type: 'dams', oui: true });
  a!.dire({ type: 'dams', oui: true });
  await a!.attendre('etat', (m) => m.vote?.oui.length === 2);
  c!.ws.close();
  const neuf = await a!.attendre('etat', (m) => m.donne === donne + 1);
  assert.equal(neuf.vote, null);
  assert.deepEqual(neuf.vue!.joueurs.map((j) => j.score), [99, 0, 0]); // C, absent, garde sa place
  assert.equal(neuf.vue!.donneur, vue!.donneur);
  // Manche finie : plus rien à rejouer
  salons.get(a!.code)!.partie!.manche.resultat = { gagnant: a!.id, double: false, points: {} };
  a!.dire({ type: 'dams', oui: true });
  assert.match((await a!.attendre('erreur')).message, /pas de manche/);
});

test('veto : refusé sans la main qu’il faut, sinon la manche est rejouée sans vote', async () => {
  const [a, b] = await salonDe('A', 'B');
  a!.dire({ type: 'lancer', limite: 700 });
  const { donne } = await a!.attendre('etat', (m) => !!m.vue);
  const partie = salons.get(a!.code)!.partie!;
  const place = partie.manche.places[1]!;
  const lui = place.id === a!.id ? a! : b!;
  place.main = cartes('2p 3c 5c 7k 9t Rk Rt Dp Vc Ac 4k 6p 8t 10c');
  lui.dire({ type: 'veto' });
  assert.match((await lui.attendre('erreur')).message, /veto/);
  place.main = cartes('2p 2p 5c 5c Rk Rk JK 3t 4t 9t 7p 8c Vk Dp');
  lui.dire({ type: 'veto' });
  assert.equal((await a!.attendre('etat', (m) => m.donne === donne + 1)).vue!.veto === undefined, false);
  assert.match((await a!.attendre('info')).message, /trois doubles et un joker/);
});

test("l'hôte peut retirer un joueur en pleine partie, présent ou déconnecté", async () => {
  const [a, b, c] = await salonDe('A', 'B', 'C');
  a!.dire({ type: 'lancer', limite: 1000 });
  await a!.attendre('etat', (m) => !!m.vue);
  b!.dire({ type: 'exclure', id: a!.id });
  assert.match((await b!.attendre('erreur')).message, /hôte/);
  a!.dire({ type: 'exclure', id: a!.id });
  assert.match((await a!.attendre('erreur')).message, /toi-même/);
  b!.ws.close();
  await a!.attendre('etat', (m) => m.membres.some((x) => !x.connecte));
  a!.dire({ type: 'exclure', id: b!.id });
  const etat = await a!.attendre('etat', (m) => m.membres.length === 2);
  assert.deepEqual(etat.vue!.joueurs.map((j) => j.nom), ['A', 'C']);
  a!.dire({ type: 'exclure', id: c!.id });
  const adieu = await c!.attendre('erreur');
  assert.equal(adieu.fatal, true);
  assert.equal((await a!.attendre('etat', (m) => m.membres.length === 1)).vue!.vainqueur, a!.id);
});

test('le chrono compte la réflexion de chacun, sans les longues pauses', () => {
  let p = creerPartie([{ id: 'A', nom: 'A' }, { id: 'B', nom: 'B' }], 1000, () => 0);
  const c = nouveauChrono(0);
  const coup = (id: string, type: 'piocher' | 'jeter', quand: number) => {
    const avant = p;
    const carte = p.manche.places.find((x) => x.id === id)!.main[0]!.id;
    p = jouer(p, id, type === 'jeter' ? { type, carte } : { type }, Math.random);
    pointer(c, avant, quand);
    if (type === 'jeter') finirTour(c, id);
  };
  coup('A', 'jeter', 10_000); // A a réfléchi 10 s, B ne pouvait rien faire
  coup('B', 'piocher', 13_000);
  coup('B', 'jeter', 20_000); // 3 + 7 s ; A pouvait déjà repiocher pendant les 7 s
  coup('A', 'piocher', 20_000 + 40 * 60_000); // une game de LoL : comptée au plus PAUSE
  coup('A', 'jeter', 25_000 + 40 * 60_000);
  assert.deepEqual(c.joueurs.B, { total: 10_000, tours: 1, plusLong: 10_000, enCours: 5_000 });
  assert.equal(c.joueurs.A!.tours, 2);
  assert.equal(c.joueurs.A!.total, 10_000 + 7_000 + PAUSE + 5_000);
  assert.equal(c.total, 25_000 + PAUSE);
});

test("retirer un arrivant avant sa première manche, même s'il est déjà reparti", async () => {
  const [a] = await salonDe('A', 'B');
  a!.dire({ type: 'lancer', limite: 1000 });
  await a!.attendre('etat', (m) => !!m.vue);
  for (const reparti of [false, true]) {
    const c = await client();
    c.dire({ type: 'rejoindre', code: a!.code, nom: 'C', jeton: null, sauvegarde: null });
    const { id } = await c.attendre('bienvenue');
    await a!.attendre('etat', (m) => m.vue!.joueurs.length === 3);
    if (reparti) {
      c.ws.close();
      await a!.attendre('etat', (m) => m.membres.some((x) => !x.connecte));
    }
    const avant = salons.get(a!.code)!.partie!.manche;
    a!.dire({ type: 'exclure', id });
    const etat = await a!.attendre('etat', (m) => m.membres.length === 2);
    assert.equal(etat.vue!.joueurs.length, 2);
    assert.deepEqual(salons.get(a!.code)!.partie!.manche, avant); // la manche en cours n'a pas bougé
  }
});

test('le chat : reçu par tous, relu en arrivant, gardé après un redémarrage, sans rafale', async () => {
  const un = await redemarrer('secret');
  const [a, b] = [await client(un.adresse), await client(un.adresse)];
  a.dire({ type: 'creer', nom: 'Bill', bots: 0 });
  const { code, id, jeton } = await a.attendre('bienvenue');
  a.dire({ type: 'chat', texte: '  salut   les <b>gars</b> ' });
  assert.equal((await a.attendre('chat', (m) => !m.historique)).messages[0]!.texte, 'salut les <b>gars</b>');
  b.dire({ type: 'rejoindre', code, nom: 'Inès', jeton: null, sauvegarde: null });
  const fil = await b.attendre('chat');
  assert.deepEqual([fil.historique, fil.messages.length, fil.messages[0]!.de, fil.messages[0]!.nom], [true, 1, id, 'Bill']);
  a.dire({ type: 'chat', texte: '   ' }); // vide : ignoré
  a.dire({ type: 'chat', texte: 'x'.repeat(301) });
  assert.match((await a.attendre('erreur')).message, /illisible/);
  for (let i = 0; i < 8; i++) a.dire({ type: 'chat', texte: `spam ${i}` });
  assert.match((await a.attendre('erreur')).message, /Doucement/);
  const { sauvegarde } = await (async () => { b.ws.close(); return a.attendre('etat', (m) => m.membres.some((x) => !x.connecte)); })();
  const c = await client((await redemarrer('secret')).adresse);
  c.dire({ type: 'rejoindre', code, nom: 'Bill', jeton, sauvegarde });
  assert.equal((await c.attendre('chat')).messages[0]!.texte, 'salut les <b>gars</b>');
});

test('jouer seul : trois bots jouent leurs tours et parlent', async () => {
  const a = await client();
  a.dire({ type: 'creer', nom: 'Bill', bots: 3 });
  const { code, id } = await a.attendre('bienvenue');
  const { membres } = await a.attendre('etat', (m) => m.membres.length === 4);
  assert.deepEqual(membres.map((m) => m.bot), [false, true, true, true]);
  a.dire({ type: 'lancer', limite: 1000 });
  await a.attendre('etat', (m) => !!m.vue);
  const salon = salons.get(code)!;
  // Bill pioche et rejette aussitôt, jusqu'à la fin de la manche
  for (let i = 0; i < 2500 && !salon.partie!.manche.resultat; i++) {
    const vue = vuePour(salon.partie!, id);
    if (vue.peutPiocher) a.dire({ type: 'coup', coup: { type: 'piocher' } });
    else if (vue.carteDuTour) a.dire({ type: 'coup', coup: { type: 'jeter', carte: vue.carteDuTour } });
    await new Promise((r) => setTimeout(r, 5));
  }
  const { resultat } = salon.partie!.manche;
  assert.ok(resultat?.gagnant);
  assert.notEqual(resultat.gagnant, id);
});

test('les bots s’arrêtent quand il n’y a plus d’humain, et reprennent à son retour', async () => {
  const a = await client();
  a.dire({ type: 'creer', nom: 'Bill', bots: 0 });
  const { code, jeton } = await a.attendre('bienvenue');
  a.dire({ type: 'ajouterBot' });
  a.dire({ type: 'ajouterBot' });
  a.dire({ type: 'lancer', limite: 1000 });
  await a.attendre('etat', (m) => !!m.vue);
  a.ws.close();
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(salons.get(code)!.hote, null);
  const arret = JSON.stringify(salons.get(code)!.partie);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(JSON.stringify(salons.get(code)!.partie), arret);
  const b = await client();
  b.dire({ type: 'rejoindre', code, nom: 'Bill', jeton, sauvegarde: null });
  assert.equal((await b.attendre('etat')).membres.filter((m) => m.bot).length, 2);
});
