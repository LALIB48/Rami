// Un salon : ses membres, et la partie qu'ils jouent. Aucun réseau ici, ce qui le rend testable.

import { randomInt, randomUUID } from 'node:crypto';
import { creerPartie, ErreurRegle, jouer, JOUEURS_MAX, mancheSuivante, vuePour, type Coup, type Partie } from '../../moteur/src/index.ts';
import type { MessageServeur } from './protocole.ts';
import type { Coffre } from './sauvegarde.ts';

/** Ce dont le salon a besoin pour parler à un joueur. */
export type Connexion = { envoyer(m: MessageServeur): void; remplacer(): void };
type Membre = { id: string; nom: string; jeton: string; connexion: Connexion | null };

/** Ce qu'il faut garder d'un salon pour le reprendre plus tard. */
type Copie = {
  code: string; version: number; numero: number; donne: number;
  membres: Omit<Membre, 'connexion'>[]; partie: Partie | null;
};

const hasard = () => randomInt(2 ** 32) / 2 ** 32;

export class Salon {
  readonly code: string;
  membres: Membre[] = [];
  partie: Partie | null = null;
  /** Depuis quand le salon est vide, pour le supprimer plus tard. */
  videDepuis: number | null = Date.now();
  #numero = 0;
  #donne = 0;
  /** Nombre de coups joués dans ce salon : dit laquelle de deux copies est la plus récente. */
  #version = 0;
  /** Vrai si le salon vient d'une copie et que personne n'a rejoué depuis. */
  #repris = false;
  #coffre: Coffre;

  constructor(code: string, coffre: Coffre) {
    this.code = code;
    this.#coffre = coffre;
  }

  /** Recrée un salon à partir de la copie d'un joueur ; null si elle ne vaut rien pour ce code. */
  static reprendre(code: string, sauvegarde: string, coffre: Coffre): Salon | null {
    const copie = coffre.ouvrir(sauvegarde) as Copie | null;
    if (copie?.code !== code) return null;
    const salon = new Salon(code, coffre);
    salon.#charger(copie);
    return salon;
  }

  /** Un autre joueur avait peut-être une copie plus récente : on la prend, tant que rien n'a été rejoué. */
  completer(sauvegarde: string): void {
    if (!this.#repris) return;
    const copie = this.#coffre.ouvrir(sauvegarde) as Copie | null;
    if (copie?.code === this.code && copie.version > this.#version) this.#charger(copie);
  }

  #charger(copie: Copie): void {
    const connexion = (id: string) => this.membres.find((m) => m.id === id)?.connexion ?? null;
    this.membres = copie.membres.map((m) => ({ ...m, connexion: connexion(m.id) }));
    this.partie = copie.partie;
    this.#numero = copie.numero;
    this.#donne = copie.donne;
    this.#version = copie.version;
    this.#repris = true;
  }

  #copier(): string {
    const copie: Copie = {
      code: this.code, version: this.#version, numero: this.#numero, donne: this.#donne,
      membres: this.membres.map(({ id, nom, jeton }) => ({ id, nom, jeton })), partie: this.partie,
    };
    return this.#coffre.fermer(copie);
  }

  /** À appeler après chaque changement de la partie. */
  #avancer(): void {
    this.#version++;
    this.#repris = false;
    this.diffuser();
  }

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
    this.#avancer();
  }

  coup(id: string, coup: Coup): void {
    if (!this.partie) throw new ErreurRegle("La partie n'a pas commencé.");
    this.partie = jouer(this.partie, id, coup, hasard);
    this.#avancer();
  }

  mancheSuivante(id: string): void {
    if (!this.partie?.joueurs.some((j) => j.id === id)) throw new ErreurRegle('Tu ne joues pas cette partie.');
    this.partie = mancheSuivante(this.partie, hasard);
    this.#donne++;
    this.#avancer();
  }

  /** Envoie à chacun sa propre vue : personne ne reçoit les cartes d'un autre. */
  diffuser(): void {
    const membres = this.membres.map((m) => ({ id: m.id, nom: m.nom, connecte: !!m.connexion }));
    const sauvegarde = this.#copier();
    for (const m of this.membres) {
      m.connexion?.envoyer({
        type: 'etat', code: this.code, donne: this.#donne, hote: this.hote, membres, sauvegarde,
        vue: this.partie && vuePour(this.partie, m.id),
      });
    }
  }
}
