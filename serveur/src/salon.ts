// Un salon : ses membres, et la partie qu'ils jouent. Aucun réseau ici, ce qui le rend testable.

import { randomInt, randomUUID } from 'node:crypto';
import { creerPartie, ErreurRegle, jouer, JOUEURS_MAX, mancheSuivante, vuePour, type Coup, type Partie } from '../../moteur/src/index.ts';
import type { MessageServeur } from './protocole.ts';

/** Ce dont le salon a besoin pour parler à un joueur. */
export type Connexion = { envoyer(m: MessageServeur): void; remplacer(): void };
type Membre = { id: string; nom: string; jeton: string; connexion: Connexion | null };

const hasard = () => randomInt(2 ** 32) / 2 ** 32;

export class Salon {
  readonly code: string;
  membres: Membre[] = [];
  partie: Partie | null = null;
  /** Depuis quand le salon est vide, pour le supprimer plus tard. */
  videDepuis: number | null = Date.now();
  #numero = 0;
  #donne = 0;

  constructor(code: string) { this.code = code; }

  /** L'hôte est le plus ancien membre connecté : il change donc tout seul s'il part. */
  get hote(): string | null { return this.membres.find((m) => m.connexion)?.id ?? null; }

  /** Entre dans le salon, ou y reprend sa place. Rend l'id du joueur. */
  entrer(nomBrut: string, jeton: string | null, connexion: Connexion): string {
    const nom = nomBrut.trim().slice(0, 20);
    if (!nom) throw new ErreurRegle('Choisis un pseudo.');
    let membre = jeton ? this.membres.find((m) => m.jeton === jeton) : undefined;
    if (!membre) {
      const meme = this.membres.find((m) => m.nom.toLowerCase() === nom.toLowerCase());
      if (meme?.connexion) throw new ErreurRegle('Ce pseudo est déjà pris dans ce salon.');
      membre = meme; // déconnecté : on lui rend sa place
      if (membre) membre.jeton = randomUUID();
    }
    if (!membre) {
      if (!this.partie) this.membres = this.membres.filter((m) => m.connexion);
      if (this.membres.length >= JOUEURS_MAX) throw new ErreurRegle('Ce salon est complet.');
      membre = { id: `j${++this.#numero}`, nom, jeton: randomUUID(), connexion: null };
      this.membres.push(membre);
    }
    membre.connexion?.remplacer();
    membre.connexion = connexion;
    this.videDepuis = null;
    connexion.envoyer({ type: 'bienvenue', code: this.code, id: membre.id, jeton: membre.jeton });
    this.diffuser();
    return membre.id;
  }

  sortir(id: string, connexion: Connexion): void {
    const membre = this.membres.find((m) => m.id === id);
    if (membre?.connexion !== connexion) return; // déjà remplacée par une plus récente
    membre.connexion = null;
    if (!this.hote) this.videDepuis = Date.now();
    this.diffuser();
  }

  /** Lance une partie avec les membres connectés. En cours de jeu, cela recommence tout. */
  lancer(id: string, limite: number): void {
    if (id !== this.hote) throw new ErreurRegle("Seul l'hôte peut lancer la partie.");
    const presents = this.membres.filter((m) => m.connexion);
    this.partie = creerPartie(presents, limite, hasard);
    this.membres = presents;
    this.#donne++;
    this.diffuser();
  }

  coup(id: string, coup: Coup): void {
    if (!this.partie) throw new ErreurRegle("La partie n'a pas commencé.");
    this.partie = jouer(this.partie, id, coup, hasard);
    this.diffuser();
  }

  mancheSuivante(id: string): void {
    if (!this.partie?.joueurs.some((j) => j.id === id)) throw new ErreurRegle('Tu ne joues pas cette partie.');
    this.partie = mancheSuivante(this.partie, hasard);
    this.#donne++;
    this.diffuser();
  }

  /** Envoie à chacun sa propre vue : personne ne reçoit les cartes d'un autre. */
  diffuser(): void {
    const membres = this.membres.map((m) => ({ id: m.id, nom: m.nom, connecte: !!m.connexion }));
    for (const m of this.membres) {
      m.connexion?.envoyer({
        type: 'etat', code: this.code, donne: this.#donne, hote: this.hote, membres,
        vue: this.partie && vuePour(this.partie, m.id),
      });
    }
  }
}
