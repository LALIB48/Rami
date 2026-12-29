// Le réseau : sert la page du jeu, et relie chaque connexion à son salon.

import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import { WebSocketServer, type WebSocket } from 'ws';
import { ErreurRegle } from '../../moteur/src/index.ts';
import { lireMessage, type MessageServeur } from './protocole.ts';
import { Coffre } from './sauvegarde.ts';
import { Salon, type Connexion } from './salon.ts';

const RACINE = new URL('../../', import.meta.url);
const HEURE = 3_600_000;
/** Code de fermeture : la même place a été ouverte ailleurs, il ne faut pas se reconnecter. */
const REMPLACEE = 4000;

/** Les seuls fichiers servis. Le TypeScript devient du JavaScript en retirant ses types. */
async function fichier(chemin: string): Promise<{ type: string; contenu: string | Buffer } | null> {
  const lire = (f: string) => readFile(new URL(f, RACINE), 'utf8');
  if (chemin === '/') return { type: 'text/html', contenu: await lire('client/index.html') };
  if (chemin === '/style.css') return { type: 'text/css', contenu: await lire('client/style.css') };
  if (chemin === '/style-mobile.css') return { type: 'text/css', contenu: await lire('client/style-mobile.css') };
  if (chemin === '/theme-bled.css') return { type: 'text/css', contenu: await lire('client/theme-bled.css') };
  if (chemin === '/theme-arcane.css') return { type: 'text/css', contenu: await lire('client/theme-arcane.css') };
  if (chemin === '/theme-pixel.css') return { type: 'text/css', contenu: await lire('client/theme-pixel.css') };
  if (['/assets/pixel-tapis.png', '/assets/pixel-cartes.png', '/assets/pixel-ecran.png'].includes(chemin)) {
    return { type: 'image/png', contenu: await readFile(new URL('client' + chemin, RACINE)) };
  }
  if (chemin === '/theme-atelier.css') return { type: 'text/css', contenu: await lire('client/theme-atelier.css') };
  // Liste fermée : les illustrations des skins uniquement, aucun répertoire exposé.
  if (['/assets/bled-palais.webp', '/assets/bled-figures.webp',
    '/assets/arcane-tapis.webp', '/assets/arcane-salle.webp', '/assets/arcane-cartes.webp',
    '/assets/atelier-tapis.webp', '/assets/atelier-pique.webp', '/assets/atelier-coeur.webp',
    '/assets/atelier-carreau.webp', '/assets/atelier-trefle.webp'].includes(chemin)) {
    return { type: 'image/webp', contenu: await readFile(new URL('client' + chemin, RACINE)) };
  }
  if (/^\/(client|moteur)\/src\/[a-z]+\.ts$/.test(chemin)) {
    return { type: 'text/javascript', contenu: stripTypeScriptTypes(await lire(chemin.slice(1))) };
  }
  return null;
}

/** `secret` chiffre les sauvegardes : il doit rester le même d'un démarrage à l'autre. */
export function creerServeur(secret?: string): { http: Server; salons: Map<string, Salon> } {
  const salons = new Map<string, Salon>();
  const coffre = new Coffre(secret);

  const nouveauSalon = (): Salon => {
    const lettres = 'ABCDEFGHJKMNPQRSTUVWXYZ'; // sans I, L ni O, faciles à confondre
    let code: string;
    do code = Array.from({ length: 5 }, () => lettres[randomInt(lettres.length)]).join(''); while (salons.has(code));
    const salon = new Salon(code, coffre);
    salons.set(code, salon);
    return salon;
  };

  /** Le salon demandé, repris au besoin depuis la copie du joueur si le serveur a redémarré. */
  const retrouver = (codeBrut: string, sauvegarde: string | null): Salon | null => {
    const code = codeBrut.trim().toUpperCase();
    const ouvert = salons.get(code);
    if (ouvert) {
      if (sauvegarde) ouvert.completer(sauvegarde);
      return ouvert;
    }
    const repris = sauvegarde ? Salon.reprendre(code, sauvegarde, coffre) : null;
    if (repris) salons.set(code, repris);
    return repris;
  };

  const http = createServer(async (req, res) => {
    try {
      const f = await fichier(new URL(req.url ?? '/', 'http://x').pathname);
      if (!f) return void res.writeHead(404).end('Introuvable');
      res.writeHead(200, { 'content-type': typeof f.contenu === 'string' ? `${f.type}; charset=utf-8` : f.type, 'cache-control': 'no-cache' }).end(f.contenu);
    } catch (e) {
      console.error(e);
      res.writeHead(500).end('Erreur du serveur');
    }
  });

  const wss = new WebSocketServer({ server: http, maxPayload: 65_536 });
  const vivantes = new WeakSet<WebSocket>();

  wss.on('connection', (ws) => {
    let place: { salon: Salon; id: string } | null = null;
    const connexion: Connexion = {
      envoyer: (m: MessageServeur) => ws.send(JSON.stringify(m)),
      remplacer: () => ws.close(REMPLACEE),
    };
    vivantes.add(ws);
    ws.on('pong', () => vivantes.add(ws));
    ws.on('error', () => ws.terminate());
    ws.on('close', () => place?.salon.sortir(place.id, connexion));
    ws.on('message', (donnees) => {
      try {
        const m = lireMessage(donnees.toString());
        if (!m) throw new ErreurRegle('Message illisible.');
        if (m.type === 'present') return;
        if (m.type === 'creer' || m.type === 'rejoindre') {
          if (place) throw new ErreurRegle('Tu es déjà dans un salon.');
          const salon = m.type === 'creer' ? nouveauSalon() : retrouver(m.code, m.sauvegarde);
          if (!salon) throw new ErreurRegle("Ce salon n'existe pas ou plus.");
          place = { salon, id: salon.entrer(m.nom, m.type === 'rejoindre' ? m.jeton : null, connexion) };
          if (m.type === 'creer') for (let i = 0; i < m.bots; i++) salon.ajouterBot(place.id);
          return;
        }
        if (!place) throw new ErreurRegle("Entre d'abord dans un salon.");
        if (m.type === 'lancer') place.salon.lancer(place.id, m.limite);
        else if (m.type === 'chat') place.salon.ecrire(place.id, m.texte);
        else if (m.type === 'ajouterBot') place.salon.ajouterBot(place.id);
        else if (m.type === 'exclure') place.salon.exclure(place.id, m.id);
        else if (m.type === 'veto') place.salon.veto(place.id);
        else if (m.type === 'dams') place.salon.dams(place.id, m.oui);
        else if (m.type === 'coup') place.salon.coup(place.id, m.coup);
        else place.salon.mancheSuivante(place.id);
      } catch (e) {
        if (!(e instanceof ErreurRegle)) console.error(e);
        const message = e instanceof ErreurRegle ? e.message : 'Erreur du serveur.';
        connexion.envoyer({ type: 'erreur', message, fatal: !place });
      }
    });
  });

  // Toutes les 30 s : repère les connexions mortes et oublie les salons vides depuis 2 h.
  const entretien = setInterval(() => {
    for (const ws of wss.clients) {
      if (!vivantes.delete(ws)) ws.terminate();
      else ws.ping();
    }
    for (const [code, s] of salons) if (s.videDepuis && Date.now() - s.videDepuis > 2 * HEURE) salons.delete(code);
  }, 30_000);
  http.on('close', () => clearInterval(entretien));

  return { http, salons };
}
