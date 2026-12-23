// Le caractère des bots : ce qu'ils écrivent dans le chat, leurs Dams et leurs vetos.
// Rien ici ne change leur façon de jouer, qui est dans bot.ts.

import type { Vue } from '../../moteur/src/index.ts';
import { noter, REPERES } from './juger.ts';
import { REPLIQUES, type Moment } from './repliques.ts';

/** Ce que le salon permet aux bots. */
export type Table = {
  /** Les bots assis à la table. */
  bots(): { id: string; nom: string }[];
  nom(id: string): string;
  /** Ce que voit ce joueur ; null s'il n'y a pas de partie. */
  vue(id: string): Vue | null;
  /** Vrai si un humain est là pour lire. */
  ecoute(): boolean;
  ecrire(id: string, texte: string): void;
  /** Numéro de la distribution : change quand les cartes sont redistribuées. */
  donne(): number;
  voteOuvert(): boolean;
  dams(id: string, oui: boolean): void;
  veto(id: string): void;
};

/** Durées en millisecondes. Les tests les raccourcissent. */
export const TEMPS_PAROLE = { min: 900, max: 2800, silence: 5000, lenteur: 30_000 };

const entre = (a: number, b: number, hasard: () => number) => a + hasard() * (b - a);

/** Quelqu'un vient de faire quelque chose. `moi` : ce qu'il dit s'il est un bot. `autres` : ce que disent les bots. */
type Evenement = { qui?: string; moi?: Moment; autres?: Moment; total?: number | null; chance: number; important?: boolean };

export class Ambiance {
  #table: Table;
  #hasard: () => number;
  #dernierMot = 0;
  /** Les dernières phrases dites, pour ne pas radoter. */
  #dites: string[] = [];
  #attente: NodeJS.Timeout | undefined;

  constructor(table: Table, hasard: () => number = Math.random) {
    this.#table = table;
    this.#hasard = hasard;
  }

  // --- Parler ---

