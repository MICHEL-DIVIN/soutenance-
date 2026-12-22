# ciras-api

Backend NestJS de CIRAS/eduKa - API Postgres (local, dans Docker ; Supabase est désactivé) qui a remplacé la route catch-all Next.js
(`app/api/[...chemin]`) et le datastore JSON (`lib/server/db.ts`) du dépôt racine, module par module, en
portant fidèlement les 35 cas d'utilisation (CU) du mémoire. C'est la seule API réelle du projet : le web
(`app/`, racine du dépôt) et le mobile (`mobile/`) parlent tous les deux à `ciras-api`, jamais à Next.js pour
les données.

## Sommaire

- [Architecture](#architecture)
- [Mise en place](#mise-en-place)
- [Variables d'environnement](#variables-denvironnement)
- [Base de données et migrations](#base-de-données-et-migrations)
- [Sécurité](#sécurité)
- [Mode hors ligne du pointage (CU18)](#mode-hors-ligne-du-pointage-cu18)
- [Routes de l'API](#routes-de-lapi)
- [Tests](#tests)
- [Scripts npm](#scripts-npm)
- [Déploiement](#déploiement)
- [Pièges connus](#pièges-connus)

## Architecture

Un module Nest par groupe de cas d'utilisation, plus des modules transverses. `AppModule` (`src/app.module.ts`)
les assemble et enregistre les guards globaux.

**Transverses**

| Module/dossier | Rôle |
|---|---|
| `config/` | `ConfigModule` + schéma Zod (`env.validation.ts`) - échec au démarrage si une variable manquante ou mal formée |
| `database/` | `DatabaseModule` (connexion à l'exécution), `data-source.ts` (CLI de migrations), scripts `seed.ts`/`seed-demo.ts` |
| `common/` | Filtre d'exception global, hiérarchie `DomainException`, décorateur `@Public()`, générateur d'ID, dates, chiffrement au repos |
| `identity/` | Entités `Utilisateur`/`Enseignant`/`Etudiant`/`PersonnelAdministratif` (héritage mono-table) + `Parent` - pas de contrôleurs |
| `storage/` | Port `StorageProvider` + adaptateurs disque local (dev), Supabase Storage et Cloudinary (prod), pour les justificatifs |
| `scheduler/` | Job planifié (`@Interval(5s)`) : clôture auto des séances échues, drainage de la file SMS |
| `health/` | `GET /health`, vérifie aussi la connexion DB |

**Modules métier**

| Module | Dossier | Couvre |
|---|---|---|
| Comptes / Auth | `auth/` | CU1, 21, 24, 25, 26, 34, 35 - connexion, activation, mot de passe (oublié/changement), téléphone, gestion des comptes enseignants/étudiants |
| Dossier | `dossier/` | CU9 (dossier étudiant, parents), CU31 (assiduité individuelle), bureau de classe, inscriptions |
| Planification | `planification/` | CU9 (structure académique), 10, 11, 12, 13, 32 - départements/classes/UE/chapitres/salles/années/semestres, créneaux, séances, charge enseignants |
| Pointage | `pointage/` | CU6, 16, 17, 18, 19, 23, 28 (+ mode hors ligne, voir plus bas) - démarrage, QR dynamique, scan, saisie manuelle, clôture, justificatifs |
| Suivi | `suivi/` | CU5, 7, 8, 30, 33 - fiche de cours, signature manuscrite, contestation, cahier de texte, avancement pédagogique |
| Restitution | `restitution/` | CU22, 29 - notifications, tableaux de bord par rôle, export CSV |

Chaque module suit la même forme : `*.controller.ts` (routes + guards `@Roles`), `services/*.service.ts`
(logique), `entities/*.entity.ts` (TypeORM), `dto/*.dto.ts` (`class-validator`). Les services de type « vue »
(`SeanceVueService`, `creneauVue()`) reconstruisent les DTO enrichis attendus par les clients (`lib/api-types.ts`
à la racine du dépôt) en un seul aller-retour base, pour éviter le N+1 sur les listes.

## Mise en place

```bash
npm install
cp .env.example .env   # renseigner CIRAS_CLE_CHIFFREMENT au minimum ; DATABASE_URL / DIRECT_URL pointent déjà le Postgres Docker
npm run db:up          # démarre Postgres dans Docker (docker-compose.yml) et attend qu'il soit prêt
npm run migration:run  # crée le schéma
npm run seed           # comptes de base ; puis `npm run seed:demo` pour le jeu de données riche
npm run start:dev
```

Docker Desktop doit être installé et lancé. `npm run db:down` arrête la base (données conservées dans le volume
`ciras-dev-donnees`), `npm run db:reset` la supprime et repart d'une base vide, `npm run db:logs` suit ses journaux.

**Retour à Supabase** (désactivé, pas supprimé) : dans `.env`, décommenter les lignes préfixées `#[SUPABASE]` et
commenter les deux chaînes `localhost`. Motif du passage au Postgres local : la base Supabase était à Dublin, chaque
requête payait 3 à 6 allers-retours de 100 à 200 ms.

```bash
```

`ConfigModule` valide l'environnement au démarrage (`src/config/env.validation.ts`) : toute variable
obligatoire manquante ou mal formée fait échouer le boot avec un message explicite, plutôt que de démarrer
dans un état à moitié configuré.

## Variables d'environnement

Voir `.env.example` pour le détail ; résumé :

| Variable | Obligatoire | Rôle |
|---|---|---|
| `DATABASE_URL` | oui | Postgres Docker local (`postgresql://ciras:ciras@localhost:5432/ciras`) - utilisé par l'application à l'exécution. [SUPABASE désactivé : pooler *transaction*, port 6543] |
| `DIRECT_URL` | oui | Même base - utilisé uniquement par le CLI de migrations. [SUPABASE désactivé : pooler *session*, port 5432] |
| `CIRAS_CLE_CHIFFREMENT` | oui | Clé AES-256 (32 octets, base64url) pour le chiffrement au repos (identité, justificatifs) - voir [Sécurité](#sécurité). Secret de premier ordre, jamais dans le dépôt |
| `PORT` | non (déf. 3001) | Port HTTP |
| `NODE_ENV` | non (déf. development) | `development` / `test` / `production` |
| `CORS_ORIGINS` | non | Origines web autorisées, séparées par des virgules. **Vide : CORS désactivé en production** (aucun site tiers ne peut lire une réponse - suffisant pour l'application mobile, que CORS ne concerne pas, et pour un site web qui passe par son relais `/api-ciras`) ; ouvert à toutes les origines hors production. À renseigner seulement si le site appelle l'API directement depuis le navigateur |
| `TZ` / `CIRAS_FUSEAU` | non (déf. `Africa/Brazzaville`) | Fuseau horaire des heures de séance (voir `src/config/fuseau.ts`) ; `TZ` défini par l'hébergeur garde la priorité |
| `CIRAS_CAMPUS_LAT` / `CIRAS_CAMPUS_LNG` | ensemble ou pas du tout | Centre du périmètre géofencé (CU17) - actif seulement si les deux sont renseignées |
| `CIRAS_CAMPUS_RAYON` | non (déf. 300m) | Rayon du périmètre |
| `CIRAS_GEOFENCE` | non (déf. on) | `on`/`off` - coupe-circuit du contrôle de position |
| `CIRAS_SMS_FOURNISSEUR` | non | `gesflow` / `twilio` / `africastalking` / `d7` - sans lui, les SMS sont simulés (outbox journalisée, jamais envoyée) |
| `CIRAS_SMS_COMPTE` / `CIRAS_SMS_SECRET` | avec `CIRAS_SMS_FOURNISSEUR` | Identifiants du fournisseur SMS (D7 : le jeton API dans `CIRAS_SMS_SECRET`, sans compte) |
| `CIRAS_SMS_EXPEDITEUR` | avec Twilio | Numéro expéditeur (D7 : nom d'expéditeur, `SignOTP` par défaut) |
| `CIRAS_SMS_URL` | non | Surcharge d'URL (tests) |
| `EXPO_ACCESS_TOKEN` | non | Jeton d'accès Expo pour les notifications push, seulement si la sécurité renforcée des notifications est activée sur le projet EAS |
| `CIRAS_SMS_DESTINATAIRES_AUTORISES` | non | Liste blanche (environnements de test du fournisseur) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | ensemble ou pas du tout - **désactivées dans `.env`** (Cloudinary est actif) | Bucket privé Supabase Storage pour les justificatifs ; sans eux, repli sur disque local (dev/tests uniquement - jamais en production, le système de fichiers de Render est éphémère) |
| `SUPABASE_STORAGE_BUCKET` | non (déf. `justificatifs`) | Nom du bucket |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | les trois ensemble ou pas du tout | Stockage Cloudinary des justificatifs, **prioritaire sur Supabase** quand il est configuré. Fichiers envoyés chiffrés, en `raw` et livraison `authenticated` (aucune URL publique). Si Supabase reste configuré, les fichiers déjà envoyés restent lisibles (repli en lecture) |

## Base de données et migrations

Deux chaînes de connexion, deux usages (identiques avec le Postgres Docker local) :
- `DATABASE_URL` - application à l'exécution (`src/database/database.module.ts`, pool de 10 connexions).
- `DIRECT_URL` - CLI de migrations (`src/database/data-source.ts`) uniquement.

[SUPABASE - désactivé] Avec Supabase, `DATABASE_URL` était le pooler en mode transaction (port 6543) et
`DIRECT_URL` le pooler en mode session (port 5432) : le mode transaction de PgBouncer ne supporte pas fiablement
les opérations DDL.

**Performances** : les sessions résolues sont gardées 15 s en mémoire (`SessionService`, invalidées à la
déconnexion, au changement de mot de passe et à la suspension) et les réponses sont compressées en gzip (`main.ts`).

`synchronize` est toujours `false`, y compris en développement : le schéma n'évolue que par migration.

```bash
npm run migration:generate -- src/database/migrations/NomDeLaMigration
npm run migration:run
npm run migration:revert
```

Historique des migrations (`src/database/migrations/`) : `InitSchema` → `AjoutEnvoisSms` → `StructureAcademique`
→ `CreneauxEtSeances` → `InscriptionsEtPointage` → `SuiviFichesDeCours` → `ModeHorsLigne` (secret de séance HMAC
+ traçabilité des scans + index unique anti-fraude sur l'appareil, voir plus bas) → `ChiffrementDonneesSensibles`
(chiffrement au repos de l'identité - celle-ci n'est pas qu'un changement de schéma, elle rechiffre les lignes
déjà en base : voir le commentaire en tête du fichier avant de la rejouer) → `ChiffrementMotifsJustificatifs` →
`ProtectionDonneesAuthentification` → `RecapitulatifAbsencesParents` → `MessageLibreScolariteParents` →
`OrdreSemestreLmd` → `CycleSemestreLicenceMaster` → `CalendrierAcademique` → `ImportInscriptionsActivationDirecte` →
`IntegriteDonnees` → `IntegriteCyclesEtCalendrier` (libellé de semestre unique par cycle, dates du calendrier
académique) - TypeORM exécute toute migration absente de la table `migrations`, même plus ancienne que la dernière
appliquée : une base qui a reçu `IntegriteDonnees` avant les migrations de cycle les rattrape normalement ;
`IntegriteDonnees` (voir [Intégrité des données](#intégrité-des-données) : elle cherche d'abord les doublons et
incohérences déjà présents et s'arrête en les listant, sans rien modifier, s'il y en a).

### Intégrité des données

Aucun doublon ni aucune incohérence ne passe ; chaque refus est un 400/404/409 explicite, jamais une erreur 500.
Deux niveaux : le service contrôle et explique (message clair), la base garantit (index uniques, `CHECK`,
exclusion), y compris entre deux requêtes simultanées.

| Règle | Service | Base |
|---|---|---|
| Libellés uniques : départements, classes (dans tout l'établissement), salles, UE, années ; semestres dans leur année et leur cycle (licence/master) ; chapitres entre frères ; événements du calendrier (même type, même période) | Casse, accents, espaces et ponctuation ignorés (`normaliserLibelle`) | `UQ_*` sur `lower(btrim(...))` |
| Un étudiant inscrit une seule fois par année ; l'étudiant et l'année d'une inscription ne se modifient pas | 409 / 400 | `IDX_a9ef…` unique |
| Un étudiant n'est créé qu'une fois (nom, prénom, date de naissance - même règle que l'import) | 409, sous le verrou de l'import | (chiffré : contrôle applicatif) |
| Un numéro de téléphone par compte, par parent | 409, numéro normalisé et validé (enseignants compris) | `UQ_utilisateurs_contact`, `UQ_parents_contact` |
| Une fiche de cours par séance | 409 entre deux soumissions simultanées | `UQ_fiches_seance` |
| Élections : élu étudiant et inscrit dans la classe, date dans l'année et pas dans le futur, pas de réélection ni de cumul délégué/sous-délégué | 400 / 409 | `UQ_bureaux_election` |
| Références existantes et du bon type (titulaire et enseignant d'un créneau = enseignant ; inscrit et élu = étudiant) | 404 / 400 | clés étrangères |
| Dates réelles `AAAA-MM-JJ` (`@EstDate`), filtres `du`/`au` compris (`periodeFiltre`) | 400 | type `date` |
| Années sans chevauchement, semestre dans son année et sans chevauchement dans son cycle (1er avant 2e), événement du calendrier dans son année, fin jamais avant le début, créneau et séance qui finissent après avoir commencé | 400 / 409 | `CHK_*`, `EXCL_annees_periode` |
| Arbre des chapitres sans cycle, parent dans la même UE, pas de changement d'UE | 400 | `CHK_chapitres_parent` |
| Créneau publié (séances générées) non modifiable ; report vérifié à la nouvelle date (classe, enseignant, salle libres) | 409 | - |

Les entités déclarent tous ces index et contraintes (`synchronize: false` pour les index sur expression) :
`npm run migration:generate` sur une base migrée ne trouve aucune différence.

**Comptes de démonstration** : `npm run seed` crée les 4 comptes de base (`DIRECTION`/`SCOLARITE`/`ENS-0001`/
`CIRAS-0001`, mot de passe `Demo2026!`) ; `npm run seed:demo` ajoute un jeu de données riche (classes, créneaux,
séances passées effectuées avec présences, fiches de cours) - sur une base sans classes uniquement : il s'arrête
s'il en trouve.

**Règle absolue de cette base** : les scripts de seed, les migrations générées et les suites de tests ne
doivent **jamais** s'exécuter contre Supabase sans confirmation explicite préalable - voir
[Pièges connus](#pièges-connus) pour le déroulé sûr (Postgres jetable local d'abord, Supabase seulement sur
demande explicite, migration relue avant application).

## Notifications push

L'application mobile (étudiant, enseignant) reçoit des notifications push via **Expo Push** (`src/push/`),
qui relaie vers FCM sur Android et APNs sur iOS. Elles complètent les notifications in-app (`GET /notifications`,
calculées à la demande) et les SMS aux parents : elles préviennent sans que l'application soit ouverte.

| Événement | Destinataires | Écran ouvert au toucher |
|---|---|---|
| Justificatif validé ou refusé (CU14) | l'étudiant | Présences |
| Absence enregistrée - clôture ou saisie de secours (CU19, CU28, CU6) | l'étudiant | Présences |
| Fiche de cours soumise par le délégué (CU5) | l'enseignant signataire | Fiches à signer |
| Fiche contestée (CU7) | le délégué rédacteur | Fiches de cours |
| Séance clôturée automatiquement (CU28) | l'enseignant | La séance |
| Séance annulée, reportée, changement de salle (CU12, CU13) | la classe et l'enseignant | Emploi du temps / la séance |
| Remplaçant désigné (CU13) | le remplaçant | La séance |
| Congé ou session d'examens qui annule des séances (CU37) | chaque personne concernée, un seul message | Emploi du temps / séances |

- **Jetons** : table `jetons_push` (migration `JetonsPush`), un jeton par téléphone, rattaché à la **session** qui
  l'a enregistré (`POST /notifications/push-token`, rôles étudiant et enseignant). La session supprimée -
  déconnexion, mot de passe changé, suspension, expiration - supprime le jeton en cascade : un téléphone
  déconnecté ne reçoit plus rien.
- **Jamais bloquant** : chaque envoi part sans être attendu, après l'action qui le déclenche, et ne lève jamais
  d'erreur. Un téléphone qu'Expo déclare inconnu (`DeviceNotRegistered`, application désinstallée) voit son
  jeton supprimé.
- **Tests** : `test/push.e2e-spec.ts` remplace le transport (`TRANSPORT_PUSH`) par un faux qui enregistre les
  messages - aucun test ne joint les serveurs d'Expo.
- **Mise en service** côté mobile (projet EAS, Firebase, build) : voir `mobile/README.md`.

## Sécurité

- **Sessions** : tokens opaques (pas de JWT), hash SHA-256 stocké côté serveur (jamais le token brut),
  expiration 7 jours. Changer son mot de passe invalide instantanément toutes les sessions.
- **Rôles** : jamais stockés, toujours dérivés du type de compte (`auth/roles.ts::deriverRoles`) - un
  enseignant peut cumuler un rôle administratif (`roleAdministratif`) sur le même compte, `RolesGuard` vérifie
  donc une intersection d'ensembles, pas une égalité.
- **Trois guards globaux**, dans cet ordre (`auth/auth.module.ts`) : `SessionAuthGuard` (résout la session,
  401 `NON_AUTHENTIFIE` sinon) → `MustChangePasswordGuard` (403 `MOT_DE_PASSE_A_CHANGER`, liste blanche
  explicite via `@AllowWhilePasswordChangeRequired()`) → `RolesGuard` (RBAC, `@Roles(...)`). `ThrottlerGuard`
  s'exécute avant, déjà global depuis `AppModule`. Une route `@Public()` (connexion, activation, mot de passe
  oublié...) échappe à l'authentification.
- **Anti-bruteforce** (`@nestjs/throttler`) : 120 req/min par défaut, resserré route par route sur
  `POST /auth/connexion` (20/min), `/activation` et `/mot-de-passe-oublie/confirmation` (10/min),
  `/mot-de-passe-oublie` (5/min).
- **Mots de passe** : argon2id (`argon2`).
- **Validation d'entrée** : `class-validator`/`class-transformer` en global (`ValidationPipe({whitelist,
  forbidNonWhitelisted, transform})`) ; le filtre d'exception global (`HttpExceptionFilter`) renvoie toujours
  l'enveloppe `{erreur, code}` attendue par les deux clients.
- **En-têtes/CORS** : `helmet()`, `trust proxy` (Render est derrière un reverse proxy), CORS :
  liste blanche explicite avec `credentials:true` (jamais de wildcard, le cookie de session est httpOnly), ou
  désactivé en production quand `CORS_ORIGINS` est vide (`config/cors.ts` : fermé par défaut, jamais ouvert).
- **Chiffrement au repos** (`common/util/chiffrement.ts`, AES-256-GCM, clé `CIRAS_CLE_CHIFFREMENT`) :
  - Identité - `nom`/`prénom`/`contact`/`date de naissance` sur `UtilisateurEntity` (donc enseignants,
    étudiants, personnel) et sur `ParentEntity`. `nom`/`prénom`/`date de naissance` sont chiffrés en mode
    **non déterministe** (IV aléatoire) ; `contact` en mode **déterministe** (IV dérivé de la valeur par HMAC)
    pour que `WHERE contact = ...` continue de fonctionner (vérification d'unicité de numéro) - voir les
    commentaires de `chiffrement.ts` pour le compromis de sécurité que ce second mode implique.
  - Conséquence assumée : `nom`/`prénom` n'étant plus filtrables/triables en SQL, les recherches
    (`GET /comptes-etudiants?recherche=`, `GET /etudiants?q=`) et les tris par nom (`GET /referentiel`,
    `GET /enseignants/charge`, remplaçants possibles) se font en mémoire après déchiffrement, pas en base.
  - Fichiers justificatifs (`storage/local-disk.provider.ts`, `supabase-storage.provider.ts`,
    `cloudinary-storage.provider.ts`) - chiffrés au repos sur les trois backends de stockage ; côté Supabase
    Storage et Cloudinary, le vrai type MIME est empaqueté **dans** le contenu chiffré plutôt que laissé en clair.
    Cloudinary ne reçoit donc que des octets opaques : pas de miniatures ni de transformations, la lecture passe
    par le serveur, qui contrôle l'accès (propriétaire ou scolarité) puis déchiffre.
- **Géofencing** (CU17) : Haversine, marge de tolérance GPS plafonnée à 100 m (`pointage/regles.ts`), pour ne
  pas pouvoir déjouer le périmètre en déclarant une précision GPS gonflée.

## Mode hors ligne du pointage (CU18)

Le QR de pointage n'est pas un jeton aléatoire comparé côté serveur : c'est un HMAC-SHA256 dérivé de
`(secretSeance, tranche temporelle de 30s)` (`pointage/regles.ts` + `qr-code.ts`). Le secret est distribué une
fois, au démarrage et à chaque lecture du QR (`GET seances/:id/qr`), uniquement au titulaire/remplaçant.

- Le prof (mobile ou web) met ce secret en cache local dès qu'il l'obtient ; si le réseau tombe ensuite, il
  continue à générer le QR **localement**, sans round-trip serveur, jusqu'à l'heure de fin (+ 5 min de grâce
  pour la dérive d'horloge du téléphone).
- L'étudiant hors ligne met son scan en file locale (position GPS capturée par anticipation, appareil
  matériel - fonctionne sans réseau) ; la file se vide automatiquement au retour du réseau via
  `POST /pointage/scan-differe` (lot de scans, traités dans l'ordre chronologique déclaré, chacun avec sa
  propre validation - un échec sur l'un n'affecte pas les autres).
- **Anti-fraude à la resynchronisation** : un index unique partiel Postgres (`IDX_appareil_unique_etudiant`,
  restreint aux étudiants) empêche un même appareil physique d'être pinné à deux comptes étudiants différents
  - corrige au passage une faille qui existait déjà en ligne (rien n'empêchait avant deux comptes jamais
  pinnés de s'enregistrer sur le même téléphone).
- La validité du QR dépend des bornes horaires **officielles** de la séance (démarrage/fin prévue), jamais du
  moment de la vérification : un scan réalisé hors ligne reste valide quelle que soit la durée écoulée avant
  sa resynchronisation.

Voir `pointage/services/pointage.service.ts` (`construireReponseQR`, `scanner`, `scannerDiffere`,
`pinAppareilOuVerifier`) et les tests `test/pointage.e2e-spec.ts` (bloc « scan différé (hors ligne) ») pour le
détail. Reste à faire, non automatisable : un test réel sur téléphone en mode avion.

## Routes de l'API

`@Public()` = aucune authentification requise. Sans `@Roles(...)` = n'importe quel utilisateur authentifié.
Liste complète, par module :

**Auth/Comptes** (`auth/`)

| Route | Rôle |
|---|---|
| `POST /auth/connexion` | public |
| `POST /auth/deconnexion` | public |
| `GET /auth/moi` | authentifié |
| `POST /auth/activation` | public |
| `POST /auth/mot-de-passe` | authentifié |
| `POST /auth/mot-de-passe-oublie` | public |
| `POST /auth/mot-de-passe-oublie/confirmation` | public |
| `POST /auth/telephone` / `/confirmation` | authentifié |
| `POST /enseignants` | direction |
| `GET /comptes-etudiants` | scolarité |
| `POST /comptes-etudiants/:id/suspension` / `/reactivation` / `/reinitialisation-appareil` | scolarité |

**Dossier** (`dossier/`) - tout sous rôle scolarité : `GET/POST /etudiants`, `GET /etudiants/:id`,
`POST /etudiants/:id/parents`, `GET /etudiants/:id/assiduite`, `GET/POST /bureaux`, `POST /inscriptions`,
`PATCH /inscriptions/:id`.

**Planification** (`planification/`) : `GET /referentiel` (authentifié), `GET/POST/PATCH/DELETE /creneaux`
(lecture authentifiée, écriture direction), `GET /seances`, `GET /seances/:id` (authentifié), annulation/
report/salle/remplaçant (direction), `POST /semestres/:id/publication` (direction), `GET /enseignants/charge`
(direction), CRUD structure académique (départements/classes/UE/chapitres/salles/années/semestres) sous
`direction` (`structure.controller.ts`).

**Pointage** (`pointage/`) : `POST /seances/:id/demarrage`, `GET /seances/:id/qr`, `GET /seances/:id/appel`,
`POST /seances/:id/presences`, `POST /seances/:id/cloture` (rôle enseignant) ; `POST /pointage/scan`,
`POST /pointage/scan-differe` (rôle étudiant) ; `GET /presences/moi`, `POST /presences/:id/justificatif` (rôle
étudiant ; jusqu'à 5 pièces, champ `fichiers` - le champ `fichier` à pièce unique reste accepté) ; `POST /presences/:id/decision`, `GET /justificatifs` (rôle scolarité) ;
`GET /fichiers/justificatifs/:id` (pièce principale) et `GET /fichiers/justificatifs/:id/:pieceId` (une pièce précise) (accès contrôlé en code, pas par rôle statique - propriétaire ou scolarité).

**Suivi** (`suivi/`) : `GET /delegue/seances`, `POST /seances/:id/fiche` (étudiant délégué) ; `GET /fiches`,
`POST /fiches/:id/signature` / `/contestation`, `GET /enseignant/ues` (enseignant) ; `GET /progression`
(enseignant, direction) ; `GET /cahier-de-texte` (étudiant) ; `GET /avancement` / `/detail` (direction).

**Restitution** (`restitution/`) : `GET /notifications` (authentifié) ; `GET /tableau-de-bord` (scolarité,
direction) ; `GET /assiduite-cours` (enseignant) ; `GET /export` (authentifié, périmètre filtré par rôle).

**Santé** : `GET /health` - public, vérifie aussi la connexion DB.

75 de ces routes sont couvertes par la collection Postman (voir [Tests](#tests)) ; le détail exact des DTO
d'entrée/sortie de chacune vit dans `lib/api-types.ts` à la racine du dépôt (contrat partagé avec le web et le
mobile) et dans les `dto/*.dto.ts` de chaque module.

## Tests

Trois niveaux, chacun avec sa propre config Vitest, plus la collection Postman :

```bash
npm run test              # unitaires - logique pure, repositories mockés, aucune base
npm run test:integration  # intégration - contre un vrai Postgres (docker-compose.test.yml, JAMAIS Supabase)
npm run test:e2e          # e2e - HTTP complet (supertest) contre la même base
npm run test:cov          # couverture (seuils dans vitest.config.ts)
npm run test:api          # collection Postman/Newman - voir postman/POSTMAN.md
```

Pour lancer intégration/e2e en local avec un Postgres jetable :

```bash
docker compose -f docker-compose.test.yml up -d
DATABASE_URL=postgresql://ciras:ciras@localhost:5433/ciras_test \
DIRECT_URL=postgresql://ciras:ciras@localhost:5433/ciras_test \
npm run migration:run && npm run test:integration && npm run test:e2e
```

CI (`.github/workflows/backend-ci.yml`, déclenchée sur les PR/push touchant `backend/**`) : `lint` → `unit`
→ `integration` → `e2e`, ces deux derniers contre un service Postgres éphémère (jamais Supabase), même logique
que le Postgres jetable local.

Pour la collection Postman (75 routes chaînées, réutilise les identifiants renvoyés par les requêtes
précédentes), voir `postman/POSTMAN.md` : ordre des dossiers, routes volontairement exclues, piège de base
partagée avec `test:e2e`/`test:integration`, et journal des bugs réels trouvés en l'écrivant.

## Scripts npm

| Script | Rôle |
|---|---|
| `start:dev` | Démarrage avec rechargement à chaud |
| `build` | Compilation (`nest build`) |
| `lint` | `oxlint --type-aware` |
| `test` / `test:integration` / `test:e2e` / `test:cov` | Voir [Tests](#tests) |
| `test:api` | Collection Postman/Newman |
| `migration:generate` / `migration:run` / `migration:revert` | CLI TypeORM (sur `DIRECT_URL`) |
| `seed` | Crée les 4 comptes de démonstration de base |
| `seed:demo` | Reconstruit un jeu de données riche par-dessus (idempotent) |

## Déploiement

Cible Render (voir le document de déploiement du mémoire) : `GET /health` est le premier endpoint vérifié
après déploiement (répond `{"statut":"ok","base":"connectee"}` seulement si la connexion Postgres fonctionne
réellement, pas juste si le process est vivant). En production, `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`
doivent être configurées avant tout déploiement - sans elles, `main.ts` journalise un avertissement au
démarrage : les justificatifs partiraient sur le disque éphémère de Render et seraient perdus au redéploiement
suivant.

## Pièges connus

- **Jamais de test/seed/migration contre Supabase sans confirmation explicite** (désormais désactivé dans `.env` :
  les migrations et seeds visent le Postgres Docker local). Le flux sûr : Postgres jetable local
  (`docker-compose.test.yml`) pour tout test, migration relue à la main, puis
  seulement sur demande explicite `npm run migration:run` sans override d'URL (utilise `.env`, donc Supabase).
- **Process resté vivant sur le port 3001** : un `node dist/main.js` précédent qui n'a pas été arrêté proprement
  fait échouer silencieusement un nouveau démarrage (`EADDRINUSE`, visible seulement dans les logs du process,
  pas dans la sortie d'un script qui l'appelle). Vérifier avant de relancer : `netstat -ano | grep :3001`, puis
  `taskkill //PID <pid> //T //F` sous Windows (un simple `kill` ne suffit pas toujours dans Git Bash).
- **Base de test locale « sale »** entre deux sessions de travail (données laissées par un run précédent) :
  tronquer avant de rejouer une suite qui suppose une base vide plutôt que de déboguer un échec de contrainte
  FK qui n'a rien à voir avec le code - les 21 tables métier, jamais `migrations`.
- **Régénérer la collection Postman après toute modification de `build-collection.mjs`** : `npm run test:api`
  exécute le JSON déjà généré (`CIRAS-API.postman_collection.json`), pas le générateur - éditer l'un sans
  relancer `node postman/build-collection.mjs` n'a aucun effet.
- **Chiffrement au repos** : perdre `CIRAS_CLE_CHIFFREMENT` rend irrécupérables toutes les données déjà
  chiffrées avec elle (identité, justificatifs) - à sauvegarder comme un secret de premier ordre. Ne jamais la
  régénérer sans avoir d'abord fait tourner une migration de déchiffrement/rechiffrement sur les données
  existantes (voir le modèle dans `ChiffrementDonneesSensibles`).
