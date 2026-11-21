# Douze

Jeu de cartes multijoueur dans le navigateur, inspiré des jeux « à la plus petite main » : 12 cartes cachées en grille 3×4, des colonnes identiques qui disparaissent, et un dernier tour décisif.

## Jouer

1. Ouvre la page (GitHub Pages), choisis un pseudo, puis **Créer une partie**.
2. Touche **Copier le lien** et envoie-le à tes amis (ou donne-leur le code à 4 lettres).
3. Lance la partie quand tout le monde est dans le salon (2 à 8 joueurs).

## Fonctionnement technique

- Un seul fichier `index.html`, sans build ni serveur.
- Les joueurs communiquent en pair-à-pair (WebRTC) via [PeerJS](https://peerjs.com/) ; le serveur public PeerJS ne sert qu'à la mise en relation.
- Le créateur de la partie **héberge** l'état du jeu dans son navigateur : il doit garder la page ouverte. S'il recharge la page, la partie reprend (état sauvegardé en localStorage) et les autres se reconnectent automatiquement.
- Seuls des serveurs STUN sont configurés : sur certains réseaux très restrictifs (certains réseaux d'entreprise ou 4G), la connexion directe peut échouer. Ajouter un serveur TURN dans la constante `ICE` règle ce cas.

## Règles

- Chacun retourne 2 cartes ; le plus gros total commence (ensuite, celui qui a fini la manche précédente).
- À ton tour : pioche ou prends la défausse, puis échange avec une carte de ta grille. Une carte piochée peut aussi être jetée : tu retournes alors une carte cachée.
- 3 cartes identiques visibles dans une colonne : la colonne est éliminée.
- Quand un joueur a tout retourné, les autres jouent un dernier tour. S'il n'a pas strictement le plus petit score (et un score positif), ses points sont doublés.
- Fin de partie dès qu'un joueur atteint 100 points ; le plus petit total gagne.
