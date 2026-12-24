# Client

Le navigateur reçoit directement les fichiers `.ts` : le serveur en retire les types à la volée.

- `main.ts` : point de départ, messages du serveur, clavier et souris.
- `jeu.ts` : l'état de la page et ce que fait chaque action.
- `rangement.ts` : l'ordre de la main, les groupes, le curseur et la sélection.
- `raccourcis.ts` : la touche de chaque action.
- `table.ts` : la table de jeu. `ecrans.ts` : l'accueil, le salon et les panneaux.
- `animations.ts` : les cartes qui volent. `style.css` : les couleurs et la disposition.
- `affichage.ts` : aides pour dessiner les cartes et les boutons.
- `chat.ts` : le chat et les bulles.
- `connexion.ts` : le lien avec le serveur.

## Apparence Normal / Bled / Arcane / Pixel CRT / Atelier

`theme.ts` garde la préférence locale `rami-theme` et bascule l'attribut
`data-theme` de la page. Le sélecteur est disponible à l'accueil, dans le
salon et dans le panneau Salon en jeu. La bascule ne redessine pas la main
et n'envoie aucun message au serveur.

`theme-bled.css` et `theme-arcane.css` isolent les styles de chaque skin ;
`style.css` reste inchangé. Les illustrations WebP originales sont dans
`assets/`. Arcane utilise un tapis céleste bordeaux et bleu nuit, un décor
gothique et une planche de neuf gravures (quatre couleurs, V/D/R, joker,
dos). Les rangs et symboles des cartes restent ceux du jeu, affichés
en texte par le client et indépendants des illustrations.

Pixel CRT conserve ce même sélecteur. `theme-pixel.css` utilise une planche
pixel art originale et sa version à résolution réduite pour les combinaisons
posées. `pixel.ts` superpose la grille, les parasites et le balayage au tapis
sans intercepter les événements. La boucle s'arrête hors du thème, hors
partie, quand l'onglet est masqué, quand les animations CRT sont désactivées
(préférence locale `rami-pixel-motion`) ou en mode mouvement réduit.
Les PNG peuvent être régénérés avec `node client/art/pixel.mjs`.

Atelier reprend la direction graphique moderniste : touches de pigments,
arches, encres chaudes et froides superposées, boutons rectangulaires et typographie
sans-serif. Quatre planches de cartes (4 × 4 pour chaque couleur) associent
les 52 couples rang/couleur à des compositions originales ; le joker et le
dos occupent les cases 14 et 15 de la planche pique. Les indices en texte
restent ceux du moteur. Les deux exemplaires d'une même carte ont la même
face, comme dans les autres thèmes. Les planches ont été dessinées
géométriquement dans `client/art/atelier.py`. Le tapis utilise une illustration
originale générée dans une direction gouache, monotype et papier texturé.
Les images sont fournies en WebP et le jeu n'a aucune nouvelle dépendance.
Pour recréer les planches à des fins graphiques uniquement, lancer
`python client/art/atelier.py` avec Pillow et NumPy installés.

Les cartouches et la barre d'actions Atelier reprennent les encres de la
table : motifs des sièges, identité graphique par action (attribut
`data-action` sur les boutons), chat sérigraphié. L'ancien tapis
géométrique peut être exporté dans un fichier distinct via
`python client/art/atelier.py --tapis-geometrique`, sans remplacer le tapis
actuel ni modifier les cartes.
