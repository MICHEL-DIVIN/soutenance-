# eduKa — app mobile (Expo/React Native)

App étudiant + enseignant, appelle le backend NestJS (`../backend`) en HTTP — jamais de données mockées.

## Mise en place

```bash
npm install
npx expo start
```

`EXPO_PUBLIC_API_URL` (voir `lib/config.ts`) pointe par défaut vers l'IP locale détectée par Expo en
développement ; à définir explicitement pour un appareil physique hors réseau local ou en production.
Les builds EAS (`eas.json`, profils `preview` et `production`) l'ont déjà : l'APK appelle l'API en ligne
(`https://soutenance-rw9h.onrender.com`), alors que `npx expo start` garde l'API locale.

## Notifications push

Le code est en place (`lib/push.ts`, branché dans `app/_layout.tsx`) : à l'ouverture d'une session, l'application
demande l'autorisation, enregistre le téléphone auprès du serveur, et ouvre le bon écran quand on touche une
notification. Voir `backend/README.md` (« Notifications push ») pour la liste des événements.

**Elles ne marchent pas dans Expo Go** (retiré par Expo depuis le SDK 53) : il faut un APK. Ailleurs, l'application
fonctionne normalement, sans push. Mise en service, une seule fois :

1. **Projet EAS** : `npx eas-cli login` (compte Expo), puis `npx eas-cli init` dans `mobile/`. Cela ajoute
   `extra.eas.projectId` dans `app.json` — sans lui, Expo ne délivre aucun jeton et l'application n'enregistre
   jamais le téléphone (sans erreur visible).
2. **Nom de paquet Android** : à fixer dans `app.json` → `android.package` (ex. `cg.ciras.eduka`) ; `eas build` le
   demande sinon au premier build.
3. **Firebase (Android)** : Expo Push passe par FCM. Dans la console Firebase, ajouter une application Android
   avec ce nom de paquet, télécharger `google-services.json` à la racine de `mobile/` et le déclarer dans
   `app.json` (`android.googleServicesFile`) ; créer une clé de compte de service (FCM v1) et la déposer avec
   `npx eas-cli credentials` (Android → Google Service Account → FCM V1).
4. **Build** : `npx eas-cli build --profile preview --platform android` produit un APK à installer sur le
   téléphone. Renseigner `EXPO_PUBLIC_API_URL` (adresse de l'API en ligne) dans `eas.json` ou les variables
   d'environnement EAS, faute de quoi l'APK cherche l'API sur `localhost`.

Pour tester un envoi sans passer par une action métier : l'outil https://expo.dev/notifications avec le jeton
`ExponentPushToken[…]` lu dans la table `jetons_push`.

## Suivi des plantages (Firebase Crashlytics)

Les plantages de l'application installée remontent dans la console Firebase (projet `cgciraseduka`, rubrique
Crashlytics), par `@react-native-firebase/crashlytics` sur le même `google-services.json` que les notifications.

- **Envoyé automatiquement** : plantages natifs et exceptions JavaScript non rattrapées (`firebase.json`).
- **Écran qui plante au rendu** : `components/EcranErreur.tsx` (exporté comme `ErrorBoundary` par
  `app/_layout.tsx`) affiche un écran de secours et envoie un rapport « non fatal ».
- **Contexte joint** (`lib/crashlytics.native.ts`) : identifiant interne du compte, rôle, et écrans parcourus.
  Jamais de nom, matricule, téléphone ni contenu d'écran.
- **Pas en développement** : `crashlytics_debug_enabled: false`, seuls les APK et versions du Play Store envoient.
  Ni Expo Go ni le mode navigateur ne sont concernés (`lib/crashlytics.ts` y est sans effet).

Mise en service, une seule fois : dans la console Firebase, ouvrir Crashlytics et l'activer pour l'application
Android, puis construire un APK (`npx eas-cli build --profile preview --platform android`). Pour vérifier :
dans l'APK installé, ouvrir le Profil, **appuyer 3 secondes sur « eduKa Étudiant » / « eduKa Enseignant »** en bas
de page, confirmer le plantage de test, puis rouvrir l'application : le rapport apparaît dans la console en
quelques minutes.

