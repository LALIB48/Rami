# Rami Tallage - prototype Android (phase 2, v0.2.0)

La branche `mobile` garde le client HTML/TypeScript/CSS, le moteur, les bots et le serveur Node existants. Vite produit un client statique dans `dist/`; Capacitor l'embarque dans l'application Android. Les cinq thèmes sont compilés avec leurs images. Aucun changement de règles, de protocole ou de serveur n'est requis.

## Interface tactile (phase 2)

Le paysage est recommandé pour jouer, mais le portrait reste utilisable. La disposition s'adapte aux dimensions et à l'orientation de l'écran sans verrouiller la rotation. Les cinq thèmes réutilisent leurs cartes, textures et palettes d'origine.

- Toucher une carte pour la sélectionner ou la désélectionner ; toucher plusieurs cartes pour former une combinaison, puis **Grouper**.
- Balayer horizontalement pour faire défiler la main. Maintenir brièvement une carte ou l'étiquette d'un groupe, puis glisser pour réorganiser la main. Les flèches permettent aussi de déplacer la sélection.
- Les six actions de jeu et les outils de rangement ont des rangées distinctes ; les actions non disponibles restent désactivées.
- Les combinaisons posées peuvent défiler sur le tapis. Les adversaires affichent leur état, leur score et leur nombre de cartes.
- **Chat** ouvre un panneau repliable sans afficher automatiquement le clavier ; le bouton **Envoyer** transmet le message.

La table desktop et ses raccourcis restent disponibles avec l'interface historique. Sur les écrans très petits, le défilement vertical garantit l'accès aux commandes. Les gestes de rangement sont locaux : aucune carte n'est jouée par un glisser-déposer.

## Tester le web comme avant

```bash
npm ci
npm start
```

Ouvrir http://localhost:3000. Pour travailler avec le client Vite et le serveur local, laisser `npm start` tourner dans un terminal et lancer `npm run dev:client` dans un second.

## Compiler le prototype

Prérequis : Node.js 22.24+ (ou une version LTS compatible), JDK 21, Android Studio / SDK Android 36 et Build Tools 36.0.0. Configurer `JAVA_HOME` sur le JDK 21 et `ANDROID_HOME` sur le SDK Android si nécessaire.

```bash
npm ci
npm run verifier
npm test
npm run android:debug
```

L'APK de débogage est produit dans `android/app/build/outputs/apk/debug/app-debug.apk`. Il est installable sur un appareil Android compatible (Android 7+, WebView à jour) via Android Studio ou en transférant le fichier APK sur le téléphone. Il ne s'agit pas d'une version signée pour Google Play.

Pour ouvrir le projet natif dans Android Studio : `npm run mobile:sync` puis `npm run mobile:open`.

## Serveur multijoueur

Par défaut, le build mobile utilise `https://rami-tallage.onrender.com` (`wss://` pour le WebSocket). Le client web historique continue d'utiliser l'origine de sa page. Pour choisir une autre instance HTTPS, définir `RAMI_SERVER_URL` avant `npm run mobile:sync` (par exemple dans `.env.mobile.local`, non versionné). Aucun secret ne doit être placé dans cette variable : l'adresse est publique et est intégrée au JavaScript.

La connexion, les sauvegardes et les bots nécessitent le serveur. Les liens d'invitation pointent vers le site web public, pas vers le localhost interne à l'application.

## CI et tests sur appareil

Le workflow GitHub Actions **Prototype Android** vérifie le TypeScript, lance les tests, synchronise Capacitor et publie l'APK de débogage comme artefact si la compilation réussit. Télécharger l'artefact du run de la branche `mobile` dans l'onglet Actions, puis extraire le fichier APK du ZIP.

Checklist de smoke test sur téléphone : ouvrir l'application, changer chacun des cinq thèmes, créer un salon, rejoindre ce salon depuis le navigateur, lancer une partie avec des bots, vérifier que le lien d'invitation ouvre le site web public et que la reconnexion fonctionne après une coupure réseau.

Pour la phase 2, tester aussi les deux orientations, la sélection multiple, le groupement et dégroupement, le glisser-déposer et le défilement d'une main de 15 cartes ou plus, les commandes de pose et de défausse, le chat avec clavier ouvert, et les écrans de fin de manche. Les tests unitaires du client vérifient notamment la distinction entre le balayage et le maintien, la destination d'un glissement et le rangement d'une combinaison. Une nouvelle compilation CI de l'APK de débogage peut être signée avec une clé différente : si Android refuse la mise à jour par-dessus la phase 1, désinstaller l'ancien prototype avant d'installer le nouveau (les préférences et la session locales seront effacées).

L'identifiant `com.ramitallage.app` est provisoire. Les icônes de lancement, les tests sur appareils physiques et la gestion du cycle de vie restent à approfondir dans les phases suivantes. Pas de mode hors ligne ni de version iOS à ce stade.
