// Un salon : ses membres, et la partie qu'ils jouent. Aucun réseau ici, ce qui le rend testable.

import { randomInt, randomUUID } from 'node:crypto';
import { decider } from '../../bots/src/bot.ts';
import { ajouterJoueur, creerPartie, ErreurRegle, jouer, JOUEURS_MAX, mancheSuivante, retirerJoueur, vuePour, type Coup, type Partie } from '../../moteur/src/index.ts';
import { finirTour, nouveauChrono, pointer, type Chrono } from './chrono.ts';
import type { MessageChat, MessageServeur } from './protocole.ts';
import type { Coffre } from './sauvegarde.ts';

/** Ce dont le salon a besoin pour parler à un joueur. */
export type Connexion = { envoyer(m: MessageServeur): void; remplacer(): void };
type Membre = { id: string; nom: string; jeton: string; bot?: boolean; connexion: Connexion | null };
/** Un bot est toujours là ; un humain, seulement s'il est connecté. */
const present = (m: Membre) => !!m.bot || m.connexion !== null;

const NOMS_BOTS = ['Momo', 'Zineb', 'Hicham', 'Salma', 'Driss', 'Ghita'];
/** Le rythme des bots, en millisecondes. Les tests l'accélèrent. */
export const RYTHME = { min: 1000, max: 3000, suite: 900, distribution: 3500 };

/** Ce qu'il faut garder d'un salon pour le reprendre plus tard. */
type Copie = {
  code: string; version: number; numero: number; donne: number;
  membres: Omit<Membre, 'connexion'>[]; partie: Partie | null; chrono?: Chrono; chat?: MessageChat[];
};