iOS : il faudra ajouter `GoogleService-Info.plist` (application iOS dans Firebase) et le déclarer dans
`app.json` (`ios.googleServicesFile`) ; les frameworks dynamiques exigés par React Native Firebase 27 sont déjà
configurés (`expo-build-properties`).

## À refaire : rebuild natif pour restaurer le chiffrement du stockage local et la détection réseau native

**Contexte** : dans le cadre du mode hors ligne du pointage (CU17/18) et du chiffrement des données sensibles,
trois dépendances **natives** avaient été ajoutées :

- `expo-secure-store` — pour stocker la clé de chiffrement du stockage local dans le Keychain (iOS) /
  Keystore (Android) plutôt qu'en clair dans AsyncStorage.
- `expo-crypto` — génération de nombres aléatoires cryptographiquement sûrs (clé + nonces).
- `@react-native-community/netinfo` — détection de connectivité en temps réel (événement système), pour
  déclencher la synchronisation de la file de pointage dès le retour du réseau.

Un module **natif** (contrairement à un module JS pur) doit être compilé dans le binaire de l'app — il ne
peut pas être chargé à chaud par Metro. Comme le client de développement utilisé pour tester (Expo Go ou un
dev client déjà construit) n'avait pas ces trois modules compilés, l'app plantait au démarrage
(`Cannot find native module 'ExpoAsset'`, `runtime not ready`, `"main" has not been registered`).

**Décision prise le 23/09/2026, sous contrainte de temps (test de scan en conditions réelles imminent)** : les
trois dépendances ont été retirées (`package.json`, `app.json`), et remplacées par des équivalents **JS purs**,
fonctionnellement proches mais dégradés :

| Fonctionnalité | Avant (natif) | Maintenant (JS pur) | Perte |
|---|---|---|---|
| Chiffrement du stockage local (session, identifiant d'appareil, file de scans, cache du secret QR) | AES-256-GCM, clé dans le Keychain/Keystore (`lib/chiffrementLocal.ts`, supprimé) | **Aucun** — retour à AsyncStorage en clair (`lib/session.ts`, `lib/filePointage.ts`, `lib/qrCache.ts`) | Ces données ne sont plus chiffrées au repos sur l'appareil |
| Détection réseau | `NetInfo`, événement système instantané | Réactive : `lib/api.ts` signale l'état après chaque requête (`lib/reseau.ts::signalerResultatReseau`), + sondage toutes les 20s dans `lib/synchronisation.ts` | Détection du retour réseau non instantanée (jusqu'à ~20s de latence), et aucune détection avant le tout premier échec réseau |

**Pour restaurer la version native** (recommandé dès que possible, pas urgent pour tester le reste) :

```bash
cd mobile
npm install expo-secure-store expo-crypto @react-native-community/netinfo
npx expo prebuild --clean
npx expo run:android   # ou run:ios
```

Puis reporter `lib/chiffrementLocal.ts` (voir l'historique git avant le revert du 23/09/2026, ou refaire à
l'identique : AES-256-GCM via `@noble/ciphers/aes.js`, clé dans `expo-secure-store`, aléa via
`expo-crypto.getRandomBytesAsync`) et rebrancher `lib/session.ts`/`lib/filePointage.ts`/`lib/qrCache.ts`
dessus, et réintroduire `@react-native-community/netinfo` dans `lib/reseau.ts` (event listener natif au lieu
du signal réactif de `api.ts`).

Un rebuild natif est nécessaire à **chaque fois** qu'un module natif est ajouté/retiré — un simple
`npm install` ne suffit jamais, contrairement à un module JS pur (`@noble/hashes` par exemple, resté en place
sans souci : aucun code natif, utilisé pour la génération du QR hors ligne).
