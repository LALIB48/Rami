# Bots

- `ranger.ts` : trouve le meilleur découpage d'une main en tiercés et suivis.
- `bot.ts` : décide du coup à jouer, avec la même vue qu'un joueur humain. Un bot ne voit donc jamais les autres mains.
- `danger.ts` : le risque de donner une bonne carte au joueur suivant. `PRUDENCE.poids` règle leur prudence ; au-delà de 60 environ, ils cassent leur propre main et perdent plus souvent.
- `ambiance.ts` : leur caractère. Ce qu'ils écrivent dans le chat, leurs Dams (sincères ou bluff) et leurs vetos.
- `repliques.ts` : toutes leurs phrases, rangées par moment. C'est là qu'on en ajoute.
- `juger.ts` : la note qu'ils donnent à leur main.

Le serveur (`salon.ts`) les fait jouer à leur tour, avec un temps de réflexion. Il n'y a qu'un niveau pour l'instant : moyen.
