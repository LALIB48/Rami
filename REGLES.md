# Règles du rami tallage

Ce document fait référence : le moteur applique ce qui est écrit ici, et chaque règle importante a un test.

## Vocabulaire

- **Tiercé** : 3 ou 4 cartes de même valeur, de couleurs toutes différentes.
- **Suivi** : au moins 3 cartes consécutives de la même couleur. L'as se place avant le 2 ou après le roi, jamais entre les deux : roi-as-2 est interdit.
- **Libre** : se dit d'une combinaison sans joker **et** sans carte prise à un autre joueur.
- **Taller** : poser ses combinaisons sur la table pour la première fois de la manche, avec assez de points.
- **Finir**, ou **fermer** : clore la manche, toutes ses cartes étant agencées et la dernière jetée.

## Matériel et distribution

- 2 à 6 joueurs, 108 cartes : deux jeux de 52 et quatre jokers.
- 14 cartes chacun, sauf le donneur qui en a 15. Il est tiré au sort, puis change à chaque manche.
- On joue dans le sens trigonométrique : le joueur suivant est à droite.
- Le donneur commence : il ne pioche pas et jette une carte de sa main. Personne ne peut piocher avant.
- Au premier tour de table, chacun peut à son tour ramasser cette carte, tant que personne ne l'a prise. Elle compte comme une carte piochée : on peut la garder en main, et elle ne rend pas une combinaison moins libre.

## Déroulement d'un tour

1. Prendre une carte : piocher, ou ramasser celle du joueur précédent.
2. Si on le peut et si on le veut : taller, poser, compléter la table, récupérer un joker.
3. Jeter une carte.

### Piocher en avance

- Un joueur peut piocher dès que le joueur précédent a pris sa carte, sans attendre qu'il ait jeté.
- Les pioches se font donc toujours dans l'ordre, et peuvent s'enchaîner : A, puis B, puis C, etc.
- Il faut avoir jeté sa carte du tour avant d'en reprendre une.
- Une fois sa carte prise, chacun joue et jette quand il veut, même si le joueur précédent n'a pas encore jeté.

### Ramasser

- On ne peut ramasser que la carte du joueur précédent, et seulement si l'on n'avait pas de carte en trop (14 cartes, et non 15, avant d'avoir tallé) au moment où il l'a jetée.
- Piocher fait renoncer à cette carte.
- Au premier tour de table, seule la carte du donneur peut être ramassée.
- Hors carte du donneur, la carte ramassée doit être posée pendant ce tour, soit en tallant, soit sur la table.
- Avec une seule carte en main, on ne peut plus ramasser : il faut piocher.
- Tant qu'elle n'est pas posée, on peut la rendre et piocher à la place. Le joueur suivant attend ce choix.
- Quand on a déjà tallé, on peut poser d'autres cartes avant elle, par exemple un joker sur 5-6-7 pour y mettre ensuite un 9 ramassé. Si on la rend quand même, ce qui est posé reste sur la table.

## Taller

- Il faut au moins un tiercé libre et un suivi libre, pour taller comme pour finir.
- Il faut **71 points ou plus sans joker**, donc avec les seules combinaisons qui n'en contiennent pas. Celle qui contient la carte ramassée compte, même si elle n'est pas libre.
- Une fois ces 71 points atteints, les combinaisons avec joker comptent aussi dans le total du tallage. Le joker vaut la carte qu'il remplace.
- Si quelqu'un a déjà tallé, il faut un total **strictement supérieur** au meilleur de la manche.
- Valeurs : de 2 à 10, la valeur de la carte. Valet, dame et roi valent 10. L'as vaut 10, sauf devant un 2, où il vaut 1.
- Exception : si l'on finit d'un coup, aucun total n'est exigé. Le tiercé libre et le suivi libre restent obligatoires.

## Après avoir tallé

- On peut poser de nouvelles combinaisons et compléter toutes celles de la table.
- On peut prendre un joker de la table en échange de la carte qu'il remplace.
- Une combinaison contient au plus un joker. On peut en ajouter un à n'importe quelle combinaison de la table qui n'en a pas.
- Sur un tiercé qui a déjà ses quatre couleurs, le joker ne remplace aucune carte : personne ne peut le reprendre.

## Finir et compter

- Pour finir, il faut toujours jeter une dernière carte. Le bouton « Finir » pose tout et la jette d'un coup.
- On ne peut finir que si tous ceux qui ont pris leur carte avant soi ont fini leur tour. Sinon, on attend : ils pourraient finir avant.
- Le joueur qui finit marque 0.
- Un joueur qui a tallé marque 10 par carte restante et 20 par joker.
- Un joueur qui n'a pas tallé marque 100.
- La carte en trop, prise mais pas encore jetée quand la manche se termine, ne compte pas.
- **Points doublés** pour tous les perdants si le joueur finit d'un coup, sans avoir tallé lors d'un tour précédent, en jetant un joker en dernière carte.

## Fin de partie

- La limite de points se choisit entre 51 et 2 147 483 647.
- Un joueur qui atteint la limite est éliminé. Les autres continuent jusqu'à ce qu'il n'en reste qu'un.

## Rejouer la manche : Dams et veto

Dans les deux cas, on redistribue avec le même donneur. La manche ne compte pas et **les scores ne bougent pas**.

- **Dams** : un joueur de la manche propose de la rejouer. Il faut que tous ceux qui la jouent et sont connectés votent oui, bots compris. Un seul non annule le vote, et il s'annule aussi au bout de 30 secondes sans toutes les réponses.
- **Veto** : un joueur fait rejouer la manche seul, sans vote, si la main qu'on lui a distribuée contient :
  - trois doubles (des cartes identiques, même valeur et même couleur) et au moins un joker ;
  - ou les quatre jokers.
- Le veto se met avant son premier coup : avant de prendre sa première carte, ou de jeter la première pour le donneur.

## Arriver en cours de partie

- On peut rejoindre à tout moment, dans la limite de 6 joueurs. On joue à partir de la manche suivante.
- On prend alors le score du joueur encore en jeu qui a le plus de points.
- L'hôte (le plus ancien connecté) peut retirer un joueur à tout moment. Ses combinaisons restent sur la table, sa main et sa défausse retournent sous la pioche. S'il revient, c'est comme un nouvel arrivant.
- L'hôte peut ajouter des bots à la table. Ils suivent les mêmes règles que tout le monde, Dams et veto compris.

## Précisions

- Un joker récupéré sur la table peut être gardé en main pour un tour suivant.
- On peut compléter la table dans le tour même où l'on talle.
- Pour finir d'un coup sans 71 points, toutes les cartes doivent tenir dans ses propres combinaisons, sans s'appuyer sur celles de la table.
- Dans un tiercé de 3 cartes avec joker (8-8-joker), on peut ajouter l'un ou l'autre des 8 restants. Le joker n'a pas de couleur fixe : il s'adapte. Une fois à 8-8-8-joker, le dernier 8 permet de le récupérer.
- Sur un suivi, on choisit de quel côté poser le joker.
- Chaque joueur a sa défausse devant lui, visible de tous.
- Quand la pioche est vide, on remélange toutes les défausses, sauf la dernière carte jetée. S'il n'y a rien à remélanger, la manche est nulle.

## Points supposés, à corriger si besoin

1. Dans un suivi, un joker déjà posé ne change plus de place.
