# Douze

Jeu de cartes multijoueur dans le navigateur, inspiré des jeux « à la plus petite main » : 12 cartes cachées en grille 3×4, des colonnes identiques qui disparaissent, et un dernier tour décisif.

## Jouer

1. Ouvre la page (GitHub Pages), choisis un pseudo, puis **Créer une partie**.
2. Touche **Partager** et envoie le lien à tes amis (ou donne-leur le code à 4 lettres).
3. Lance la partie quand tout le monde est dans le salon (2 à 8 joueurs).

## Le code

Le site est l'**appli Expo du dossier [`mobile/`](mobile/), exportée pour le navigateur** (React Native Web). Un seul code pour le web aujourd'hui, et pour l'App Store / Google Play plus tard.

```bash
cd mobile
npm install
npm run web         # serveur de dev : http://localhost:8081/card-game/
npm test            # règles, parties complètes, protocole réseau
npm run build:web   # site statique dans mobile/dist/
```

**Mise en ligne** : automatique à chaque push sur `main` (GitHub Actions, `.github/workflows/deploy-web.yml`).
À faire une seule fois : dans le dépôt GitHub, **Settings → Pages → Source : GitHub Actions**.
Les pull requests compilent et testent le site sans le publier.

L'ancienne version (un seul fichier `index.html`) reste en ligne dans `/card-game/ancien/`, avec le playground. Elle parle le même protocole : les deux versions peuvent jouer ensemble, et les joueurs gardent leur pseudo et leur partie hébergée en passant de l'une à l'autre.

## Fonctionnement technique

- Les messages transitent par un relais MQTT public ([broker.emqx.io](https://www.emqx.com/en/mqtt/public-mqtt5-broker), WebSocket sécurisé, port 8084) : aucun problème de NAT ou de pare-feu, ça marche en 4G.
- Le créateur de la partie **héberge** l'état du jeu dans son navigateur : il doit garder la page ouverte (l'écran reste allumé pendant la partie quand le navigateur le permet). S'il la recharge, la partie reprend (état sauvegardé en localStorage) ; les autres voient un message pendant son absence.
- Le lien d'une partie est `…/card-game/#CODE` : il ouvre directement la partie.
- Le relais est public et sans authentification : n'importe qui connaissant le code pourrait lire l'état de la partie. Suffisant pour jouer entre amis ; pour plus, remplacer `BROKER` par un broker privé (EMQX Cloud Serverless a une offre gratuite).

## Règles

- Chacun retourne 2 cartes ; le plus gros total commence (ensuite, celui qui a fini la manche précédente).
- À ton tour : pioche ou prends la défausse, puis échange avec une carte de ta grille. Une carte piochée peut aussi être jetée : tu retournes alors une carte cachée.
- 3 cartes identiques visibles dans une colonne : la colonne est éliminée.
- Quand un joueur a tout retourné, les autres jouent un dernier tour. S'il n'a pas strictement le plus petit score (et un score positif), ses points sont doublés.
- Fin de partie dès qu'un joueur atteint 100 points ; le plus petit total gagne.

## Playground (ancienne version)

`playground.html` (en ligne dans `/card-game/ancien/playground.html`) affiche le jeu dans plusieurs tailles d'écran côte à côte, sur des parties d'exemple hors ligne (`index.html?demo=<scène>&n=<joueurs>`). Scènes : `accueil`, `salon`, `reveal`, `tour`, `pioche`, `defausse`, `retourne`, `autre`, `dernier`, `fin-manche`, `fin-partie`.

## Applications iOS et Android

Le même code peut être publié sur les stores quand tu voudras : voir [`mobile/README.md`](mobile/README.md).
