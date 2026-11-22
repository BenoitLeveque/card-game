# Douze

Jeu de cartes multijoueur dans le navigateur, inspiré des jeux « à la plus petite main » : 12 cartes cachées en grille 3×4, des colonnes identiques qui disparaissent, et un dernier tour décisif.

## Jouer

1. Ouvre la page (GitHub Pages), choisis un pseudo, puis **Créer une partie**.
2. Touche **Copier le lien** et envoie-le à tes amis (ou donne-leur le code à 4 lettres).
3. Lance la partie quand tout le monde est dans le salon (2 à 8 joueurs).

## Fonctionnement technique

- Un seul fichier `index.html`, sans build ni serveur.
- Les messages transitent par un relais MQTT public ([broker.emqx.io](https://www.emqx.com/en/mqtt/public-mqtt5-broker), WebSocket sécurisé, port 8084) : aucun problème de NAT ou de pare-feu, ça marche en 4G.
- Le créateur de la partie **héberge** l'état du jeu dans son navigateur : il doit garder la page ouverte. S'il la recharge, la partie reprend (état sauvegardé en localStorage) ; les autres voient un message pendant son absence.
- Le relais est public et sans authentification : n'importe qui connaissant le code pourrait lire l'état de la partie. Suffisant pour jouer entre amis ; pour plus, remplacer `BROKER` par un broker privé (EMQX Cloud Serverless a une offre gratuite).

## Règles

- Chacun retourne 2 cartes ; le plus gros total commence (ensuite, celui qui a fini la manche précédente).
- À ton tour : pioche ou prends la défausse, puis échange avec une carte de ta grille. Une carte piochée peut aussi être jetée : tu retournes alors une carte cachée.
- 3 cartes identiques visibles dans une colonne : la colonne est éliminée.
- Quand un joueur a tout retourné, les autres jouent un dernier tour. S'il n'a pas strictement le plus petit score (et un score positif), ses points sont doublés.
- Fin de partie dès qu'un joueur atteint 100 points ; le plus petit total gagne.

## Playground

`playground.html` affiche le jeu dans plusieurs tailles d'écran côte à côte, sur des parties d'exemple hors ligne (`index.html?demo=<scène>&n=<joueurs>`). Scènes : `accueil`, `salon`, `reveal`, `tour`, `pioche`, `defausse`, `retourne`, `autre`, `dernier`, `fin-manche`, `fin-partie`.

## Application mobile

Le dossier [`mobile/`](mobile/) contient une version React Native (Expo) compatible avec le site : mêmes parties, même code à 4 lettres.
