# Douze — application mobile (Expo)

Version React Native / Expo du jeu. Elle parle **le même protocole que le site** : une partie créée sur l'appli peut être rejointe depuis le site (et inversement), avec le même code à 4 lettres.

## Lancer

```bash
cd mobile
npm install
npx expo install --fix      # aligne les versions des paquets sur le SDK Expo
npx expo start
```

Scanne le QR code avec **Expo Go** (iPhone : appareil photo ; Android : appli Expo Go).

> Le projet vise le SDK 58. Si Expo Go te dit que la version du SDK ne correspond pas, fais
> `npx expo install expo@^57.0.0 --fix` (ou la version qu'il demande), puis relance.

## Structure

- `src/game/rules.ts` — règles et actions, sans React ni réseau. Chaque action renvoie la liste d'opérations à écrire (même modèle de données que `douze/index.html`).
- `src/net/session.ts` — héberger / rejoindre une partie via le relais MQTT public (`broker.emqx.io`), accusés de réception, reprise de la partie hébergée (AsyncStorage).
- `src/screens/` — accueil, et écran de partie (salon, manche en cours, fin de manche, fin de partie).
- `src/ui/` — cartes, boutons, couleurs.

## Bon à savoir

- **L'hôte doit garder l'appli au premier plan.** Si iOS ou Android la met en veille, les autres voient « l'hôte s'est déconnecté » ; la partie reprend quand il revient (ou via « Reprendre » à l'accueil).
- `mqtt` est résolu par Metro vers sa version navigateur ; `src/polyfills.ts` fournit `URL` et `Buffer`.
- Pour publier sur les stores : `npx eas build` (compte Expo requis) ; identifiants `me.leveque.douze` dans `app.json`.
