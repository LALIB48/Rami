# Serveur

- `protocole.ts` : les messages échangés avec la page, et leur vérification.
- `salon.ts` : les membres d'un salon et leur partie, sans réseau.
- `serveur.ts` : sert la page et relie chaque connexion à son salon.

Le serveur garde la partie complète et n'envoie à chaque joueur que sa propre vue.
Les parties sont en mémoire : elles sont perdues si le serveur s'arrête.
