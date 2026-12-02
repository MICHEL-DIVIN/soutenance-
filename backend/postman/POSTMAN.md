# Collection Postman — CIRAS API

Couvre 75 des ~90 routes du backend en un seul passage chaîné (une requête réutilise les identifiants
renvoyés par les précédentes — département → classe → UE → chapitre → créneau → séance → présence → fiche...).

## Fichiers

- `CIRAS-API.postman_collection.json` — la collection, **générée** par `build-collection.mjs`. Ne pas éditer
  à la main : modifier le générateur et relancer `node postman/build-collection.mjs`.
- `CIRAS-Local.postman_environment.json` — environnement associé (variables vides, remplies pendant le run).
- `run.mjs` — script tout-en-un : réinitialise la base, migre, seed, lance Newman, écrit les résultats.
- `results/<horodatage>/` — un dossier par exécution : `resultats.json` (rapport Newman complet, chaque
  requête/réponse/assertion) et `resume.json` (compact : compteurs + liste des échecs).

## Utilisation

**Toujours contre le Postgres jetable (`docker-compose.test.yml`), jamais contre Supabase** — la collection
crée des données (départements, classes, comptes...) à chaque passage ; les envoyer sur la base de
développement irait à l'encontre de « plus de données fictives ».

```bash
# 1. Le Postgres jetable doit tourner :
docker compose -f docker-compose.test.yml up -d

# 2. Démarrer le backend DESSUS (jamais Supabase) :
DATABASE_URL=postgresql://ciras:ciras@localhost:5433/ciras_test \
DIRECT_URL=postgresql://ciras:ciras@localhost:5433/ciras_test \
npm run start:dev

# 3. Dans un autre terminal :
npm run test:api
```

`npm run test:api` (`postman/run.mjs`) fait tout le reste : vide la base (tables métier, jamais `migrations`),
applique les migrations, crée les 4 comptes de démonstration (`DIRECTION`/`SCOLARITE`/`ENS-0001`/`CIRAS-0001`,
mot de passe `Demo2026!`), lance la collection, écrit les résultats. **Rejouable à l'identique** à chaque
appel (vérifié : deux exécutions consécutives, 158/158 assertions les deux fois).

## Ordre des dossiers (important)

Chaque dossier réutilise les identifiants capturés par les précédents — l'ordre d'exécution n'est pas
arbitraire : Santé → Authentification → Structure académique → Créneaux/Séances → Dossier → **Pointage**
(démarre puis clôture LA séance du jour, avec un scan réel suivi d'une requalification manuelle en absent,
pour enchaîner sur le circuit justificatif avec le seul étudiant du jeu de données) → Suivi (réutilise cette
même séance, déjà clôturée) → Restitution → Comptes (en dernier : la suspension/réinitialisation touche le
compte étudiant utilisé partout ailleurs).

## Routes volontairement hors du run automatique

| Route | Raison |
|---|---|
| `POST /auth/mot-de-passe` | Invalide toutes les sessions de l'appelant — casserait la suite du run. |
| `POST /auth/mot-de-passe-oublie/confirmation` | Le code OTP part par SMS (journalisé, jamais récupérable via l'API). |
| `POST /auth/telephone/confirmation` | Même raison. |
| `POST /auth/activation` | Aucune route ne crée encore un compte étudiant `en_attente_activation` — le module Dossier complet (CU9, création de compte via inscription) reste à construire. |
| `POST /fiches/:id/contestation` (cas heureux) | Nécessiterait une deuxième séance démarrable "maintenant" avec le même enseignant/classe — conflit de créneau garanti avec un seul enseignant dans le jeu de données. Le refus (fiche déjà signée) est testé ; le scénario complet est couvert par `test/suivi.e2e-spec.ts`. |

## Piège à connaître : base partagée avec `test:e2e` / `test:integration`

`test:api`, `test:e2e` et `test:integration` peuvent tous pointer sur le **même** Postgres jetable. `test:api`
se réinitialise tout seul à chaque appel, mais certains fichiers e2e/intégration font un `DELETE FROM` global
en `afterAll` (en supposant qu'ils sont seuls sur la base) : enchaîner directement un `test:api` puis un
`test:e2e`/`test:integration` peut donc faire échouer un nettoyage sur une contrainte FK à cause de données
laissées par l'autre. Dans ce cas, vider la base à la main avant de relancer :

```bash
docker exec backend-postgres-test-1 psql -U ciras -d ciras_test -c \
  "TRUNCATE TABLE fiches_chapitres, fiches_de_cours, presences, envois_sms, codes_verification, sessions, \
   bureaux_de_classe, inscriptions, seances, emplois_du_temps, chapitres, ues, classes, semestres, \
   annees_academiques, salles, departements, parents_etudiants, parents, sequences, utilisateurs CASCADE;"
```

## Bugs réels trouvés en écrivant cette collection (et corrigés)

- `GET /creneaux`, `GET /bureaux`, `GET /fiches` sans leurs paramètres optionnels → 500 : TypeORM lève une
  erreur sur une valeur `undefined` explicite dans un `where`, plutôt que de l'ignorer. Corrigé avec
  `filtresDefinis()` (`src/common/util/filtres.ts`).
- `POST /chapitres/:id/deplacement` renvoyait 201 (défaut Nest pour un POST) au lieu de 200 — ce n'est pas une
  création. Corrigé.
- Le seed créait `ENS-0001` en dehors du compteur atomique de `SequenceService` : le premier `POST /enseignants`
  après un seed régénérait la même valeur et percutait la contrainte d'unicité (500 non géré). Corrigé en
  synchronisant la séquence dans `seed.ts`.
- Module Dossier incomplet : `etudiants` (CU9 — inscription, dossier, parents ; CU31 — assiduité individuelle)
  n'existait pas du tout côté NestJS (`lib/server/modules/dossier.ts` en avait pourtant 5 routes). Construit
  (`EtudiantsController`/`EtudiantsService`) avec sa propre suite e2e (`test/etudiants.e2e-spec.ts`).
- Plusieurs modules renvoyaient les entités TypeORM brutes (ou une forme appauvrie) là où le front attend les
  DTO enrichis déjà définis dans `lib/api-types.ts` (`SeanceVue`, `CreneauVue`, `MandatVue`, `FeuilleAppel`/
  `LigneAppel`, `PresenceEtudiantVue`, `JustificatifVue`, `FicheVue`, `ProgressionUE`, `CahierEntree`,
  `LigneAvancement`) — champs imbriqués manquants (`ue`, `classe`, `enseignant`...), pas de rendu React
  cassé mais silencieux. Corrigé module par module (`planification`, `pointage`, `suivi`), avec un nouveau
  `SeanceVueService` partagé (`src/planification/services/seance-vue.service.ts`) pour éviter de dupliquer
  cinq fois la même reconstruction de `SeanceVue`. La visibilité par rôle documentée comme « limite connue »
  dans `seances.controller.ts`/`creneaux.controller.ts` (étudiant → sa classe, enseignant sans rôle
  administratif → ses séances, brouillon caché) a été portée en même temps.
- Piège d'exploitation (pas un bug de code) : un `node dist/main.js` précédent, resté vivant en arrière-plan
  d'une session antérieure sur le port 3001, a fait échouer silencieusement un nouveau démarrage
  (`EADDRINUSE` dans les logs, jamais dans la sortie de `npm run test:api`) — Postman continuait alors à
  taper sur l'ANCIEN code compilé sans le savoir. Avant de lancer `test:api`, vérifier qu'aucun processus
  n'écoute déjà le port (`netstat -ano | grep :3001`) plutôt que de faire confiance à un simple `/health`.
