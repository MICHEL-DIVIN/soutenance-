# Correspondance entre le modèle relationnel v7 du mémoire et le code

Le code garde ses conventions : tables au pluriel, colonnes en camelCase, identifiants texte générés par
`genererId` (préfixe + suffixe aléatoire). La STRUCTURE suit le modèle v7 : mêmes tables, mêmes liens, mêmes
colonnes obligatoires ou facultatives, mêmes unicités et mêmes règles de suppression (RESTRICT, SET NULL, CASCADE).
La migration qui fait passer une base existante à cette structure est
`backend/src/database/migrations/1792195200000-StructureAcademiqueV7.ts`.

Légende : NN obligatoire, U unique, FK clé étrangère (règle de suppression entre parenthèses).

## 1. Catalogue

| Mémoire (v7) | Code | Remarques |
|---|---|---|
| `cycle(id, code U, libelle, nb_annees, commentaire, actif)` | `cycles(id, code U, nom, nbAnnees, commentaire, actif)` | `libelle` s'appelle `nom` dans le code. |
| `filiere(id, code U, libelle, commentaire, actif)` | `filieres(id, code U, nom, commentaire, actif)` | La filière n'a plus de cycle (l'ancienne colonne `cycleId` est supprimée). |
| `niveau(id, rang U, libelle, commentaire, actif)` | `niveaux(id, ordre U, libelle, commentaire, actif)` | Catalogue fixe `niv_L1` à `niv_M2`, en lecture seule ; `rang` s'appelle `ordre`. |
| `parcours(id, code U, libelle, commentaire, actif, filiere_id NN (RESTRICT), cycle_id (SET NULL))` | `parcours(id, code U, nom, troncCommun, commentaire, actif, filiereId NN, cycleId)` | `troncCommun` est gardé en plus (voir 4). |
| `semestre(id, code U, libelle, rang, parite, actif, filiere_id NN, cycle_id NN, niveau_id NN (RESTRICT), parcours_id (SET NULL))` | `semestres(id, code U, libelle, numero, type, actif, filiereId NN, cycleId NN, niveauId NN, parcoursId)` | `rang` s'appelle `numero` (1 à 10), `parite` s'appelle `type` (énumération `impair`/`pair`). Le semestre n'appartient plus obligatoirement à un parcours. |
| `classe(id, libelle U, commentaire, actif, libelle_niveau, libelle_filiere, libelle_cycle, libelle_parcours, filiere_id, cycle_id, niveau_id, parcours_id (tous SET NULL), code_matricule)` | `classes(id, nom U, commentaire, actif, libelleNiveau, libelleFiliere, libelleCycle, libelleParcours, filiereId, cycleId, niveauId, parcoursId, codeMatricule)` | Références facultatives, libellés recopiés à l'enregistrement. La salle quitte la classe pour la classe de l'année. |
| `ue(id, code U, libelle, nb_credits, credits_disponibles, commentaire, actif, filiere_id NN, cycle_id NN, niveau_id NN, semestre_id NN (RESTRICT), parcours_id (SET NULL))` | `unites_enseignement(id, code U, nom, nbCredits, creditsDisponibles, commentaire, actif, filiereId NN, cycleId NN, niveauId NN, semestreId NN, parcoursId)` | Une UE appartient à UN semestre ; filière, cycle et niveau sont recopiés du semestre par le service. La table de liaison UE-semestres et la colonne `anneeId` sont supprimées. |
| `ecue(id, code, libelle, nb_heures, nb_credits, commentaire, actif, coef, note_plancher, ue_id NN (RESTRICT), titulaire_id (SET NULL)) U(ue_id, code)` | `ues(id, code, nom, volumeHoraire, nbCredits, commentaire, actif, coef, notePlancher, uniteId NN, titulaireId) U(uniteId, code)` | La table des ECUE garde son nom historique `ues` (type `UE` dans les clients) ; l'UE est `unites_enseignement`. |
| `salle(id, code U, libelle, nb_places, commentaire, actif)` | `salles(id, code U, nom, capacite, commentaire, actif)` | L'ancienne colonne `batiment` est versée dans `commentaire` par la migration. |
| `contenu_notionnel(id, ecue_id NN (CASCADE), contenu_parent_id (CASCADE), titre, objectif_pedagogique, ordre) U(ecue_id, titre)` | `contenus_notionnels(id, ecueId NN, contenuParentId, titre, objectifPedagogique, ordre) U(ecueId, titre)` | Association réflexive « contient » (sous-contenus, migration `1792281600000-SousContenusNotionnels.ts`) : le parent appartient au même ECUE, pas de boucle ; seuls les contenus sans sous-contenus se cochent dans une fiche ; un contenu découpé est traité quand tous ses sous-contenus le sont ; `tauxContenus` porte sur les contenus sans sous-contenus. |

## 2. Déclinaison par année

