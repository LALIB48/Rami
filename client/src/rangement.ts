// La main du joueur telle qu'il la range : ordre, groupes, curseur et sélection.
// Aucun affichage ici. Les cartes sont désignées par leur id.
//
// - Le curseur montre une carte ; les touches de cartes et les flèches le déplacent.
// - Les cartes sélectionnées sont « tenues » : les flèches les déplacent ensemble.
// - Pendant une collecte (double Espace), la sélection reste et c'est le curseur qui bouge,
//   pour aller chercher d'autres cartes. Un Espace simple ajoute la dernière et termine.
// - En mode groupe (`choix` non nul), Espace coche les cartes du futur groupe.
// - Un groupe reste collé. Une carte tenue seule s'y déplace ; arrivée au bord, elle emmène le groupe.
// - `defaire` annule le dernier rangement. Il ne touche jamais aux coups joués.

export class Rangement {
  ordre: string[] = [];
  groupes: string[][] = [];
  curseur: string | null = null;
  selection: string[] = [];
  collecte = false;
  choix: Set<string> | null = null;
  #passe: { ordre: string[]; groupes: string[][] }[] = [];

  /** Aligne la main sur celle du serveur. `carteDuTour` est sélectionnée si elle vient d'arriver. */
  synchroniser(ids: readonly string[], carteDuTour: string | null): void {
    const place = this.curseur ? this.ordre.indexOf(this.curseur) : 0;
    const debut = !this.ordre.length;
    const nouvelles = ids.filter((id) => !this.ordre.includes(id));
    this.ordre = [...this.ordre.filter((id) => ids.includes(id)), ...nouvelles];
    this.#nettoyer();
    this.selection = this.selection.filter((id) => ids.includes(id));
    if (!this.selection.length) this.collecte = false;
    for (const id of this.choix ?? []) if (!ids.includes(id)) this.choix!.delete(id);
    if (!this.curseur || !ids.includes(this.curseur)) {
      this.curseur = this.ordre[Math.min(Math.max(place, 0), this.ordre.length - 1)] ?? null;
    }
    // On ne casse pas une sélection de plusieurs cartes que le joueur est en train de faire.
    const libre = !this.choix && !this.collecte && this.selection.length < 2;
    if (!debut && libre && carteDuTour && nouvelles.includes(carteDuTour)) {
      this.curseur = carteDuTour;
      this.selection = [carteDuTour];
    }
  }

  /** Met le curseur sur la n-ième carte (à partir de 0). */
  aller(n: number): void {
    const id = this.ordre[n];
    if (!id) return;
    this.curseur = id;
    // Hors collecte, viser une autre carte relâche celles qu'on tenait, sans les déplacer.
    if (!this.collecte && !this.selection.includes(id)) this.selection = [];
  }

  /** Flèches : déplace les cartes tenues d'un cran, sinon le curseur. */
  avancer(sens: -1 | 1): void {
    if (this.selection.length && !this.collecte && !this.choix) return this.#noter(() => this.#deplacer(sens));
    const i = this.curseur ? this.ordre.indexOf(this.curseur) : -1;
    this.curseur = this.ordre[Math.min(Math.max(i + sens, 0), this.ordre.length - 1)] ?? null;
  }

  /** Espace ou clic : tient cette carte seule, ou relâche tout si elle était déjà tenue. */
  selectionner(id = this.curseur): void {
    if (!id || !this.ordre.includes(id)) return;
    this.curseur = id;
    if (this.choix) {
      if (!this.choix.delete(id)) this.choix.add(id);
    } else if (this.collecte) {
      if (!this.selection.includes(id)) this.selection.push(id);
      this.collecte = false;
    } else {
      this.selection = this.selection.includes(id) ? [] : [id];
    }
  }

  /** Ctrl + clic : ajoute ou retire une carte de la sélection. */
  basculer(id: string): void {
    if (this.choix) return this.selectionner(id);
    this.curseur = id;
    this.collecte = false;
    this.selection = this.selection.includes(id) ? this.selection.filter((x) => x !== id) : [...this.selection, id];
  }

