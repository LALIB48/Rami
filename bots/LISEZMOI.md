# Bots

- `ranger.ts` : trouve le meilleur découpage d'une main en tiercés et suivis.
- `bot.ts` : décide du coup à jouer, avec la même vue qu'un joueur humain. Un bot ne voit donc jamais les autres mains.

Le serveur (`salon.ts`) les fait jouer à leur tour, avec un temps de réflexion. Il n'y a qu'un niveau pour l'instant : moyen.
