# Douze — application mobile (Expo)

Version React Native / Expo du jeu. Elle parle **le même protocole que le site** : une partie créée sur l'appli peut être rejointe depuis le site (et inversement), avec le même code à 4 lettres.

## Lancer

```bash
cd mobile
npm install
npx expo start
```

Scanne le QR code avec **Expo Go** (iPhone : appareil photo ; Android : appli Expo Go).
Le projet vise le **SDK Expo 58** (React Native 0.88) ; toutes les versions sont figées dans `package.json` et `package-lock.json`.

## Vérifier

```bash
npm run typecheck   # TypeScript
npm test            # règles + parties complètes 2 à 8 joueurs + protocole réseau (faux relais MQTT)
npm run doctor      # expo-doctor
npm run export      # compile les bundles iOS et Android
```

## Structure

- `src/game/rules.ts` — règles et actions, sans React ni réseau. Chaque action renvoie la liste d'opérations à écrire (même modèle de données que `index.html`).
- `src/net/session.ts` — héberger / rejoindre une partie via le relais MQTT public (`broker.emqx.io`), accusés de réception, reprise de la partie hébergée (AsyncStorage).
- `src/screens/` — accueil, et écran de partie (salon, manche en cours, fin de manche, fin de partie).
- `src/ui/` — cartes, boutons, couleurs.

## Bon à savoir

- **L'hôte doit garder l'appli au premier plan.** Si iOS ou Android la met en veille, les autres voient « l'hôte s'est déconnecté » ; la partie reprend quand il revient (ou via « Reprendre » à l'accueil).
- `mqtt` est résolu par Metro vers sa version navigateur ; `src/polyfills.ts` fournit `URL` et `Buffer`.
- L'écran reste allumé pendant une partie (`expo-keep-awake`), et la connexion est relancée dès que l'appli revient au premier plan.

## Publier sur l'App Store et Google Play

Tout passe par **EAS** (service d'Expo) : il compile l'appli dans le cloud, pas besoin de Mac ni d'Android Studio.

**Prérequis** : un compte [Expo](https://expo.dev) (gratuit), un compte **Apple Developer** (99 $/an) et un compte **Google Play Console** (25 $ une fois).

```bash
npm install -g eas-cli
eas login
eas init            # relie le projet à ton compte Expo (ajoute extra.eas.projectId dans app.json)
```

Compiler pour les stores (le numéro de build s'incrémente tout seul) :

```bash
npm run build:ios       # .ipa — EAS crée les certificats Apple pour toi
npm run build:android   # .aab pour Google Play
```

Envoyer :

```bash
npm run submit:ios      # vers App Store Connect / TestFlight
npm run submit:android  # vers Google Play, piste « test interne »
```

> Android : Google exige que le **tout premier** `.aab` soit envoyé à la main dans la Play Console
> (créer l'appli, puis Tests internes → Créer une version). Ensuite `submit:android` fonctionne,
> avec une clé de compte de service Google ([guide Expo](https://docs.expo.dev/submit/android/)).

Pour tester sur un téléphone avant les stores : `eas build --profile preview --platform android` (APK installable directement), ou TestFlight sur iPhone.

### Ce que les stores vont demander

- **Politique de confidentialité** (URL obligatoire sur les deux stores). L'appli ne collecte qu'un pseudo, transmis via un relais MQTT public, sans compte ni publicité ni suivi.
- **Questionnaires de données** (Apple « App Privacy », Google « Sécurité des données ») : pseudo saisi par l'utilisateur, non lié à l'identité, pas de suivi.
- **Classification d'âge** : jeu de cartes sans contenu sensible.
- **Captures d'écran** : iPhone 6,9" (et iPad 13", l'appli étant compatible iPad), téléphone Android.
- **Notes pour la vérification Apple** : le jeu se joue à plusieurs. Indique au testeur qu'il peut créer une partie dans l'appli et la rejoindre depuis le site (`https://benoitleveque.github.io/card-game/`) avec le code affiché.
- Le chiffrement est déclaré « non soumis à exportation » (`ITSAppUsesNonExemptEncryption: false`), il n'y a donc pas de question à chaque envoi.

Avant chaque nouvelle version, augmente `version` dans `app.json` (ex. `1.0.1`).