  /**
   * Tient d'un coup tout le groupe d'une carte, ou le relâche s'il l'était déjà.
   * `ajouter` garde le reste de la sélection. Hors d'un groupe, c'est la carte seule.
   */
  selectionnerGroupe(id = this.curseur, ajouter = this.collecte): void {
    if (!id || !this.ordre.includes(id)) return;
    const groupe = this.groupeDe(id) ?? [id];
    this.curseur = id;
    if (this.choix) {
      for (const x of groupe) this.choix.add(x);
      return;
    }
    const autres = ajouter ? this.selection.filter((x) => !groupe.includes(x)) : [];
    const dejaTenu = groupe.every((x) => this.selection.includes(x)) && (ajouter || this.selection.length === groupe.length);
    this.selection = dejaTenu ? autres : [...autres, ...groupe];
    this.collecte = false;
  }

  /** Double Espace : garde la carte du curseur (ou son groupe) et laisse aller en chercher d'autres. */
  poursuivre(groupe = false): void {
    if (!this.curseur || this.choix) return;
    for (const id of (groupe && this.groupeDe(this.curseur)) || [this.curseur]) {
      if (!this.selection.includes(id)) this.selection.push(id);
    }
    this.collecte = true;
  }

  /**
   * Avec plusieurs cartes sélectionnées, les groupe d'un coup. Sinon, premier appui : mode groupe,
   * second appui : colle les cartes cochées. Le groupe prend la place de la carte la plus à gauche.
   * `arranger` peut remettre les cartes dans l'ordre d'un suivi.
   */
  grouper(arranger: (ids: string[]) => string[] = (x) => x): void {
    if (!this.choix && this.selection.length < 2) {
      this.choix = new Set();
      this.selection = [];
      this.collecte = false;
      return;
    }
    const choisies = this.choix ? [...this.choix] : this.selection;
    this.annuler();
    if (choisies.length < 2) return;
    // On retire d'abord les cartes de leurs anciens groupes, pour ne couper aucun bloc.
    const avant = this.blocs().findIndex((b) => b.some((id) => choisies.includes(id)));
    const blocs = this.blocs().map((b) => b.filter((id) => !choisies.includes(id)));
    const groupe = arranger(choisies);
    blocs.splice(avant, 0, groupe);
    this.#noter(() => {
      this.ordre = blocs.flat();
      this.groupes = [...this.groupes.map((g) => g.filter((id) => !choisies.includes(id))), groupe];
      this.#nettoyer();
    });
    this.curseur = groupe[0]!;
  }

  /** Sépare le groupe de la carte du curseur. */
  degrouper(): void {
    this.#noter(() => { this.groupes = this.groupes.filter((g) => !g.includes(this.curseur ?? '')); });
  }

  annuler(): void {
    this.choix = null;
    this.selection = [];
    this.collecte = false;
  }

  /** Trie les cartes seules ; les groupes restent collés, à gauche. */
  trier(comparer: (a: string, b: string) => number): void {
    const groupees = this.blocs().filter((b) => b.length > 1).flat();
    this.#noter(() => {
      this.ordre = [...groupees, ...this.ordre.filter((id) => !groupees.includes(id)).sort(comparer)];
    });
  }

  /**
   * Souris : pose la carte à côté de `cible`, ou à la fin si elle est nulle.
   * Si la carte fait partie de la sélection, toute la sélection suit.
   * À l'intérieur d'un groupe, cela change seulement l'ordre du groupe.
   */
  glisser(id: string, cible: string | null, apres = false): void {
    if (!this.ordre.includes(id)) return;
    const portees = this.selection.includes(id) ? this.selection : [id];
    const groupe = this.groupeDe(cible);
    if (cible && groupe && portees.every((x) => groupe.includes(x))) {
      if (portees.includes(cible)) return;
      const reste = groupe.filter((x) => !portees.includes(x));
      reste.splice(reste.indexOf(cible) + (apres ? 1 : 0), 0, ...groupe.filter((x) => portees.includes(x)));
      return this.#noter(() => this.#reordonner(groupe, reste));
    }
    const blocs = this.blocs();
    const bouge = (b: string[]) => b.some((x) => portees.includes(x));
    if (cible && bouge(blocs.find((b) => b.includes(cible)) ?? [])) return;
    const autres = blocs.filter((b) => !bouge(b));
    const i = cible ? autres.findIndex((b) => b.includes(cible)) : autres.length;
    if (i < 0) return;
    autres.splice(cible && apres ? i + 1 : i, 0, ...blocs.filter(bouge));
    this.#noter(() => { this.ordre = autres.flat(); });
  }

  /** Annule le dernier rangement. Les cartes parties ou arrivées depuis sont respectées. Faux s'il n'y a rien à annuler. */
  defaire(): boolean {
    const avant = JSON.stringify([this.ordre, this.groupes]);
    for (let p = this.#passe.pop(); p; p = this.#passe.pop()) {
      const ici = this.ordre;
      this.ordre = [...p.ordre.filter((id) => ici.includes(id)), ...ici.filter((id) => !p.ordre.includes(id))];
      this.groupes = p.groupes;
      this.#nettoyer();
      if (JSON.stringify([this.ordre, this.groupes]) === avant) continue; // ne concernait que des cartes parties
      this.choix = null;
      this.collecte = false;
      return true;
    }
    return false;
  }

  groupeDe(id: string | null | undefined): string[] | undefined {
    return this.groupes.find((g) => g.includes(id ?? ''));
  }

  /** Ce qu'on veut poser sur la table : la sélection, ou tout le groupe d'une carte tenue seule. */
  visees(): string[] {
    return this.selection.length === 1 ? this.groupeDe(this.selection[0]) ?? this.selection : this.selection;
  }

  /** La main découpée en blocs : un groupe, ou une carte seule. */
  blocs(): string[][] {
    const blocs: string[][] = [];
    const vues = new Set<string>();
    for (const id of this.ordre) {
      if (vues.has(id)) continue;
      const bloc = [...(this.groupeDe(id) ?? [id])];
      bloc.forEach((x) => vues.add(x));
      blocs.push(bloc);
    }
    return blocs;
  }

  /** Avance d'un cran. Des cartes éparpillées se rejoignent d'abord, du côté où l'on va. */
  #deplacer(sens: -1 | 1): void {
    const seule = this.selection.length === 1 ? this.selection[0]! : null;
    const groupe = this.groupeDe(seule);
    if (seule && groupe) {
      const i = groupe.indexOf(seule);
      const voisine = groupe[i + sens];
      if (voisine) return this.#reordonner(groupe, groupe.with(i, voisine).with(i + sens, seule));
    }
    const blocs = this.blocs();
    const tenu = (b: string[]) => b.some((id) => this.selection.includes(id));
    const autres = blocs.filter((b) => !tenu(b));
    const avant = blocs.findIndex(tenu);
    const apres = blocs.slice(0, blocs.findLastIndex(tenu)).filter((b) => !tenu(b)).length;
    const colles = avant === apres;
    const i = colles ? Math.min(Math.max(avant + sens, 0), autres.length) : sens < 0 ? avant : apres;
    autres.splice(i, 0, ...blocs.filter(tenu));
    this.ordre = autres.flat();
  }

  #reordonner(groupe: string[], nouveau: string[]): void {
    this.groupes = this.groupes.map((g) => (g === groupe ? nouveau : g));
    this.ordre = this.blocs().flat();
  }

  /** Exécute un rangement et retient l'état d'avant, s'il a changé quelque chose. */
  #noter(ranger: () => void): void {
    const { ordre, groupes } = this;
    ranger();
    if (JSON.stringify([ordre, groupes]) === JSON.stringify([this.ordre, this.groupes])) return;
    this.#passe.push({ ordre, groupes });
    if (this.#passe.length > 100) this.#passe.shift();
  }

  /** Oublie les cartes parties, et les groupes réduits à une carte. */
  #nettoyer(): void {
    this.groupes = this.groupes
      .map((g) => g.filter((id) => this.ordre.includes(id)))
      .filter((g) => g.length > 1);
  }
}
