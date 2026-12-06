# CIRAS / eduKa - Les rôles et le scénario de l'application

Ce document décrit **qui fait quoi** dans l'application et comment une année se déroule, de la mise en place
de l'établissement jusqu'au suivi des présences et des programmes. Il reflète le comportement réel de l'API
(`backend/`), dont `web/` et `mobile/` ne sont que des clients.

## Vue d'ensemble

L'application sert à **suivre la présence des étudiants et l'avancement des programmes** d'un établissement.
Quatre acteurs interviennent, chacun avec ses propres écrans et droits :

| Acteur | Rôle en une phrase | Où il travaille |
|---|---|---|
| **Direction** | Organise l'enseignement : programmes, planning, séances, et suit l'avancement. | Web |
| **Scolarité** | Gère les personnes : étudiants, inscriptions, bureaux de classe, justificatifs. | Web |
| **Enseignant** | Fait l'appel, signe les fiches de cours, suit l'assiduité de ses cours. | Mobile + web |
| **Étudiant** | Pointe sa présence, justifie ses absences, consulte son emploi du temps. | Mobile + web |

Le **délégué de classe** (et son sous-délégué) n'est pas un compte à part : c'est un étudiant auquel la
Scolarité a attribué un mandat. Ce mandat lui donne un droit supplémentaire : rédiger les fiches de cours de
sa classe.

Un compte ne fait que ce que son rôle autorise : toute action hors rôle est refusée par le serveur (403),
même si l'écran la proposait.

---

## Direction - organiser et piloter l'enseignement

