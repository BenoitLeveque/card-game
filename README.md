# Jeux de cartes entre amis

Jeux de cartes multijoueur dans le navigateur. La page d'accueil (`index.html`) est un menu qui mène à chaque jeu :

- **[Douze](douze/)** : 12 cartes cachées en grille 3×4, des colonnes identiques qui disparaissent, et un dernier tour décisif.
- **[Cent-Quatre](cent-quatre/)** : inspiré du 6 qui prend. Tout le monde pose une carte en même temps ; la 6e carte d'une rangée fait ramasser les têtes de bœuf.
- **[Stop ou Sept](stop-ou-sept/)** : inspiré de Flip 7. Pioche ou arrête-toi ; un numéro en double et tu perds la manche, sept numéros différents rapportent +15. Actions Gel, Trois cartes et Deuxième chance. Partie à 200 points.
- **[Dutch](dutch/)** (solo, contre 1 à 3 bots) : 4 cartes cachées à mémoriser, pouvoirs de la Dame et du Valet, défausse rapide, annonce « Dutch ». Tout se joue dans le navigateur, sans réseau.

Douze et Cent-Quatre se jouent aussi **seul contre des bots** (bouton « Jouer seul contre des bots », hors ligne), et l'hôte d'une partie en ligne peut compléter la table avec des bots depuis le salon. Les bots sont joués par le navigateur de l'hôte.

Les anciens liens de partie (`…/card-game/#ABCD`) sont redirigés vers `douze/`.

# Douze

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

`douze/playground.html` affiche le jeu dans plusieurs tailles d'écran côte à côte, sur des parties d'exemple hors ligne (`douze/index.html?demo=<scène>&n=<joueurs>`). Scènes : `accueil`, `salon`, `reveal`, `tour`, `pioche`, `defausse`, `retourne`, `autre`, `dernier`, `fin-manche`, `fin-partie`.

## Application mobile

Le dossier [`mobile/`](mobile/) contient une version React Native (Expo) compatible avec le site : mêmes parties, même code à 4 lettres.

# Cent-Quatre

Même fonctionnement technique que Douze (un seul fichier `cent-quatre/index.html`, relais MQTT, l'hôte garde l'état), sur des sujets MQTT séparés.

## Règles

- 104 cartes. Têtes de bœuf : 1 par défaut, 2 pour les multiples de 5, 3 pour les multiples de 10, 5 pour les doubles (11, 22…), 7 pour le 55.
- 10 cartes par joueur, 4 rangées qui démarrent avec une carte.
- Chaque tour, tous les joueurs choisissent une carte en secret ; on les révèle et on les pose de la plus petite à la plus grande, sur la rangée dont la dernière carte est la plus proche en dessous.
- 6e carte d'une rangée : le joueur ramasse les 5 cartes et sa carte démarre la rangée.
- Carte plus petite que toutes les rangées : le joueur choisit la rangée à ramasser (choix automatique de la moins chère après 30 s).
- Après 10 tours on compte les têtes ; la partie s'arrête dès qu'un joueur atteint 66, le plus petit total gagne. 2 à 10 joueurs.

## Démo hors ligne

`cent-quatre/index.html?demo=<scène>&n=<joueurs>` : `accueil`, `salon`, `choix`, `attente`, `resolution`, `rangee`, `fin-manche`, `fin-partie`.

# Stop ou Sept

Même fonctionnement technique que les autres jeux en ligne (un seul fichier `stop-ou-sept/index.html`, relais MQTT, l'hôte garde l'état). Ici, toute la logique tourne chez l'hôte : les joueurs envoient seulement une intention (`hit`, `stay`, ou la cible d'une action) dans leur document joueur, et l'hôte l'applique.

Paquet de 94 cartes : numéros 0 à 12 (n exemplaires du n, un seul 0), bonus +2/+4/+6/+8/+10 et ×2, et 3 exemplaires de chaque action (Gel, Trois cartes, Deuxième chance).
