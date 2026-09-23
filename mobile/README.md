# eduKa — app mobile (Expo/React Native)

App étudiant + enseignant, appelle le backend NestJS (`../backend`) en HTTP — jamais de données mockées.

## Mise en place

```bash
npm install
npx expo start
```

`EXPO_PUBLIC_API_URL` (voir `lib/config.ts`) pointe par défaut vers l'IP locale détectée par Expo en
développement ; à définir explicitement pour un appareil physique hors réseau local ou en production.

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
