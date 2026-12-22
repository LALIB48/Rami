# Serveur

- `protocole.ts` : les messages échangés avec la page, et leur vérification.
- `salon.ts` : les membres d'un salon et leur partie, sans réseau.
- `chrono.ts` : le temps de réflexion de chacun, sans les pauses.
- `serveur.ts` : sert la page et relie chaque connexion à son salon.

Le serveur garde la partie complète et n'envoie à chaque joueur que sa propre vue.

## Quand le serveur s'arrête

Les parties sont en mémoire. À chaque coup, chaque joueur en reçoit une copie chiffrée (`sauvegarde.ts`),
gardée par son navigateur. Après un redémarrage, le premier qui revient la rend au serveur et la partie reprend.
Il faut pour cela que la variable `CLE_SAUVEGARDE` soit définie et ne change pas ; `render.yaml` s'en occupe.