  /** Une réaction à ce qui vient de se passer, ou pas : ils ne commentent pas tout. */
  reagir({ qui, moi, autres, total, chance, important = false }: Evenement): void {
    if (this.#hasard() > chance) return;
    const bots = this.#table.bots();
    const acteur = moi && bots.find((b) => b.id === qui);
    const spectateurs = autres ? bots.filter((b) => b.id !== qui) : [];
    // Celui qui agit parle plus souvent que ceux qui regardent
    const parleur = acteur && (!spectateurs.length || this.#hasard() < .6) ? acteur
      : spectateurs[Math.floor(this.#hasard() * spectateurs.length)];
    if (parleur) this.#dire(parleur.id, parleur === acteur ? moi! : autres!, { qui, total, important });
  }

  /** Un bot précis dit quelque chose, après un petit temps. */
  #dire(bot: string, moment: Moment, o: { qui?: string; total?: number | null; important?: boolean; delai?: number } = {}): void {
    this.#plusTard(o.delai ?? entre(TEMPS_PAROLE.min, TEMPS_PAROLE.max, this.#hasard), () => {
      const maintenant = Date.now();
      if (!o.important && maintenant - this.#dernierMot < TEMPS_PAROLE.silence) return; // sinon ils parlent tous à la fois
      const neuves = REPLIQUES[moment].filter((r) => !this.#dites.includes(r));
      const liste = neuves.length ? neuves : REPLIQUES[moment];
      const replique = liste[Math.floor(this.#hasard() * liste.length)]!;
      this.#dites = [...this.#dites, replique].slice(-25);
      this.#dernierMot = maintenant;
      const nom = o.qui ? this.#table.nom(o.qui).replace(/^Bot /, '') : '';
      this.#table.ecrire(bot, replique.replaceAll('{nom}', nom).replaceAll('{total}', String(o.total ?? '')));
    });
  }

  /** Un humain a écrit. On lui répond s'il parle d'un bot, ou de Dams. */
  entendre(qui: string, texte: string): void {
    const bots = this.#table.bots();
    if (!bots.length) return;
    const appele = bots.find((b) => new RegExp(`\\b${b.nom.replace(/^Bot /, '')}\\b`, 'i').test(texte));
    const bot = appele ?? bots[Math.floor(this.#hasard() * bots.length)]!;
    if (/\bdams\b/i.test(texte)) {
      if (this.#hasard() < .7) this.#dire(bot.id, this.#veutDams(bot.id) ? 'damsJeVeuxBien' : 'damsNon', { qui, important: true });
    } else if (appele || /\bbots?\b/i.test(texte)) {
      if (this.#hasard() < .75) this.#dire(bot.id, 'onMeParle', { qui, important: true });
    }
  }

  /** À appeler à chaque changement : si plus rien ne bouge et qu'on attend un humain, un bot s'impatiente. Une fois. */
  attendre(humain: string | null): void {
    clearTimeout(this.#attente);
    if (!humain) return;
    this.#attente = setTimeout(() => {
      if (this.#table.ecoute()) this.reagir({ qui: humain, autres: 'lent', chance: .6 });
    }, TEMPS_PAROLE.lenteur).unref();
  }

  // --- Dams et veto ---

  /** Les cartes viennent d'être données : chacun regarde sa main. `dans` : le temps de la distribution à l'écran. */
  regarderMain(dans: number): void {
    const donne = this.#table.donne();
    for (const { id } of this.#table.bots()) {
      const vue = this.#table.vue(id);
      if (!vue?.main.length) continue;
      const note = noter(vue.main);
      const encore = (agir: () => void) => () => { if (this.#table.donne() === donne) agir(); };
      if (vue.veto === 'doubles' && note < 17) { // quatre jokers, par contre, ça se garde
        this.#plusTard(dans + entre(500, 1800, this.#hasard), encore(() => this.#table.veto(id)));
        continue;
      }
      const delai = dans + entre(600, 5000, this.#hasard);
      const d = this.#hasard();
      const lancer = () => { if (!this.#table.voteOuvert()) this.#table.dams(id, true); };
      const reclamer = (fois: number) => {
        for (let i = 0; i < fois; i++) this.#plusTard(delai + i * entre(700, 1600, this.#hasard), encore(() => this.#dire(id, 'dams', { delai: 0, important: true })));
      };
      if (note < REPERES.mauvaise) {
        if (d < .3) this.#plusTard(delai, encore(lancer));
        else if (d < .55) reclamer(1 + Math.floor(this.#hasard() * 3)); // il spamme sans oser lancer le vote
        else if (d < .75) this.#dire(id, 'mauvaiseMain', { delai });
      } else if (note >= REPERES.bonne) { // le bluff : faire croire que sa main est nulle
        if (d < .02) this.#plusTard(delai, encore(lancer));
        else if (d < .1) reclamer(1);
        else if (d < .13) this.#dire(id, 'mauvaiseMain', { delai });
      }
    }
  }

  /** Un vote est ouvert : les bots qui n'ont pas répondu se décident, d'après leur main. */
  voter(attendus: readonly string[]): void {
    const donne = this.#table.donne();
    for (const { id } of this.#table.bots().filter((b) => attendus.includes(b.id))) {
      const oui = this.#veutDams(id);
      this.#plusTard(entre(TEMPS_PAROLE.min, TEMPS_PAROLE.max * 1.3, this.#hasard), () => {
        if (this.#table.voteOuvert() && this.#table.donne() === donne) this.#table.dams(id, oui);
      });
    }
  }

  #veutDams(id: string): boolean {
    const vue = this.#table.vue(id);
    if (!vue || vue.joueurs.find((j) => j.id === id)?.aTalle) return false; // il a posé : hors de question
    const note = noter(vue.main);
    let chance = note < REPERES.mauvaise ? .95 : note < REPERES.moyenne ? .75 : note < REPERES.bonne ? .3 : .04;
    if (vue.record !== null && note < REPERES.bonne) chance += .2; // quelqu'un a tallé : ça sent les 100 points
    return this.#hasard() < chance;
  }

  #plusTard(delai: number, agir: () => void): void {
    setTimeout(() => {
      if (!this.#table.ecoute()) return;
      try { agir(); } catch { /* trop tard : la manche ou le vote est passé */ }
    }, delai).unref();
  }
}
