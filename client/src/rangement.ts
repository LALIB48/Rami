// La main du joueur telle qu'il la range : ordre, groupes, curseur et sélection.
// Aucun affichage ici. Les cartes sont désignées par leur id.
//
// - Le curseur montre une carte ; les touches de cartes et les flèches le déplacent.
// - La carte sélectionnée est « tenue » : les flèches la déplacent, et c'est elle qu'on jette.
// - En mode groupe (`choix` non nul), Espace coche des cartes au lieu d'en tenir une.
// - Un groupe reste collé et se déplace d'un bloc.

export class Rangement {
  ordre: string[] = [];
  groupes: string[][] = [];
  curseur: string | null = null;
  tenue: string | null = null;
  choix: Set<string> | null = null;

  /** Aligne la main sur celle du serveur. `carteDuTour` est sélectionnée si elle vient d'arriver. */
  synchroniser(ids: readonly string[], carteDuTour: string | null): void {
    const place = this.curseur ? this.ordre.indexOf(this.curseur) : 0;
    const debut = !this.ordre.length;
    const nouvelles = ids.filter((id) => !this.ordre.includes(id));
    this.ordre = [...this.ordre.filter((id) => ids.includes(id)), ...nouvelles];
    this.#nettoyer();
    if (this.tenue && !ids.includes(this.tenue)) this.tenue = null;
    for (const id of this.choix ?? []) if (!ids.includes(id)) this.choix!.delete(id);
    if (!this.curseur || !ids.includes(this.curseur)) {
      this.curseur = this.ordre[Math.min(Math.max(place, 0), this.ordre.length - 1)] ?? null;
    }
    if (!debut && !this.choix && carteDuTour && nouvelles.includes(carteDuTour)) {
      this.curseur = this.tenue = carteDuTour;
    }
  }

  /** Met le curseur sur la n-ième carte (à partir de 0). */
  aller(n: number): void {
    const id = this.ordre[n];
    if (!id) return;
    this.curseur = id;
    // Viser une autre carte relâche celle qu'on tenait, sans la déplacer.
    if (this.tenue !== id) this.tenue = null;
  }

  /** Flèches : déplace la carte tenue (ou son groupe) d'un cran, sinon le curseur. */
  avancer(sens: -1 | 1): void {
    if (!this.tenue || this.choix) {
      const i = this.curseur ? this.ordre.indexOf(this.curseur) : -1;
      this.curseur = this.ordre[Math.min(Math.max(i + sens, 0), this.ordre.length - 1)] ?? null;
      return;
    }
    const blocs = this.blocs();
    const i = blocs.findIndex((b) => b.includes(this.tenue!));
    const voisin = blocs[i + sens];
    if (!voisin) return;
    blocs[i + sens] = blocs[i]!;
    blocs[i] = voisin;
    this.ordre = blocs.flat();
  }

  /** Espace : tient ou relâche la carte du curseur ; en mode groupe, la coche ou la décoche. */
  selectionner(id = this.curseur): void {
    if (!id || !this.ordre.includes(id)) return;
    this.curseur = id;
    if (this.choix) {
      if (!this.choix.delete(id)) this.choix.add(id);
    } else {
      this.tenue = this.tenue === id ? null : id;
    }
  }

  /**
   * Premier appui : entre en mode groupe. Second appui : colle les cartes, dans l'ordre où
   * elles ont été cochées, à la place de la plus à gauche. `arranger` peut les remettre dans l'ordre d'un suivi.
   */
  grouper(arranger: (ids: string[]) => string[] = (x) => x): void {
    if (!this.choix) {
      this.choix = new Set();
      this.tenue = null;
      return;
    }
    const choisies = [...this.choix];
    this.choix = null;
    if (choisies.length < 2) return;
    // On retire d'abord les cartes de leurs anciens groupes, pour ne couper aucun bloc.
    const avant = this.blocs().findIndex((b) => b.some((id) => choisies.includes(id)));
    const blocs = this.blocs().map((b) => b.filter((id) => !choisies.includes(id)));
    const groupe = arranger(choisies);
    blocs.splice(avant, 0, groupe);
    this.ordre = blocs.flat();
    this.groupes = [...this.groupes.map((g) => g.filter((id) => !choisies.includes(id))), groupe];
    this.#nettoyer();
    this.curseur = groupe[0]!;
  }

  /** Sépare le groupe de la carte du curseur. */
  degrouper(): void {
    this.groupes = this.groupes.filter((g) => !g.includes(this.curseur ?? ''));
  }

  annuler(): void {
    this.choix = null;
    this.tenue = null;
  }

  /** Trie les cartes seules ; les groupes restent collés, à gauche. */
  trier(comparer: (a: string, b: string) => number): void {
    const groupees = this.blocs().filter((b) => b.length > 1).flat();
    this.ordre = [...groupees, ...this.ordre.filter((id) => !groupees.includes(id)).sort(comparer)];
  }

  /** Souris : place la carte (ou son groupe) juste avant une autre, ou à la fin si `cible` est null. */
  glisser(id: string, cible: string | null): void {
    const blocs = this.blocs();
    const bloc = blocs.find((b) => b.includes(id));
    if (!bloc || (cible && bloc.includes(cible))) return;
    const autres = blocs.filter((b) => b !== bloc);
    const i = cible ? autres.findIndex((b) => b.includes(cible)) : autres.length;
    if (i < 0) return;
    autres.splice(i, 0, bloc);
    this.ordre = autres.flat();
  }

  groupeDe(id: string | null): string[] | undefined {
    return this.groupes.find((g) => g.includes(id ?? ''));
  }

  /** Ce que vise la sélection : le groupe entier si la carte tenue en fait partie. */
  selection(): string[] {
    if (!this.tenue) return [];
    return this.groupeDe(this.tenue) ?? [this.tenue];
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

  /** Oublie les cartes parties, et les groupes réduits à une carte. */
  #nettoyer(): void {
    this.groupes = this.groupes
      .map((g) => g.filter((id) => this.ordre.includes(id)))
      .filter((g) => g.length > 1);
  }
}
