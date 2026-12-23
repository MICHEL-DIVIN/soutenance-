# Contrat d'API : alignement de la structure sur le mémoire

Branche `align-structure`. Ce document liste tout ce que le web et le mobile voient changer. Les noms de tables et de
colonnes ne changent pas (le renommage viendra plus tard) ; les noms des champs JSON sont gardés partout où c'était
possible, et les anciennes formes d'écriture restent acceptées quand elles ont encore un sens.

Migration : `backend/src/database/migrations/1792108800000-AlignementStructureMemoire.ts`
(`AlignementStructureMemoire1792108800000`, irréversible : restaurer la sauvegarde pour revenir en arrière).

## 1. Semestres : ils appartiennent au parcours

Avant : catalogue fixe de 10 semestres (`sem_S1` à `sem_S10`), chacun rattaché à un niveau, et une table
`parcours_niveaux` qui disait quels niveaux un parcours couvrait.
Maintenant : chaque parcours a ses propres semestres (`semestres.parcoursId`, numéro unique dans le parcours). Un
parcours « couvre » un niveau quand il a les semestres de ce niveau (S1-S2 pour L1, ..., S9-S10 pour M2).

| Point d'API | Changement |
|---|---|
| `GET /referentiel` → `semestres[]` | Un élément par semestre de chaque parcours : `{ id, numero, type, parcoursId, niveauId }`. `niveauId` est déduit du numéro. Les identifiants ne sont plus `sem_S1`... : ne plus jamais les écrire en dur, les lire dans le référentiel (filtrer par `parcoursId` et `numero`). |
| `GET /referentiel` → `parcours[]` | `niveauIds` est gardé, déduit des semestres du parcours. |
| `POST /parcours`, `PATCH /parcours/:id` | Entrée inchangée (`niveauIds`). Créer ou élargir un parcours crée ses semestres ; retirer un niveau supprime ses deux semestres, refusé (409) si une classe est à ce niveau, si une UE s'y déroule ou si un de ces semestres est daté dans une année. |
| Réponse parcours | Ajoute `semestres: [{ id, numero, type, parcoursId }]`. |
| `DELETE /parcours/:id` | Supprime aussi ses semestres (refusé si l'un est encore référencé). |
| `GET /referentiel` → `annees[].semestres[]`, `GET /annees...` | Chaque semestre daté ajoute `parcoursId`. Une année porte désormais un semestre daté par parcours (par exemple S1 de Génie logiciel et S1 de Réseaux). |
| `POST /annees/:id/semestres` | `semestreId` (un semestre d'un parcours) : réponse inchangée, un seul semestre daté. Nouveau : `numero` (1 à 10) à la place de `semestreId` date ce numéro pour tous les parcours qui l'ont et ne l'ont pas encore dans l'année ; la réponse est alors une liste. |
| `POST /annees` → `semestres[]` | Chaque élément accepte `semestreId` ou `numero` (même règle). |
| Contrôle des dates | L'impair d'un niveau avant le pair se vérifie dans un même parcours. |

## 2. UE : plusieurs semestres par l'association `unites_enseignement_semestres`

| Point d'API | Changement |
|---|---|
| `POST /unites`, `PATCH /unites/:id` | Nouveau champ `semestreIds: string[]` (au moins un, sans doublon), semestres du parcours de l'UE et datés dans son année. L'ancien `semestreId` (un seul) reste accepté. |
| Réponse UE, `GET /referentiel` → `unites[]` | `semestreIds` remplace `semestreId`. |
| Messages | Semestre hors du parcours : « Le semestre Sn choisi n'est pas un semestre du parcours ... » (400). |
| UE déjà dans l'emploi du temps | Son parcours, son année et ses semestres ne changent plus (409). |
| ECUE (`/ues`) | Inchangé côté API ; changer d'UE un ECUE programmé exige les mêmes semestres. |
| `GET /enseignants/charge` → `ues[]` | Ajoute `semestreIds` ; `semestreId` et `numeroSemestre` restent (premier semestre de l'UE). |

## 3. Salle : elle est portée par la classe

| Point d'API | Changement |
|---|---|
| `POST /classes` | `salleId` devient obligatoire (400 sinon, 404 si la salle n'existe pas). |
| `PATCH /classes/:id` | Accepte `salleId` ; refusé (409) si la nouvelle salle est déjà occupée par une autre classe sur un des créneaux de celle-ci. |
| Réponse classe, `GET /referentiel` → `classes[]` | Ajoute `salleId`. |
| `POST /creneaux`, `PATCH /creneaux/:id` | `salleId` n'est plus accepté (400, champ interdit). |
| Réponse créneau | `salleId` et `salle` sont gardés, lus dans la classe. Ajoute `semestreIds` (semestres de l'UE au niveau de la classe) ; `semestreId` reste (le premier). |
| Conflit de salle | Deux créneaux qui se chevauchent dans la salle de leurs classes sont refusés (409). |
| `DELETE /salles/:id` | Refusé (409) tant qu'une classe l'occupe (message nouveau). |
| Séances (`GET /seances`, `GET /seances/:id`, tableau de bord, fiche) | `salle: { id, nom }` vient de la classe ; le champ `exceptionnelle` disparaît. |
| Route supprimée | `POST /seances/:id/salle` (404). |
| Notification push | `SALLE_CHANGEE` n'est plus envoyée (les anciennes restent lisibles dans le fil). |

## 4. Plus de remplaçant de séance

| Point d'API | Changement |
|---|---|
| Routes supprimées | `GET /seances/:id/remplacants`, `POST /seances/:id/remplacant` (404). |
| Réponse séance | Le champ `remplacant` disparaît ; l'enseignant est celui du créneau. |
| `POST /enseignants/:id/retrait` | La réponse ne contient plus `remplacementsLiberes`. Le transfert de créneaux (`remplacantId` de `/transfert` et `/retrait`) est inchangé : ce n'est pas un remplaçant de séance. |
| Suivi pédagogique | Le signataire d'une fiche est l'enseignant du créneau. |
| Notification push | `REMPLACEMENT` n'est plus envoyée. |
| Journal | Les libellés `salle_seance_changee` et `remplacant_affecte` restent affichés pour l'historique ; la migration y archive les anciennes valeurs. |

## 5. Bureau de classe : rattaché à l'étudiant

| Point d'API | Changement |
|---|---|
| `POST /bureaux` | Nouveau : `etudiantId` ; son inscription de l'année qui contient `dateElection` donne la classe (404 s'il n'est inscrit nulle part cette année-là). L'ancien `inscriptionId` reste accepté. Un des deux est obligatoire. |
| Réponse bureau, `GET /bureaux` | Ajoute `etudiantId` ; `inscriptionId`, `classeId`, `anneeId` sont gardés (déduits de l'inscription). |
| Unicité | Un étudiant, un rôle, une date d'élection (409 sinon). |

## 6. Autres contraintes ajoutées en base

- Matricule unique quand il est renseigné (`UQ_utilisateurs_matricule`, index partiel). La migration s'arrête avec un
  message clair si la base contient des doublons.
- Semestre daté unique par année et semestre (déjà le cas, conservé).

## 7. Ce que la migration fait des données existantes

1. Chaque parcours reçoit ses semestres d'après ses niveaux (`parcours_niveaux`), les semestres de ses UE et les
   niveaux de ses classes ; les semestres datés de l'ancien catalogue sont recopiés pour chaque parcours qui a ce
   numéro ; les UE reçoivent leur semestre par l'association ; puis `parcours_niveaux` et l'ancien catalogue
   disparaissent. Les dates d'un numéro qu'aucun parcours ne suit sont perdues (sans objet).
2. Chaque classe reçoit la salle la plus utilisée par ses créneaux (à égalité, la première par nom) ; une classe sans
   créneau reçoit la salle « Salle à attribuer » (créée si besoin) à corriger par la scolarité.
3. Les créneaux dont la salle différait de celle retenue, les salles exceptionnelles des séances et les remplaçants
   sont écrits dans le journal (auteur « Migration (alignement sur le mémoire) ») avant que leurs colonnes
   disparaissent.
4. Chaque mandat de bureau reçoit l'étudiant de son inscription ; la date d'élection doit tomber dans l'année de
   cette inscription (sinon la migration s'arrête).

## 8. Fichiers clients concernés (à adapter par l'équipe web et mobile)

Web : `lib/api-types.ts`, `lib/domain.ts`, `lib/lmd.ts`, `app/direction/calendrier-academique/page.tsx`,
`app/direction/emploi-du-temps/page.tsx`, `app/direction/seances/page.tsx`, `app/direction/ues/page.tsx`,
`app/enseignant/seances/page.tsx`, `components/enseignants/FenetresAffectation.tsx`,
`components/seances/GrilleEmploiDuTemps.tsx`, plus les formulaires de classe (salle obligatoire) et de bureau.

Mobile : `lib/types.ts`, `lib/lmd.ts`, `lib/contenus.ts`, `components/EmploiDuTemps.tsx`,
`components/EmploiDuTempsVues.tsx`, `components/SeanceLigne.tsx`, `components/CarteAppel.tsx`,
`app/(etudiant)/emploi-du-temps.tsx`, `app/fiche/[seanceId].tsx`.
