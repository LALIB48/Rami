// Un salon : ses membres, et la partie qu'ils jouent. Aucun réseau ici, ce qui le rend testable.

import { randomInt, randomUUID } from 'node:crypto';
import { Ambiance } from '../../bots/src/ambiance.ts';
import { decider } from '../../bots/src/bot.ts';
import { ajouterJoueur, creerPartie, ErreurRegle, jouer, JOUEURS_MAX, mancheSuivante, mettreVeto, rejouerManche, retirerJoueur, vuePour, type Coup, type Partie } from '../../moteur/src/index.ts';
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
export const RYTHME = { min: 2500, max: 4500, suite: 2200, distribution: 3500 };
/** Un vote auquel il manque des réponses s'annule au bout de ce temps. */
const DUREE_VOTE = 30_000;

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
  /** Ids de ceux qui ont voté oui pour rejouer la manche ; null s'il n'y a pas de vote. */
  #vote: Set<string> | null = null;
  #finVote: NodeJS.Timeout | undefined;
  #ambiance = new Ambiance({
    bots: () => this.membres.filter((m) => m.bot),
    nom: (id) => this.membres.find((m) => m.id === id)?.nom ?? '',
    vue: (id) => this.partie && vuePour(this.partie, id),
    ecoute: () => this.hote !== null,
    ecrire: (id, texte) => this.#publier(id, texte),
    donne: () => this.#donne,
    voteOuvert: () => this.#vote !== null,
    dams: (id, oui) => this.dams(id, oui),
    veto: (id) => this.veto(id),
  });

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
    if (this.#botsHesitent()) return; // ils répondent d'abord au vote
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
    if (!this.partie || this.#botsHesitent()) return;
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
    this.#ambiance.reagir({ qui: id, autres: 'arrivee', chance: .6 });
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
    if (this.partie && !this.partie.vainqueur) throw new ErreurRegle('Une partie est déjà en cours.');
    this.#commencer(limite);
  }

  /** Lance une partie avec les membres connectés. */
  #commencer(limite: number): void {
    const presents = this.membres.filter(present);
    this.partie = creerPartie(presents, limite, hasard);
    this.#chrono = nouveauChrono(Date.now());
    this.membres = presents;
    this.#distribuee();
  }

  /** Les cartes viennent d'être distribuées. */
  #distribuee(): void {
    this.#fermerVote();
    this.#finDistribution = Date.now() + RYTHME.distribution;
    this.#donne++;
    this.#avancer();
    this.#ambiance.regarderMain(RYTHME.distribution);
  }

  /** Remplace la manche en cours par une autre, qu'elle soit finie ou annulée. */
  #nouvelleManche(suite: Partie): void {
    pointer(this.#chrono, this.partie!, Date.now());
    for (const t of Object.values(this.#chrono.joueurs)) t.enCours = 0; // tours coupés
    this.partie = suite;
    this.#distribuee();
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

  // --- Dams et veto : la manche est rejouée, les scores ne bougent pas ---

  /** Ceux qui votent : les joueurs de la manche qui sont là, bots compris. */
  #votants(): Membre[] {
    return this.membres.filter((m) => present(m) && this.partie?.manche.places.some((p) => p.id === m.id));
  }

  /** Vrai tant qu'un bot n'a pas répondu au vote en cours. */
  #botsHesitent(): boolean {
    return this.#vote !== null && this.#votants().some((m) => m.bot && !this.#vote!.has(m.id));
  }

  #fermerVote(): void {
    this.#vote = null;
    clearTimeout(this.#finVote);
  }

  /** Le premier oui ouvre le vote, un non l'annule, et le dernier oui fait rejouer la manche. */
  dams(id: string, oui: boolean): void {
    if (!this.partie || this.partie.manche.resultat) throw new ErreurRegle("Il n'y a pas de manche à rejouer.");
    const votant = this.#votants().find((m) => m.id === id);
    if (!votant) throw new ErreurRegle('Seuls ceux qui jouent la manche peuvent voter.');
    if (!oui) {
      if (!this.#vote) return;
      this.#fermerVote();
      this.diffuser();
      this.#annoncer(`${votant.nom} a voté non : la manche continue.`);
      return this.#ambiance.reagir({ qui: id, autres: 'damsRefuse', chance: .5 });
    }
    const nouveau = !this.#vote;
    this.#vote ??= new Set();
    this.#vote.add(id);
    if (this.#depouiller()) return;
    if (nouveau) {
      this.#ambiance.voter(this.#votants().map((m) => m.id).filter((x) => x !== id));
      this.#finVote = setTimeout(() => {
        this.#fermerVote();
        this.diffuser();
        this.#annoncer('Tout le monde n’a pas répondu au Dams : la manche continue.');
      }, DUREE_VOTE).unref();
    }
    this.diffuser();
  }

  /** Rejoue la manche si tous les votants ont dit oui. Rend vrai si c'est le cas. */
  #depouiller(): boolean {
    if (!this.partie || !this.#vote || !this.hote) return false;
    if (!this.#votants().every((m) => this.#vote!.has(m.id))) return false;
    this.#nouvelleManche(rejouerManche(this.partie, hasard));
    this.#annoncer('Dams ! On rejoue la manche, les scores ne bougent pas.');
    this.#ambiance.reagir({ autres: 'damsAccepte', chance: .6 });
    return true;
  }

  veto(id: string): void {
    const motif = this.partie && vuePour(this.partie, id).veto;
    if (!motif) throw new ErreurRegle('Tu ne peux pas mettre de veto.');
    const nom = this.membres.find((m) => m.id === id)?.nom;
    this.#nouvelleManche(mettreVeto(this.partie!, id, hasard));
    this.#annoncer(`Veto de ${nom} (${motif === 'jokers' ? 'quatre jokers' : 'trois doubles et un joker'}) : on rejoue la manche.`);
    this.#ambiance.reagir({ qui: id, autres: 'veto', chance: .7 });
  }

  // --- Chat ---

  ecrire(id: string, brut: string): void {
    const membre = this.membres.find((m) => m.id === id);
    const texte = brut.replace(/\s+/g, ' ').trim();
    if (!membre || !texte) return;
    const quand = Date.now();
    if (this.#chat.filter((m) => m.de === id && quand - m.quand < FENETRE).length >= RAFALE) {
      throw new ErreurRegle('Doucement sur le chat, attends quelques secondes.');
    }
    this.#publier(id, texte);
    this.#ambiance.entendre(id, texte);
  }

  #publier(id: string, texte: string): void {
    const membre = this.membres.find((m) => m.id === id);
    if (!membre) return;
    const message: MessageChat = { de: id, nom: membre.nom, texte, quand: Date.now() };
    this.#chat = [...this.#chat, message].slice(-FIL);
    for (const m of this.membres) m.connexion?.envoyer({ type: 'chat', messages: [message], historique: false });
  }

  coup(id: string, coup: Coup): void {
    if (!this.partie) throw new ErreurRegle("La partie n'a pas commencé.");
    const avant = this.partie;
    this.partie = jouer(avant, id, coup, hasard);
    pointer(this.#chrono, avant, Date.now());
    if (coup.type === 'jeter' || coup.type === 'finir') finirTour(this.#chrono, id);
    this.#avancer();
    this.#commenter(avant, id, coup);
  }

  /** Dit aux bots ce qui vient de se passer, pour qu'ils réagissent. */
  #commenter(avant: Partie, qui: string, coup: Coup): void {
    const a = this.#ambiance;
    const apres = this.partie!;
    const { resultat } = apres.manche;
    const total = apres.manche.record;
    if (resultat) {
      this.#fermerVote();
      if (apres.vainqueur) return a.reagir({ qui: apres.vainqueur, moi: 'jeGagne', autres: 'ilFinit', chance: 1, important: true });
      if (!resultat.gagnant) return a.reagir({ autres: 'mancheNulle', chance: 1, important: true });
      a.reagir({ qui, moi: 'jeFinis', autres: resultat.double ? 'finDouble' : 'ilFinit', chance: .95, important: true });
      const elimine = apres.joueurs.find((j) => j.elimine && !avant.joueurs.find((x) => x.id === j.id)!.elimine);
      if (elimine) a.reagir({ qui: elimine.id, moi: 'jeSuisElimine', chance: 1, important: true });
    } else if (coup.type === 'taller' && total !== avant.manche.record) a.reagir({ qui, moi: 'jeTalle', autres: 'ilTalle', total, chance: .75 });
    else if (coup.type === 'echangerJoker') a.reagir({ qui, moi: 'jokerPris', autres: 'jokerPris', chance: .5 });
    else if (coup.type === 'ramasser') {
      const jeteur = avant.manche.places.find((p) => p.defausse.some((c) => c.id === avant.manche.offre));
      if (jeteur) a.reagir({ qui: jeteur.id, moi: 'onMeRamasse', chance: .5 });
    } else if (coup.type === 'jeter') {
      const carte = avant.manche.places.find((p) => p.id === qui)!.main.find((c) => c.id === coup.carte);
      if (carte?.joker) a.reagir({ qui, autres: 'jokerJete', chance: .8 });
    }
  }

  mancheSuivante(id: string): void {
    if (!this.partie?.joueurs.some((j) => j.id === id)) throw new ErreurRegle('Tu ne joues pas cette partie.');
    const suite = mancheSuivante(this.partie, hasard);
    this.#chrono.manches++;
    this.#nouvelleManche(suite);
  }

  /** L'humain que toute la table attend, s'il y en a un. */
  #humainAttendu(): string | null {
    const m = this.partie?.manche;
    if (!m || m.resultat) return null;
    const id = m.places[m.attendDonneur ? 0 : m.prochain]!.id;
    return this.membres.some((x) => x.id === id && x.connexion) ? id : null;
  }

  /** Envoie à chacun sa propre vue : personne ne reçoit les cartes d'un autre. */
  diffuser(): void {
    const membres = this.membres.map((m) => ({ id: m.id, nom: m.nom, connecte: present(m), bot: !!m.bot }));
    const sauvegarde = this.#copier();
    const presents = this.#vote ? this.#votants().map((m) => m.id) : [];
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
    this.#ambiance.attendre(this.#humainAttendu());
  }
}