/** Messages gardés pour ceux qui arrivent. */
const FIL = 50;
/** Au plus RAFALE messages par joueur sur FENETRE ms. */
const RAFALE = 8;
const FENETRE = 10_000;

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
  #chrono = nouveauChrono(Date.now());
  #chat: MessageChat[] = [];
  /** Les coups que les bots s'apprêtent à jouer. */
  #minuteries = new Map<string, NodeJS.Timeout>();
  /** Les bots ne jouent pas avant que les cartes soient distribuées à l'écran. */
  #finDistribution = 0;
  /** Ids de ceux qui ont voté oui pour recommencer ; null s'il n'y a pas de vote. */
  #vote: Set<string> | null = null;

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
    this.#chat = copie.chat ?? [];
    this.#chrono = copie.chrono ?? nouveauChrono(Date.now());
    this.#numero = copie.numero;
    this.#donne = copie.donne;
    this.#version = copie.version;
    this.#repris = true;
  }

  #copier(): string {
    const copie: Copie = {
      code: this.code, version: this.#version, numero: this.#numero, donne: this.#donne,
      membres: this.membres.map(({ id, nom, jeton, bot }) => ({ id, nom, jeton, bot })), partie: this.partie,
      chrono: this.#chrono, chat: this.#chat,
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
      if (meme && present(meme)) throw new ErreurRegle('Ce pseudo est déjà pris dans ce salon.');
      membre = meme; // déconnecté : on lui rend sa place
      if (membre) membre.jeton = randomUUID();
    }
    if (!membre) {
      if (!this.partie) this.membres = this.membres.filter(present);
      if (this.membres.length >= JOUEURS_MAX) throw new ErreurRegle('Ce salon est complet.');
      membre = { id: `j${++this.#numero}`, nom, jeton: randomUUID(), connexion: null };
      this.membres.push(membre);
    }
    membre.connexion?.remplacer();
    membre.connexion = connexion;
    this.videDepuis = null;
    connexion.envoyer({ type: 'bienvenue', code: this.code, id: membre.id, jeton: membre.jeton });
    connexion.envoyer({ type: 'chat', messages: this.#chat, historique: true });
    if (!this.#asseoir(membre)) this.diffuser();
    return membre.id;
  }

  ajouterBot(id: string): void {
    if (id !== this.hote) throw new ErreurRegle("Seul l'hôte peut ajouter un bot.");
    if (!this.partie) this.membres = this.membres.filter(present);
    if (this.membres.length >= JOUEURS_MAX) throw new ErreurRegle('La table est complète.');
    const pris = new Set(this.membres.map((m) => m.nom));
    const nom = NOMS_BOTS.map((n) => `Bot ${n}`).find((n) => !pris.has(n))!;
    const bot: Membre = { id: `j${++this.#numero}`, nom, jeton: randomUUID(), bot: true, connexion: null };
    this.membres.push(bot);
    if (!this.#asseoir(bot)) this.diffuser();
  }

  /** Prépare le prochain coup de chaque bot dont c'est le tour. Sans humain connecté, tout s'arrête. */
  #reveillerBots(): void {
    const m = this.partie?.manche;
    for (const { id, bot } of this.membres) {
      const place = bot && this.hote && m && !m.resultat ? m.places.find((p) => p.id === id) : undefined;
      const aFaire = place && (place.carteDuTour !== null || vuePour(this.partie!, id).peutPiocher);
      if (!aFaire) {
        clearTimeout(this.#minuteries.get(id));
        this.#minuteries.delete(id);
      } else if (!this.#minuteries.has(id)) {
        // Il réfléchit avant de prendre une carte et avant de jouer, puis enchaîne plus vite.
        const enchaine = place.vientDeTaller || place.aTalle;
        const delai = enchaine ? RYTHME.suite : RYTHME.min + Math.random() * (RYTHME.max - RYTHME.min);
        const attente = Math.max(this.#finDistribution - Date.now(), 0) + delai;
        this.#minuteries.set(id, setTimeout(() => this.#jouerBot(id), attente).unref());
      }
    }
  }

  #jouerBot(id: string): void {
    this.#minuteries.delete(id);
    if (!this.partie) return;
    const coup = decider(vuePour(this.partie, id), id);
    if (!coup) return; // il attend les autres : le prochain changement le réveillera
    try {
      this.coup(id, coup);
    } catch (e) {
      // Ne devrait jamais arriver. On joue alors le coup le plus simple pour ne pas bloquer la table.
      console.error('Coup de bot refusé', coup, e);
      const place = this.partie.manche.places.find((p) => p.id === id);
      if (place?.doitPoser) {
        this.coup(id, { type: 'rendre' });
        this.coup(id, { type: 'piocher' });
      } else if (place?.carteDuTour && place.main.length > 1) this.coup(id, { type: 'jeter', carte: place.carteDuTour });
    }
  }

  /** Fait entrer dans la partie en cours un membre qui n'y est pas encore. Rend vrai si c'est fait. */
  #asseoir({ id, nom }: Membre): boolean {
    if (!this.partie || this.partie.vainqueur || this.partie.joueurs.some((j) => j.id === id)) return false;
    this.partie = ajouterJoueur(this.partie, { id, nom });
    this.#avancer();
    this.#annoncer(`${nom} arrive avec ${this.partie.joueurs.at(-1)!.score} points et jouera à la prochaine manche.`);
    return true;
  }

  #annoncer(message: string): void {
    for (const m of this.membres) m.connexion?.envoyer({ type: 'info', message });
  }

  sortir(id: string, connexion: Connexion): void {
    const membre = this.membres.find((m) => m.id === id);
    if (membre?.connexion !== connexion) return; // déjà remplacée par une plus récente
    membre.connexion = null;
    if (!this.hote) this.videDepuis = Date.now();
    this.#depouiller(); // son vote n'est plus attendu
    this.diffuser();
  }

  lancer(id: string, limite: number): void {
    if (id !== this.hote) throw new ErreurRegle("Seul l'hôte peut lancer la partie.");
    if (this.partie && !this.partie.vainqueur) throw new ErreurRegle('Partie en cours : il faut un vote pour recommencer.');
    this.#commencer(limite);
  }

  /** Lance une partie avec les membres connectés. */
  #commencer(limite: number): void {
    const presents = this.membres.filter(present);
    this.partie = creerPartie(presents, limite, hasard);
    this.#chrono = nouveauChrono(Date.now());
    this.membres = presents;
    this.#vote = null;
    this.#finDistribution = Date.now() + RYTHME.distribution;
    this.#donne++;
    this.#avancer();
  }

  /** L'hôte retire quelqu'un, présent ou non. La partie continue sans lui. */
  exclure(id: string, cible: string): void {
    if (id !== this.hote) throw new ErreurRegle("Seul l'hôte peut retirer un joueur.");
    if (id === cible) throw new ErreurRegle('Tu ne peux pas te retirer toi-même.');
    const membre = this.membres.find((m) => m.id === cible);
    if (!membre) throw new ErreurRegle("Ce joueur n'est plus là.");
    if (this.partie?.joueurs.some((j) => j.id === cible) && !this.partie.vainqueur) {
      pointer(this.#chrono, this.partie, Date.now());
      this.partie = retirerJoueur(this.partie, cible, hasard);
    }
    this.membres = this.membres.filter((m) => m !== membre);
    membre.connexion?.envoyer({ type: 'erreur', message: "L'hôte t'a retiré de la partie.", fatal: true });
    membre.connexion?.remplacer();
    if (!this.#depouiller()) this.#avancer();
    this.#annoncer(`${membre.nom} a été retiré de la partie.`);
  }

  /** « Dams » : le premier oui ouvre le vote, un non l'annule, et le dernier oui recommence la partie. */
  dams(id: string, oui: boolean): void {
    if (!this.partie || this.partie.vainqueur) throw new ErreurRegle("Il n'y a pas de partie à recommencer.");
    const nom = this.membres.find((m) => m.id === id)?.nom;
    if (!nom) throw new ErreurRegle('Tu ne fais plus partie de ce salon.');
    if (!oui) {
      if (!this.#vote) return;
      this.#vote = null;
      this.diffuser();
      return this.#annoncer(`${nom} a voté non : la partie continue.`);
    }
    if (this.membres.filter(present).length < 2) throw new ErreurRegle('Il faut être au moins deux pour recommencer.');
    this.#vote ??= new Set();
    this.#vote.add(id);
    if (!this.#depouiller()) this.diffuser();
  }

  ecrire(id: string, brut: string): void {
    const membre = this.membres.find((m) => m.id === id);
    const texte = brut.replace(/\s+/g, ' ').trim();
    if (!membre || !texte) return;
    const quand = Date.now();
    if (this.#chat.filter((m) => m.de === id && quand - m.quand < FENETRE).length >= RAFALE) {
      throw new ErreurRegle('Doucement sur le chat, attends quelques secondes.');
    }
    const message: MessageChat = { de: id, nom: membre.nom, texte, quand };
    this.#chat = [...this.#chat, message].slice(-FIL);
    for (const m of this.membres) m.connexion?.envoyer({ type: 'chat', messages: [message], historique: false });
  }

  /** Recommence si tous les connectés ont voté oui. Rend vrai si c'est le cas. */
  #depouiller(): boolean {
    const votants = this.membres.filter((m) => m.connexion); // les bots suivent
    if (!this.partie || !this.#vote || !votants.length || this.membres.filter(present).length < 2) return false;
    if (!votants.every((m) => this.#vote!.has(m.id))) return false;
    this.#commencer(this.partie.limite);
    this.#annoncer('Tout le monde a voté oui : on recommence à zéro.');
    return true;
  }

  coup(id: string, coup: Coup): void {
    if (!this.partie) throw new ErreurRegle("La partie n'a pas commencé.");
    const avant = this.partie;
    this.partie = jouer(avant, id, coup, hasard);
    pointer(this.#chrono, avant, Date.now());
    if (coup.type === 'jeter' || coup.type === 'finir') finirTour(this.#chrono, id);
    this.#avancer();
  }

  mancheSuivante(id: string): void {
    if (!this.partie?.joueurs.some((j) => j.id === id)) throw new ErreurRegle('Tu ne joues pas cette partie.');
    const avant = this.partie;
    this.partie = mancheSuivante(avant, hasard);
    this.#finDistribution = Date.now() + RYTHME.distribution;
    pointer(this.#chrono, avant, Date.now());
    this.#chrono.manches++;
    for (const t of Object.values(this.#chrono.joueurs)) t.enCours = 0; // tours coupés par la fin de la manche
    this.#donne++;
    this.#avancer();
  }

  /** Envoie à chacun sa propre vue : personne ne reçoit les cartes d'un autre. */
  diffuser(): void {
    const membres = this.membres.map((m) => ({ id: m.id, nom: m.nom, connecte: present(m), bot: !!m.bot }));
    const sauvegarde = this.#copier();
    const presents = this.membres.filter((m) => m.connexion).map((m) => m.id);
    const vote = this.#vote && {
      oui: presents.filter((id) => this.#vote!.has(id)), attendus: presents.filter((id) => !this.#vote!.has(id)),
    };
    for (const m of this.membres) {
      m.connexion?.envoyer({
        type: 'etat', code: this.code, donne: this.#donne, hote: this.hote, membres, sauvegarde, vote, temps: this.#chrono,
        vue: this.partie && vuePour(this.partie, m.id),
      });
    }
    this.#reveillerBots();
  }
}