| Mémoire (v7) | Code | Remarques |
|---|---|---|
| `annee_academique(id, libelle U, date_ouverture, date_cloture, en_cours, reconductible, archivee_le, archivee_par)` | `annees_academiques(id, libelle U, dateDebut, dateFin, enCours, reconductible, archiveeLe, archiveePar)` | Une seule année `enCours` (index unique partiel). |
| `semestre_annee(id, date_ouverture, date_cloture, ouvert, semestre_id NN (RESTRICT), annee_id NN (CASCADE)) U(semestre_id, annee_id)` | `semestres_annees(id, dateDebut, dateFin, ouvert, semestreId NN, anneeId NN) U(semestreId, anneeId)` | `ouvert` ajouté. |
| `ue_annee(id, nb_credits, credits_disponibles, reconduite, ajustements, ue_id NN (RESTRICT), annee_id NN (CASCADE)) U(ue_id, annee_id)` | `ues_annees(id, nbCredits, creditsDisponibles, reconduite, ajustements, uniteId NN, anneeId NN) U(uniteId, anneeId)` | Nouvelle table ; routes `POST/PATCH/DELETE /unites-annees`. |
| `classe_annee(id, libelle, effectif_max NN, actif, itinerante, classe_id NN (RESTRICT), annee_id NN (RESTRICT), salle_id (SET NULL)) U(classe_id, annee_id)` | `classes_annees(id, libelle, effectifMax NN, actif, itinerante, classeId NN, anneeId NN, salleId) U(classeId, anneeId)` | Nouvelle table ; routes `POST/PATCH/DELETE /classes-annees`. |

## 3. Tables qui se rattachent à la classe de l'année

| Mémoire (v7) | Code | Remarques |
|---|---|---|
| `inscription(..., classe_annee_id NN (RESTRICT)) U(etudiant_id, classe_annee_id)` | `inscriptions(..., classeAnneeId NN) U(etudiantId, classeAnneeId)` | Remplace `classeId` + `anneeId`. |
| `emploi_du_temps(..., ecue_id NN, enseignant_id NN, classe_annee_id NN (RESTRICT))` | `emplois_du_temps(..., ueId NN, enseignantId NN, classeAnneeId NN)` | Remplace `classeId` ; l'année et la salle se lisent dans la classe de l'année. |
| `bureau_de_classe(..., classe_annee_id NN (RESTRICT))` | `bureaux_de_classe(..., classeAnneeId NN)` | Remplace `classeId` + `anneeId`. |

Les autres tables (utilisateurs, séances, présences, fiches, etc.) ne changent pas. Les renommages
`statut` en `actif`, `description` en `commentaire` et `name` en `libelle` ne portent que sur les 13 tables de la
structure ; `presence`, `seance`, `inscription`, `emploi_du_temps` et `envoi_sms` gardent `statut`, et
`appareil_connu` garde `description`.

## 4. Écarts assumés

1. **Nommage** : tables au pluriel et colonnes en camelCase ; `nom` pour `libelle` (cycle, filière, parcours, classe, UE, ECUE, salle), `ordre` pour `rang` (niveau), `numero` et `type` pour `rang` et `parite` (semestre), `volumeHoraire` pour `nb_heures`, `capacite` pour `nb_places`, `dateDebut`/`dateFin` pour `date_ouverture`/`date_cloture`.
2. **Identifiants** : texte (`genererId`) au lieu de SERIAL ; les clés étrangères sont donc en `text`. Les lignes créées par la migration reçoivent un identifiant déterministe (`cla_` ou `uea_` + empreinte md5).
3. **Noms de tables historiques** : les ECUE restent dans `ues` et les UE dans `unites_enseignement`.
4. **`parite`** : énumération `type_semestre` (`impair`, `pair`) au lieu d'un VARCHAR libre.
5. **`troncCommun`** : colonne gardée sur `parcours` (absente du modèle v7), à la demande.
6. **Années** : contrainte d'exclusion existante gardée (deux années ne se chevauchent pas).
7. **Une inscription par étudiant et par année** : le modèle v7 ne garantit que l'unicité (étudiant, classe de l'année). La règle « une seule inscription dans l'année » est vérifiée par le service (verrou consultatif PostgreSQL), plus par la base.
8. **Planification** : un créneau n'est accepté que si l'UE de l'ECUE est ouverte pour l'année (`ues_annees`) et si le semestre est daté dans l'année (`semestres_annees`).
9. **Valeurs par défaut** : `nbCredits` et `creditsDisponibles` valent 0 et `coef` vaut 1 quand ils ne sont pas saisis (les données existantes n'en avaient pas).
10. **Effectif maximal** : la migration prend la capacité de l'ancienne salle de la classe, 0 si la classe n'avait pas de salle (classe alors marquée itinérante).
11. **Compatibilité de l'API** : les vues gardent `classeId` (classe du catalogue) et `anneeId` à côté de `classeAnneeId`. Un créneau peut être envoyé avec `classeAnneeId`, ou avec `classeId` (et `anneeId` facultatif : l'année est déduite si une seule classe de l'année convient pour l'UE de l'ECUE). Une inscription accepte `classeAnneeId`, ou `classeId` + `anneeId`.
12. **Classe de l'année courante** : l'année « courante » est celle marquée `enCours`, à défaut celle dont les dates contiennent la date du jour.
13. **Libellé de classe unique** : unicité gardée sur `classes.nom` (index existant, insensible à la casse).
14. **Migration irréversible** : `down()` refuse de s'exécuter ; le retour arrière passe par la sauvegarde.