**Construit la structure académique** (CU10)
- Crée les départements, les classes (nom, filière, niveau), les salles, les années académiques et les semestres.
- Crée les UE (unités d'enseignement) avec leur volume horaire, et désigne l'**enseignant titulaire** de chacune.
- Découpe chaque UE en **chapitres et sous-chapitres** : c'est le programme prévu. Il doit être défini avant
  le début du semestre : dès qu'une séance de l'UE est en cours ou effectuée, le programme est **figé** (création,
  modification, déplacement et suppression de chapitres sont refusés), pour ne pas fausser les indicateurs d'avancement.
- Crée les comptes des enseignants.

**Planifie** (CU11)
- Crée l'emploi du temps sous forme de créneaux : une UE, un enseignant, une classe, une salle, un jour et un horaire.
- **Publie** le semestre : la publication génère toutes les séances datées à partir des créneaux.
- Consulte la charge horaire des enseignants.

**Gère les imprévus sur les séances** (CU12, CU13)
- **Annule** une séance, la **reporte** à une autre date (la séance d'origine est conservée, marquée « reportée »).
- Change la **salle** d'une séance, désigne un **enseignant remplaçant**.

**Contrôle** (CU33)
- Consulte le **tableau de bord des présences** (partagé avec la Scolarité).
- Suit l'**avancement des programmes**, UE par classe, avec le détail séance par séance et la fiche associée.
- Voit les **retards de programme** (voir « Comment le retard est détecté » plus bas). Le système se contente de
  les signaler : la relance des enseignants se fait en dehors de l'application.
- Exporte ces états en CSV.

Elle ne fait ni pointage, ni fiche de cours, ni signature.

---

## Scolarité - gérer les personnes et leurs dossiers

**Comptes et dossiers étudiants**
- Crée les étudiants (identité, contact, date de naissance) et peut y rattacher des parents.
- Suspend ou réactive un compte.
- **Réinitialise l'appareil** d'un étudiant (voir « Un étudiant, un téléphone » plus bas), par exemple après la
  perte ou le remplacement de son téléphone.
- Consulte l'assiduité d'un étudiant.

**Inscriptions**
- Inscrit chaque étudiant dans une **classe** pour une **année académique**. Ce rattachement détermine l'emploi
  du temps et les séances de l'étudiant, et ce qu'il a le droit de pointer.

**Bureaux de classe**
- Enregistre l'élection du **délégué** et du **sous-délégué** de chaque classe pour l'année.

**Justificatifs d'absence** (CU4)
- Reçoit les justificatifs déposés par les étudiants, les consulte, puis les **valide ou les refuse**.
  Une validation transforme l'absence en « absence justifiée ».
- Ces décisions sont **définitives** : une absence régularisée par la Scolarité ne peut plus être modifiée
  par un enseignant.

**Suivi**
- Consulte le tableau de bord des présences et exporte les états en CSV.
- Voit dans ses notifications le nombre de justificatifs en attente.

Elle ne planifie rien et ne suit pas l'avancement des programmes.

---

## Enseignant - faire l'appel et valider le cours

**Consulte** son emploi du temps et ses séances (en tant que titulaire ou remplaçant).

**Fait l'appel d'une séance** (CU18)
1. Il **démarre** la séance depuis 30 minutes avant l'heure prévue.
2. L'application affiche un **QR code qui change toutes les 30 secondes**.
3. Les étudiants le scannent avec leur téléphone (voir le rôle Étudiant).
4. Il suit l'appel en direct : qui est présent, qui manque.
5. Il **clôture** la séance. Si l'enseignant oublie, le serveur la **clôture automatiquement** à l'heure de fin
   prévue. À la clôture, chaque étudiant inscrit qui n'a pas pointé est enregistré **absent**.

**Corrige l'appel à la main** (saisie de secours)
- Pendant la séance et jusqu'à **24 heures après sa clôture**, il peut marquer un étudiant présent ou absent
  (par exemple étudiant sans téléphone, marqué « sans téléphone »).

**Fonctionne sans réseau**
- Une fois la séance démarrée en ligne, le QR continue de s'afficher **hors ligne** : il est calculé localement
  à partir d'un secret propre à la séance, et le serveur sait le valider ensuite. Plusieurs enseignants peuvent
  perdre et retrouver le réseau indépendamment.

**Signe les fiches de cours** (CU7)
- Le délégué rédige la fiche d'une séance (contenu traité, chapitres couverts, remarques). L'enseignant la relit :
  - il la **signe** en dessinant sa signature au doigt ou au stylet (tracé vectoriel, lié au contenu exact de la
    fiche par une empreinte : toute modification ultérieure serait détectable) ;
  - ou il la **conteste** avec un motif. Le délégué doit alors la corriger et la soumettre de nouveau.
- Seule une fiche **signée** compte comme « cours effectivement traité ».

**Suit** (CU8, CU29)
- La **progression** de ses UE : chapitres non commencés, en cours, terminés, taux d'avancement.
- L'**assiduité de ses cours** : taux de présence par classe et par UE.
- Exporte ces états en CSV.

---

## Étudiant - pointer, justifier, consulter

**Active son compte et se connecte**
- La Scolarité crée le compte, l'étudiant l'active avec un **code reçu par SMS**, puis choisit son mot de passe.
- Il peut changer de mot de passe, ou le réinitialiser par SMS s'il l'a oublié.

**Pointe sa présence** (CU18, CU17)
1. Pendant la séance, il ouvre le scanner de l'application mobile et **scanne le QR** de l'enseignant.
2. Le serveur vérifie, dans l'ordre : le QR est valide, la séance est en cours, l'étudiant est inscrit dans la
   classe, il se trouve **dans le périmètre du campus** (si la géolocalisation est activée), et son téléphone est
   bien le sien.
3. Si tout est bon, il est marqué **présent**.

**Sans réseau**
- Si le réseau manque, le scan est **gardé sur le téléphone** avec sa position GPS et son heure réelle, puis
  **envoyé automatiquement** dès le retour de la connexion. Le serveur rejoue les scans dans l'ordre chronologique
  et applique les mêmes règles qu'en ligne : un scan fait à 9 h 05 reste valable même envoyé à 18 h.

**Un étudiant, un téléphone**
- Le premier scan associe le téléphone à l'étudiant. Ensuite, un autre téléphone est refusé, et un même téléphone
  ne peut pas servir à deux étudiants. Pour changer d'appareil, l'étudiant passe par la Scolarité. Cette règle
  ne s'applique jamais aux enseignants.

**Justifie ses absences** (CU4)
- Sur une absence non justifiée, il dépose un justificatif (PDF ou image, 5 Mo maximum, type vérifié sur le
  contenu réel du fichier). Un seul justificatif par absence. La Scolarité le valide ou le refuse, et
  l'étudiant est notifié de la décision.

**Consulte**
- Son emploi du temps, ses présences et absences, son **cahier de texte** (contenu de chaque cours, uniquement
  une fois la fiche signée par l'enseignant), et ses notifications.

### Le délégué (et le sous-délégué)

Un étudiant qui détient un mandat pour sa classe peut, en plus :
- voir les séances de sa classe déjà commencées ou effectuées ;
- **rédiger la fiche de cours** d'une séance : contenu traité, chapitres du programme couverts, remarques ;
- corriger et soumettre de nouveau une fiche **contestée** par l'enseignant (jamais une fiche déjà signée).

Il est notifié quand une fiche est contestée.

---

## Le scénario de l'application, de bout en bout

### 1. Avant le semestre : la mise en place
1. La **Direction** crée l'année académique, le semestre, les départements, les classes et les salles.
2. Elle crée les UE, leur programme (chapitres et sous-chapitres) et désigne les enseignants titulaires.
   Elle crée les comptes enseignants.
3. Elle construit l'**emploi du temps** (créneaux) puis **publie** le semestre : les séances de chaque semaine
   sont générées.
4. La **Scolarité** crée les comptes étudiants, les **inscrit** dans leur classe et enregistre l'élection des
   délégués. Chaque étudiant active son compte par SMS.

### 2. Pendant le semestre : chaque séance
1. L'**enseignant** démarre la séance et affiche le QR code.
2. Les **étudiants** scannent : présents en quelques secondes, vérifiés (QR, inscription, campus, téléphone).
3. L'enseignant clôture (ou le serveur le fait automatiquement) : les non-pointés deviennent **absents**. Il peut
   corriger à la main pendant 24 heures.
4. Le **délégué** rédige la **fiche de cours** : ce qui a été vu, quels chapitres.
5. L'**enseignant** la **signe** (ou la conteste, et le cycle reprend).
6. La fiche signée alimente le **cahier de texte** de la classe et l'**avancement du programme**.

### 3. Quand une absence est justifiée
1. L'**étudiant** voit son absence et dépose un justificatif.
2. La **Scolarité** le valide ou le refuse.
3. Validé : l'absence devient « absence justifiée » et n'est plus modifiable. L'étudiant est notifié.

### 4. Quand le planning bouge
La **Direction** annule, reporte une séance, change sa salle ou désigne un remplaçant. Les séances concernées
se mettent à jour pour tous.

### 5. Le suivi en continu
- La **Direction** et la **Scolarité** suivent les présences (tableau de bord, exports CSV).
- La **Direction** suit l'avancement des programmes et repère les retards.
- L'**enseignant** suit la progression de ses UE et l'assiduité de ses cours.

---

## Comment le retard de programme est détecté

C'est un calcul, jamais une saisie : rien n'est stocké, tout est recalculé à chaque consultation.

- **Programme prévu** : les chapitres de l'UE, saisis par la Direction avant le semestre.
- **Programme réalisé** : les chapitres cochés dans les fiches de cours **signées**. Une fiche en attente ou
  contestée ne compte pas.
- **Taux d'avancement** : parmi les chapitres terminaux du programme, chaque chapitre terminé compte pour 1 et
  chaque chapitre en cours pour 0,5. Un chapitre est « terminé » dès qu'un chapitre plus avancé du programme a
  déjà été traité (un cours avance dans l'ordre), ou quand il ne reste plus aucune séance à venir pour l'UE.
- **Retard** : on compare la part des **heures déjà effectuées** (par rapport au volume horaire de l'UE) au taux
  d'avancement. Si les heures consommées dépassent l'avancement de **15 points ou plus**, la Direction voit le
  programme signalé « en retard de X points ». Une UE qui n'a pas encore eu d'heure de cours n'est jamais en retard.

Le retard est un **signal**, pas un déclencheur : aucune alerte ni sanction automatique n'en découle.

À ne pas confondre : le **retard d'un étudiant à une séance** n'est pas géré. Le pointage est binaire
(présent ou absent).

---

## Récapitulatif des droits

| Action | Direction | Scolarité | Enseignant | Étudiant | Délégué |
|---|:-:|:-:|:-:|:-:|:-:|
| Structure académique, UE, chapitres, salles | ✔ | | | | |
| Comptes enseignants | ✔ | | | | |
| Emploi du temps, publication | ✔ | | | | |
| Annuler / reporter / remplacer / changer de salle | ✔ | | | | |
| Comptes et dossiers étudiants, inscriptions | | ✔ | | | |
| Bureaux de classe (délégués) | | ✔ | | | |
| Valider / refuser un justificatif | | ✔ | | | |
| Réinitialiser l'appareil d'un étudiant | | ✔ | | | |
| Démarrer, faire l'appel, clôturer une séance | | | ✔ | | |
| Corriger un appel à la main | | | ✔ | | |
| Signer / contester une fiche de cours | | | ✔ | | |
| Scanner le QR, pointer | | | | ✔ | ✔ |
| Déposer un justificatif | | | | ✔ | ✔ |
| Rédiger une fiche de cours | | | | | ✔ |
| Tableau de bord des présences | ✔ | ✔ | | | |
| Avancement des programmes (toutes UE) | ✔ | | | | |
| Progression de ses propres UE | ✔ | | ✔ | | |
| Assiduité de ses cours | | | ✔ | | |
| Emploi du temps, notifications | ✔ | ✔ | ✔ | ✔ | ✔ |

## Données sensibles

Les noms, prénoms, contacts et dates de naissance sont **chiffrés en base** (AES-256-GCM), de même que les
justificatifs déposés. Voir `backend/README.md` pour le détail de la sécurité.
