// Les touches. Chaque action a un nom ; changer un raccourci, c'est changer sa touche ici.
// On retient la position physique de la touche (`code`), pour que la rangée des chiffres
// marche sur un clavier AZERTY sans appuyer sur Maj. Avec Ctrl, c'est la lettre qui compte,
// comme partout ailleurs : Ctrl + Z reste Ctrl + Z sur tous les claviers.

export const NB_CARTES = 15;

const CARTES = Array.from({ length: NB_CARTES }, (_, i) => [`carte${i + 1}`, `Carte ${i + 1}`] as const);
const JEU = [
  ['selectionner', 'Sélectionner'], ['selectionnerGroupe', 'Sélectionner le groupe'],
  ['gauche', 'Gauche'], ['droite', 'Droite'],
  ['piocher', 'Piocher'], ['jeter', 'Jeter'], ['ramasser', 'Ramasser'], ['rendre', 'Rendre la carte'],
  ['grouper', 'Grouper'], ['degrouper', 'Dégrouper'], ['poser', 'Taller / poser'], ['completer', 'Compléter la table'], ['finir', 'Finir'],
  ['defaire', 'Défaire un rangement'],
  ['trierCouleur', 'Trier par couleur'], ['trierValeur', 'Trier par valeur'],
  ['defausses', 'Voir les défausses'], ['temps', 'Temps de jeu'], ['dams', 'Dams : rejouer la manche'], ['veto', 'Veto'], ['annuler', 'Annuler'], ['chat', 'Écrire dans le chat'], ['suite', 'Manche suivante'],
] as const;

export type Action = (typeof JEU)[number][0] | `carte${number}`;
export type Touche = { code: string; nom: string };

export const ACTIONS: readonly (readonly [Action, string])[] = [...(CARTES as readonly (readonly [Action, string])[]), ...JEU];

const t = (code: string, nom: string): Touche => ({ code, nom });
const rangee = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => t(`Digit${n}`, String(n))),
  t('Minus', ')'), t('Equal', '='), t('KeyQ', 'A'), t('KeyW', 'Z'), t('KeyE', 'E'),
];

/** Touches de départ, pour un clavier AZERTY. */
const DEFAUT: Record<string, Touche> = {
  ...Object.fromEntries(rangee.map((x, i) => [`carte${i + 1}`, x])),
  selectionner: t('Space', 'Espace'), selectionnerGroupe: t('Maj+Space', 'Maj+Espace'),
  gauche: t('ArrowLeft', '←'), droite: t('ArrowRight', '→'),
  piocher: t('KeyP', 'P'), jeter: t('KeyJ', 'J'), ramasser: t('KeyR', 'R'), rendre: t('KeyX', 'X'),
  grouper: t('KeyG', 'G'), degrouper: t('KeyD', 'D'), poser: t('KeyT', 'T'), completer: t('KeyC', 'C'), finir: t('KeyN', 'N'),
  defaire: t('Ctrl+z', 'Ctrl+Z'), trierCouleur: t('KeyF', 'F'), trierValeur: t('KeyV', 'V'),
  defausses: t('KeyS', 'S'), temps: t('KeyH', 'H'), dams: t('KeyB', 'B'), veto: t('KeyU', 'U'), annuler: t('Escape', 'Échap'), chat: t('Enter', 'Entrée'), suite: t('KeyL', 'L'),
};

const CLE = 'rami-touches';
const NOMS: Record<string, string> = {
  Space: 'Espace', Escape: 'Échap', Enter: 'Entrée', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Backspace: 'Retour', Delete: 'Suppr', ShiftLeft: 'Maj gauche', ShiftRight: 'Maj droite',
  ControlLeft: 'Ctrl gauche', ControlRight: 'Ctrl droite', AltLeft: 'Alt', AltRight: 'Alt Gr',
};

/** La touche enfoncée, ou null si c'est Ctrl ou Maj tout seul, en attendant la suite. */
export function lireTouche(e: KeyboardEvent): Touche | null {
  if (['Control', 'Meta', 'Shift'].includes(e.key)) return null;
  if (!e.ctrlKey && !e.metaKey) {
    const maj = e.shiftKey ? 'Maj+' : '';
    return { code: maj + e.code, nom: maj + nommer(e.code, e.key) };
  }
  const lettre = e.key.length === 1 ? e.key.toLowerCase() : e.code;
  return { code: `Ctrl+${lettre}`, nom: `Ctrl+${nommer(e.code, e.key)}` };
}

/** Nom lisible d'une touche. */
function nommer(code: string, key: string): string {
  const chiffre = /^Digit(\d)$/.exec(code)?.[1];
  const pave = /^Numpad(.+)$/.exec(code)?.[1];
  return NOMS[code] ?? chiffre ?? (pave ? `Pavé ${key.length === 1 ? key : pave}` : key.length === 1 ? key.toUpperCase() : key);
}

export class Raccourcis {
  #touches: Record<string, Touche>;

  constructor() {
    let gardees: Record<string, Touche> = {};
    try { gardees = JSON.parse(localStorage.getItem(CLE) ?? '{}'); } catch { /* réglages illisibles : on repart de zéro */ }
    // Entrée servait à la manche suivante avant l'arrivée du chat.
    if (!gardees.chat && gardees.suite?.code === 'Enter') delete gardees.suite;
    this.#touches = { ...DEFAUT, ...gardees };
  }

  nom(action: Action): string { return this.#touches[action]?.nom ?? ''; }

  action(code: string): Action | null {
    return ACTIONS.find(([a]) => this.#touches[a]?.code === code)?.[0] ?? null;
  }

  /** Comme `action`, mais une touche tapée avec Maj sans raccourci à elle vaut la touche simple. */
  actionTapee(e: KeyboardEvent): Action | null {
    const code = lireTouche(e)?.code;
    return code ? this.action(code) ?? this.action(code.replace(/^Maj\+/, '')) : null;
  }

  /** Change une touche. Si elle servait déjà, les deux actions échangent leurs touches. */
  changer(action: Action, touche: Touche): void {
    const autre = this.action(touche.code);
    if (autre) this.#touches[autre] = this.#touches[action]!;
    this.#touches[action] = touche;
    this.#garder();
  }

  reinitialiser(): void {
    this.#touches = { ...DEFAUT };
    this.#garder();
  }

  #garder(): void {
    try { localStorage.setItem(CLE, JSON.stringify(this.#touches)); } catch { /* stockage refusé : tant pis */ }
  }
}
