# Cahier des charges - Plateforme CIRAS / eduKa

## Sommaire

---

## 1. Présentation du projet

### 1.1 Contexte
Dans un établissement d'enseignement supérieur, trois informations essentielles sont encore souvent tenues sur papier : **qui était présent à quel cours**, **ce qui a réellement été enseigné**, et **pourquoi un étudiant était absent**. Cette organisation pose des problèmes bien connus :

- l'appel prend du temps de cours et peut être faussé (un étudiant qui répond « présent » pour un camarade) ;
- les absences sont difficiles à prouver et les justificatifs se perdent ;
- les parents ne sont prévenus qu'avec retard, ou pas du tout ;
- la Direction ne découvre les retards de programme qu'en fin de semestre, quand il est trop tard pour agir ;
- les statistiques de présence demandent des recopies manuelles longues et peu fiables.

### 1.2 La solution
**CIRAS / eduKa** est une plateforme qui numérise ces trois suivis, de bout en bout :

1. **Le pointage** : l'enseignant affiche un QR code qui change toutes les 30 secondes ; chaque étudiant le scanne avec son smartphone. La présence est enregistrée automatiquement, après vérification de son identité de classe, de sa position sur le campus et de son téléphone.
2. **Les justificatifs** : l'étudiant dépose sa pièce justificative depuis son téléphone ; la Scolarité la valide ou la refuse ; tout est tracé.
3. **Le suivi pédagogique** : après chaque cours, le délégué de classe rédige une fiche de ce qui a été vu ; l'enseignant la signe à l'écran. L'avancement du programme est alors calculé automatiquement et les retards sont signalés à la Direction.

La plateforme se compose d'un **site web** (Direction, Scolarité, et consultation pour tous) et d'une **application mobile** (étudiants et enseignants).

### 1.3 Objectifs
| # | Objectif | Résultat attendu |
|---|---|---|
| O1 | Fiabiliser la présence | Un étudiant ne peut pointer que pour lui-même, dans sa classe, sur le campus, pendant le cours |
| O2 | Gagner du temps de cours | L'appel se fait en quelques secondes, sans papier ni recopie |
| O3 | Continuer à fonctionner sans internet | Le pointage reste possible en cas de coupure réseau |
| O4 | Dématérialiser les justificatifs | Plus de pièce perdue ; décision tracée et définitive |
| O5 | Prévenir les parents | Un SMS à la première absence du jour, puis un récapitulatif en fin de journée |
| O6 | Documenter chaque cours | Une fiche par séance, signée par l'enseignant, consultable par les étudiants |
| O7 | Piloter les programmes | Avancement de chaque matière et alerte automatique en cas de retard |
| O8 | Fournir des états fiables | Tableaux de bord et exports prêts à l'emploi, à tout moment |

### 1.4 Périmètre
**Inclus**
- Gestion des comptes (étudiants, enseignants, personnel) et sécurisation des accès.
- Organisation académique : années, semestres, départements, classes, salles, matières (UE) et programmes.
- Emploi du temps et génération automatique des séances ; gestion des annulations, reports, changements de salle et remplacements.
- Inscriptions des étudiants, avec import de la liste tenue par la secrétaire, et élection des délégués.
- Pointage par QR code (en ligne et hors ligne), saisie de secours, clôture automatique.
- Justificatifs d'absence et alertes aux parents par SMS.
- Fiches de cours, signature manuscrite, cahier de texte, avancement des programmes.
- Tableaux de bord, notifications et exports CSV.

**Non inclus**
- Le **retard d'un étudiant à un cours** : un étudiant est soit présent, soit absent.
- Les notes, évaluations et bulletins ; la gestion financière (frais de scolarité).
- Une messagerie interne.
- La relance automatique des enseignants en retard de programme : la plateforme le **signale**, la suite relève de la Direction.
- Une application mobile pour la Direction et la Scolarité (elles travaillent sur le site web).

---

## 2. Les utilisateurs

| Profil | Qui | Utilise | Ce qu'il y gagne |
|---|---|---|---|
| **Direction** | Direction de l'établissement | Site web | Maîtrise de l'organisation, vision en temps réel des présences et des programmes |
| **Scolarité** | Secrétariat, gestionnaires | Site web | Fin des dossiers papier, traitement rapide des justificatifs |
| **Enseignant** | Enseignants titulaires et remplaçants | Application mobile + site | Appel en quelques secondes, validation simple des fiches de cours |
| **Étudiant** | Tous les étudiants inscrits | Application mobile + site | Pointage rapide, justificatifs à distance, accès à son cahier de texte |
| **Délégué / sous-délégué** | Étudiants élus par classe | Application mobile + site | Rôle reconnu : rédaction des fiches de cours de sa classe |

Précisions :
- Le délégué n'a pas de compte à part : c'est un étudiant auquel la Scolarité confie un **mandat** pour une classe et une année.
- Un enseignant peut aussi se voir confier un rôle d'administration (Direction ou Scolarité) sur son propre compte.
- Chaque profil ne voit et ne peut faire que ce qui relève de son rôle ; toute tentative hors rôle est refusée par le système.

---

## 3. Vue d'ensemble du fonctionnement

### 3.1 Le déroulement d'une année
```
 1. MISE EN PLACE            2. PLANIFICATION              3. COURS APRÈS COURS               4. SUIVI
 Année, semestres,      →    Emploi du temps       →       Appel par QR code          →       Tableaux de bord
 classes, salles,            Publication = création        Clôture, absences                  Avancement des programmes
 matières, programmes,       automatique de toutes         Justificatifs                      Retards signalés
 comptes, inscriptions       les séances de l'année        Fiche de cours signée              Exports
```

### 3.2 Une séance de cours, étape par étape
1. L'enseignant **démarre** la séance (possible dès 30 minutes avant l'heure prévue) : un QR code s'affiche et se renouvelle toutes les 30 secondes.
2. Les étudiants **scannent** le QR avec l'application. Le système vérifie que le code est valide, que la séance est en cours, que l'étudiant est bien inscrit dans cette classe, qu'il est sur le campus, et que c'est bien son téléphone.
3. L'enseignant suit l'appel **en direct** (présents / manquants) et peut corriger à la main si besoin.
4. La séance est **clôturée** par l'enseignant, ou **automatiquement** à l'heure de fin prévue. Les étudiants qui n'ont pas pointé sont enregistrés **absents**, et leurs parents sont prévenus.
5. Le **délégué** rédige la fiche de cours (ce qui a été vu, chapitres du programme couverts, remarques).
6. L'**enseignant** relit et **signe** la fiche à l'écran, ou la **conteste** en précisant pourquoi. Une fois signée, elle apparaît dans le **cahier de texte** des étudiants et fait avancer le suivi du programme.

### 3.3 Une absence, étape par étape
1. L'étudiant constate son absence dans l'application et dépose un **justificatif** (PDF ou photo, 5 Mo maximum).
2. La Scolarité le consulte et le **valide ou le refuse**.
3. Si validé, l'absence devient « **absence justifiée** » et ne peut plus être modifiée. L'étudiant est informé de la décision.

---

## 4. Besoins fonctionnels détaillés

Chaque exigence porte un identifiant (**EF-xx**) qui servira de référence lors de la recette (section 10).

### 4.1 Comptes et accès

**Objectif** : permettre à chacun d'accéder uniquement à ce qui le concerne, en toute sécurité.

| Réf. | Exigence |
|---|---|
| EF-01 | Le personnel (Direction, Scolarité) et les enseignants se connectent avec un identifiant et un mot de passe. |
| EF-02 | La Direction crée les comptes enseignants. L'enseignant reçoit son identifiant et un **mot de passe provisoire par SMS** ; il doit le changer dès sa première connexion. Si le SMS ne peut pas être envoyé, le compte n'est pas créé. |
| EF-03 | Les comptes étudiants sont créés par la Scolarité lors de l'inscription. L'étudiant **active son compte lui-même** depuis son téléphone, en saisissant son matricule et en choisissant son mot de passe. |
| EF-04 | Le téléphone utilisé pour l'activation devient son **téléphone de pointage**. L'étudiant reçoit un SMS de confirmation (si son numéro est connu). |
| EF-05 | Si un tiers a activé un compte à la place de l'étudiant, la Scolarité peut **annuler l'activation** ; l'étudiant peut alors s'activer depuis son propre téléphone. |
| EF-06 | Un mot de passe contient au moins 8 caractères, dont une lettre et un chiffre. Il est stocké de façon irréversible. |
| EF-07 | Après plusieurs échecs de connexion, le compte est **temporairement verrouillé** avec un délai qui s'allonge (jusqu'à 5 minutes). |
| EF-08 | Un utilisateur qui a **oublié son mot de passe** reçoit un code à 6 chiffres par SMS (valable 10 minutes, 5 essais maximum). Le système ne révèle jamais si un compte existe. |
| EF-09 | Un utilisateur peut **changer son numéro de téléphone** : un code est envoyé au nouveau numéro, et l'ancien numéro est averti du changement. |
| EF-10 | Le changement de mot de passe ou la suspension d'un compte **déconnecte** immédiatement tous les appareils concernés. La session dure 7 jours au maximum. |
| EF-11 | La Scolarité peut **suspendre** puis **réactiver** un compte étudiant, et **réinitialiser son téléphone** associé (perte, remplacement). |
| EF-12 | Le personnel administratif se connecte uniquement depuis le site web, pas depuis l'application mobile. |

### 4.2 Dossiers étudiants et inscriptions

**Objectif** : tenir à jour la liste des étudiants, leur classe et leurs parents.

| Réf. | Exigence |
|---|---|
| EF-13 | La Scolarité inscrit un étudiant : identité, date de naissance, classe, téléphone (**facultatif**), parents. Un **matricule unique** de la forme `CIRAS-année-numéro` est attribué automatiquement. |
| EF-14 | Si un numéro est renseigné, le matricule est envoyé par SMS. Dans tous les cas, il reste affiché à l'écran pour être remis à l'étudiant. |
| EF-15 | Un parent déjà connu (même numéro) est **réutilisé** pour les frères et sœurs, jamais dupliqué. |
| EF-16 | Un numéro de téléphone ne peut être associé qu'à un seul compte. |
| EF-17 | L'inscription précise la classe et l'année, avec un statut : **actif**, **redoublant**, **transféré** ou **abandonné**. Seuls les statuts actif et redoublant donnent le droit de pointer et d'être compté dans l'appel. |
| EF-18 | **Import de la liste de la secrétaire** : la Scolarité charge un fichier CSV enregistré depuis Excel (jusqu'à 2 000 lignes). Le système propose d'abord un **aperçu** ligne par ligne (erreurs, avertissements), puis réalise l'import. Les lignes en erreur n'empêchent pas les autres ; relancer l'import ne crée jamais de doublon. |
| EF-19 | La Scolarité peut compléter le numéro d'un étudiant avant son activation, et ajouter des parents à un dossier. |
| EF-20 | La Scolarité consulte le **dossier d'assiduité** d'un étudiant : toutes ses présences et absences, et l'historique des SMS envoyés à ses parents. |
| EF-21 | La Scolarité enregistre l'**élection du délégué et du sous-délégué** de chaque classe pour l'année ; la plus récente fait foi. |

### 4.3 Organisation académique et emploi du temps

**Objectif** : décrire l'établissement et son programme, puis produire automatiquement toutes les séances.

| Réf. | Exigence |
|---|---|
| EF-22 | La Direction gère les **années académiques**, **semestres**, **départements**, **classes** (filière, niveau de L1 à D3), **salles** (capacité, bâtiment) et **matières (UE)** avec leur volume horaire et leur enseignant titulaire. |
| EF-23 | Chaque UE a un **programme** : chapitres et sous-chapitres ordonnés, avec leur objectif pédagogique. |
| EF-24 | Le programme est **figé** dès qu'un cours de l'UE a commencé : on ne peut plus ajouter, modifier, déplacer ni supprimer de chapitre, afin de ne pas fausser les indicateurs d'avancement. |
| EF-25 | Un élément encore utilisé (ex. une salle occupée par un créneau) ne peut pas être supprimé ; un message l'explique. |
| EF-26 | La Direction construit l'**emploi du temps** par créneaux hebdomadaires : matière, enseignant, classe, salle, jour et horaire. |
| EF-27 | Le système **refuse tout conflit** : un même enseignant, une même salle ou une même classe ne peuvent pas avoir deux créneaux qui se chevauchent le même jour. Deux cours qui se suivent sans chevauchement (10h-12h puis 12h-14h) sont acceptés. |
| EF-28 | Les créneaux restent des **brouillons** invisibles des étudiants et des enseignants, jusqu'à la **publication du semestre**. |
| EF-29 | La **publication** rend visibles tous les créneaux et **crée automatiquement toutes les séances datées** du semestre. Elle peut être relancée sans risque : elle ne recrée jamais une séance existante. |
| EF-30 | La Direction peut **annuler** une séance à venir. |
| EF-31 | La Direction peut **reporter** une séance à venir à une autre date (dans le futur, avant la fin du semestre). L'ancienne séance est conservée et marquée « reportée » ; la nouvelle y est reliée. |
| EF-32 | La Direction peut **changer la salle** d'une séance (refusé si la salle est occupée) et **désigner un enseignant remplaçant** parmi ceux qui sont disponibles à ce moment-là. Le remplaçant dispose alors des droits du titulaire sur cette séance. |
| EF-33 | La Direction consulte la **charge horaire** de chaque enseignant (heures publiées et provisoires, matières dont il est titulaire). |
| EF-34 | Chacun voit son emploi du temps : l'étudiant celui de sa classe, l'enseignant ses séances (titulaire ou remplaçant), la Direction et la Scolarité tout. |

### 4.4 Pointage des présences

**Objectif** : enregistrer la présence de façon rapide, fiable et difficile à frauder.

| Réf. | Exigence |
|---|---|
| EF-35 | L'enseignant (titulaire ou remplaçant) **démarre** sa séance, au plus tôt 30 minutes avant l'heure prévue, jusqu'à l'heure de fin. |
| EF-36 | Un **QR code** s'affiche et se renouvelle automatiquement **toutes les 30 secondes**. Une photo du QR devient donc inutilisable. |
| EF-37 | L'étudiant scanne le QR avec l'application. Le système contrôle, dans l'ordre : la validité du QR, la séance en cours, l'**inscription dans la classe**, la **présence sur le campus**, et le **téléphone** de l'étudiant. En cas de refus, un message explique pourquoi. |
| EF-38 | La **position** est vérifiée par rapport au périmètre du campus (centre et rayon paramétrables ; contrôle désactivable). Une marge liée à la précision du GPS est tolérée, mais plafonnée à 100 m pour empêcher la triche. |
| EF-39 | **Un étudiant, un téléphone** : le premier téléphone utilisé est associé au compte, et tout autre est refusé. Un même téléphone ne peut pas servir à deux étudiants. Le changement de téléphone passe par la Scolarité. Cette règle ne concerne pas les enseignants. |
| EF-40 | Un second scan sur une présence déjà enregistrée ne change rien. |
| EF-41 | **Fonctionnement sans réseau - enseignant** : une fois la séance démarrée, le QR continue de s'afficher même si la connexion est perdue. |
| EF-42 | **Fonctionnement sans réseau - étudiant** : le scan est conservé sur le téléphone (avec position et heure réelles) puis envoyé automatiquement au retour du réseau. Un scan fait à 9h05 reste valable même envoyé à 18h, et il est accepté même si la séance a été clôturée entre-temps. Chaque scan est contrôlé individuellement. |
| EF-43 | L'enseignant suit l'**appel en direct** : liste des inscrits avec leur statut. |
| EF-44 | **Saisie de secours** : l'enseignant peut marquer un étudiant présent ou absent à la main, pendant la séance et jusqu'à **24 heures après** sa clôture. Une mention « sans téléphone » peut être ajoutée. Une absence déjà **justifiée par la Scolarité** ne peut plus être modifiée. |
| EF-45 | À la **clôture**, tout étudiant inscrit n'ayant pas pointé est enregistré **absent**. |
| EF-46 | Si l'enseignant oublie de clôturer, le système **clôture automatiquement** à l'heure de fin prévue. L'enseignant est alors averti pour vérifier les absences. |
| EF-47 | Chaque présence conserve sa **traçabilité** : mode (automatique, manuel, différé), téléphone, position, heure du scan. |
| EF-48 | L'étudiant consulte l'historique de ses présences et absences. |

### 4.5 Justificatifs d'absence

| Réf. | Exigence |
|---|---|
| EF-49 | L'étudiant dépose un justificatif (PDF ou image JPEG, PNG, WebP, **5 Mo maximum**) avec un motif facultatif, uniquement sur **sa propre** absence non justifiée. |
| EF-50 | Le système vérifie le **contenu réel** du fichier, pas seulement son extension, et rejette les fichiers non conformes. |
| EF-51 | **Un seul justificatif par absence** : après dépôt, l'étudiant ne peut plus en déposer d'autre, même en cas de refus. |
| EF-52 | La Scolarité consulte la liste des justificatifs (en attente d'abord), ouvre la pièce, puis **valide ou refuse**. La décision est **définitive**. |
| EF-53 | Une validation transforme l'absence en **absence justifiée** ; un refus la laisse « absence ». |
| EF-54 | L'étudiant est informé de la décision dans l'application. |
| EF-55 | Seuls l'étudiant propriétaire et la Scolarité peuvent ouvrir un justificatif. |

### 4.6 Alertes aux parents (SMS)

| Réf. | Exigence |
|---|---|
| EF-56 | À la **première absence de la journée** d'un étudiant, ses parents reçoivent immédiatement un SMS. |
| EF-57 | Les absences suivantes du même jour ne déclenchent pas de nouveaux SMS : un **seul récapitulatif** est envoyé quand il ne reste plus de cours à venir ce jour-là pour la classe. |
| EF-58 | Les SMS sont envoyés via une file d'attente avec **nouvelles tentatives automatiques** (30 secondes, 2 minutes, 10 minutes) ; un échec d'envoi ne bloque jamais le pointage. |
| EF-59 | L'historique des SMS envoyés est consultable dans le dossier de l'étudiant. |

### 4.7 Fiches de cours et cahier de texte

| Réf. | Exigence |
|---|---|
| EF-60 | Le **délégué ou le sous-délégué** de la classe rédige la fiche d'une séance commencée ou terminée : contenu traité, **au moins un chapitre** du programme de la matière, remarques. |
| EF-61 | Un étudiant sans mandat ne peut pas rédiger de fiche. |
| EF-62 | L'enseignant concerné (le remplaçant s'il y en a un, sinon le titulaire) reçoit la fiche à **signer**. |
| EF-63 | La **signature** se fait en dessinant au doigt ou au stylet. Un tracé trop court ou trop petit est refusé. |
| EF-64 | La signature est **liée au contenu exact de la fiche** par une empreinte numérique : toute modification ultérieure serait détectable. Une référence lisible (ex. `3FA9-12C0-B7D4`) est affichée. |
| EF-65 | L'enseignant peut aussi **contester** la fiche en indiquant un motif. Le délégué en est averti, corrige et resoumet ; le cycle reprend. |
| EF-66 | Une fiche **signée** n'est plus modifiable. Seule une fiche signée compte comme « cours effectivement traité ». |
| EF-67 | Le **cahier de texte** de la classe présente, pour chaque cours terminé, ce qui a été vu. Seules les fiches **signées** y apparaissent. Il est filtrable par matière et par période. |

### 4.8 Suivi de l'avancement des programmes

| Réf. | Exigence |
|---|---|
| EF-68 | Pour chaque matière, un **taux d'avancement** est calculé automatiquement à partir des fiches signées : un chapitre terminé compte pour 1, un chapitre en cours pour ½. |
| EF-69 | Un chapitre est considéré **terminé** dès qu'un chapitre plus avancé du programme a été traité, ou lorsqu'il ne reste plus de cours à venir pour la matière. |
| EF-70 | L'enseignant suit la **progression de ses matières**, chapitre par chapitre (non commencé / en cours / terminé), avec le nombre de fiches signées, en attente et contestées. |
| EF-71 | La Direction consulte l'**avancement de toutes les matières**, par classe, avec : enseignant, taux, heures effectuées sur le volume prévu, chapitres non traités, séances sans fiche, fiches en attente ou contestées. Elle peut descendre au **détail séance par séance**. |
| EF-72 | Un **retard de programme** est signalé lorsque la part d'heures déjà consommées dépasse l'avancement réel de **15 points ou plus** (exemple : 70 % des heures écoulées pour 45 % du programme traité = retard de 25 points). Une matière sans cours encore donné n'est jamais en retard. |
| EF-73 | Le retard est un **signal d'aide à la décision** : aucune alerte ni sanction automatique n'en découle. |

### 4.9 Tableaux de bord, notifications et exports

| Réf. | Exigence |
|---|---|
| EF-74 | La Direction et la Scolarité disposent d'un **tableau de bord des présences**, filtrable par période, classe et matière : taux de présence global, évolution par semaine, répartition par classe et par matière, justificatifs en attente, et les 8 étudiants cumulant le plus d'absences non justifiées. |
| EF-75 | L'enseignant consulte l'**assiduité de ses cours** : grille étudiants × séances, avec statut, mode de pointage et taux par étudiant. |
| EF-76 | Chaque profil reçoit des **notifications** adaptées (voir tableau ci-dessous). |
| EF-77 | Les états peuvent être **exportés en CSV** (lisible dans Excel) : tableau de bord (Direction, Scolarité), assiduité des cours (enseignant), progression (enseignant, Direction), avancement (Direction). Chaque export respecte les droits du profil. |

| Profil | Notifications |
|---|---|
| Scolarité | Nombre de justificatifs en attente |
| Direction | Créneaux restés en brouillon ; matières sans enseignant titulaire |
| Enseignant | Séance en cours ; fiches à signer ; séance clôturée automatiquement à vérifier |
| Étudiant | Décision sur un justificatif ; pour un délégué : fiches contestées à corriger |

---

## 5. Droits et responsabilités par profil

| Action | Direction | Scolarité | Enseignant | Étudiant | Délégué |
|---|:-:|:-:|:-:|:-:|:-:|
| Organisation académique (classes, matières, salles, programmes) | ● | | | | |
| Créer les comptes enseignants | ● | | | | |
| Emploi du temps, publication | ● | | | | |
| Annuler, reporter, remplacer, changer de salle | ● | | | | |
| Comptes et dossiers étudiants, inscriptions, import | | ● | | | |
| Élire les délégués | | ● | | | |
| Valider ou refuser un justificatif | | ● | | | |
| Réinitialiser le téléphone d'un étudiant | | ● | | | |
| Démarrer et clôturer une séance, faire l'appel | | | ● | | |
| Corriger l'appel à la main | | | ● | | |
| Signer ou contester une fiche de cours | | | ● | | |
| Scanner le QR code | | | | ● | ● |
| Déposer un justificatif | | | | ● | ● |
| Rédiger une fiche de cours | | | | | ● |
| Tableau de bord des présences | ● | ● | | | |
| Avancement de toutes les matières | ● | | | | |
| Progression de ses propres matières | ● | | ● | | |
| Assiduité de ses cours | | | ● | | |
| Emploi du temps, notifications, exports adaptés à son rôle | ● | ● | ● | ● | ● |

---

## 6. Parcours détaillé de chaque profil

### 6.1 Direction
**Avant le semestre** : crée l'année, les semestres, les départements, les classes, les salles ; crée les enseignants ; crée les matières avec leur volume horaire, leur titulaire et leur programme ; construit l'emploi du temps en brouillon, corrige les conflits signalés, puis **publie**.

**Pendant le semestre** : traite les imprévus (annulation, report, salle, remplaçant) ; consulte le tableau de bord ; suit l'avancement de chaque matière et repère les retards ; exporte les états.

**Ses points d'attention** : créneaux restés en brouillon, matières sans titulaire, programmes en retard.

### 6.2 Scolarité
**Avant le semestre** : importe la liste des inscriptions (ou saisit les étudiants un à un), remet les matricules, enregistre les parents, élit les délégués.

**Pendant le semestre** : traite chaque jour les justificatifs en attente ; suspend un compte ou réinitialise un téléphone sur demande ; annule une activation frauduleuse ; consulte le dossier d'assiduité d'un étudiant ; suit le tableau de bord.

### 6.3 Enseignant
**Avant le cours** : consulte son emploi du temps ; au plus tôt 30 minutes avant, démarre la séance.

**Pendant le cours** : affiche le QR ; suit l'appel en direct ; corrige à la main si un étudiant n'a pas de téléphone.

**Après le cours** : clôture (ou laisse le système le faire) ; vérifie les absences ; signe ou conteste la fiche de cours rédigée par le délégué.

**En continu** : suit la progression de ses matières et l'assiduité de ses étudiants ; exporte ses états.

### 6.4 Étudiant
**Au départ** : reçoit son matricule, installe l'application, active son compte et choisit son mot de passe.

**Au quotidien** : consulte son emploi du temps ; scanne le QR en cours (en ligne ou hors ligne) ; consulte ses présences ; dépose un justificatif en cas d'absence ; lit son cahier de texte.

### 6.5 Délégué et sous-délégué
Tout ce que fait un étudiant, et en plus : voit la liste des cours commencés ou terminés de sa classe, **rédige la fiche de cours** (contenu, chapitres, remarques), la corrige si elle est contestée. Il est averti lorsqu'une de ses fiches est contestée.

### 6.6 Le système (actions automatiques)
- Clôture des séances à leur heure de fin prévue.
- Envoi des SMS en attente et nouvelles tentatives en cas d'échec.
- Calcul de tous les indicateurs à chaque consultation (rien n'est saisi à la main).

---

## 7. Données gérées

Description en termes métier. Le détail technique figure en **annexe A**.

| Ensemble | Contenu | Remarques |
|---|---|---|
| **Utilisateurs** | Étudiants, enseignants, personnel : identité, identifiant, statut du compte, téléphone | Identité chiffrée |
| **Parents** | Nom, prénom, téléphone, lien de filiation, liés à un ou plusieurs étudiants | |
| **Organisation académique** | Années, semestres, départements, classes, salles | |
| **Matières et programmes** | UE (code, volume horaire, titulaire), chapitres et sous-chapitres | Programme figé une fois les cours commencés |
| **Inscriptions** | Étudiant × classe × année, avec statut | Détermine ce que chacun voit et peut faire |
| **Délégués** | Élections par classe et par année | La plus récente fait foi |
| **Emploi du temps** | Créneaux hebdomadaires (brouillon ou publié) | |
| **Séances** | Chaque cours daté, avec statut, heures de démarrage et de clôture, salle et remplaçant éventuels | |
| **Présences** | Une ligne par étudiant et par séance : statut, mode de pointage, position, téléphone, heure | Traçabilité complète |
| **Justificatifs** | Motif, fichier, statut (en attente, validé, refusé), date de décision | Fichier chiffré |
| **Fiches de cours** | Contenu, chapitres, remarques, statut, signature manuscrite et empreinte | |
| **SMS** | Destinataire, message, motif, statut, tentatives | Contenu chiffré |
| **Accès** | Sessions de connexion, codes de vérification | Jamais stockés en clair |

**Ce que la plateforme ne stocke pas** : les notifications, les taux d'avancement, les retards et les tableaux de bord sont recalculés à chaque consultation, ils sont donc toujours à jour.

---

## 8. Exigences non fonctionnelles

### 8.1 Sécurité et confidentialité
| Réf. | Exigence |
|---|---|
| EN-01 | Les **noms, prénoms, numéros de téléphone, dates de naissance**, les **motifs** et les **justificatifs** sont **chiffrés** dans la base de données et sur le stockage de fichiers. |
| EN-02 | Les mots de passe ne sont jamais conservés en clair ; les connexions sont tracées par des jetons de session protégés. |
| EN-03 | Le système limite le nombre de tentatives de connexion et verrouille temporairement les comptes ciblés. |
| EN-04 | Les droits sont **contrôlés par le serveur** à chaque action, indépendamment de ce qu'affiche l'écran. |
| EN-05 | Les justificatifs ne sont lisibles que par leur propriétaire et la Scolarité. |
| EN-06 | La clé de chiffrement est un **secret de premier ordre** : elle doit être sauvegardée en lieu sûr ; sa perte rendrait les données chiffrées irrécupérables. |
| EN-07 | Les échanges avec la plateforme sont protégés, et seuls les sites autorisés peuvent l'interroger. |
| EN-08 | Les SMS ne sont envoyés qu'aux numéros d'une liste autorisée tant que la plateforme est en phase de test, pour ne jamais notifier de vraies personnes par erreur. |

### 8.2 Fiabilité et disponibilité
| Réf. | Exigence |
|---|---|
| EN-09 | Le pointage continue de fonctionner **sans réseau** (EF-41, EF-42). |
| EN-10 | Les opérations sensibles (publication du semestre, report d'une séance, import, création de créneau) sont **atomiques** : elles réussissent entièrement ou pas du tout. |
| EN-11 | Un contrôle de santé du service vérifie en permanence que la base de données répond. |
| EN-12 | L'envoi des SMS est mis en file et retenté en cas d'échec ; une panne du prestataire n'interrompt jamais l'activité. |

### 8.3 Performance et utilisabilité
| Réf. | Exigence |
|---|---|
| EN-13 | Objectif : l'appel d'une classe se fait en quelques secondes et les écrans courants s'affichent sans attente notable. |
| EN-14 | L'interface est entièrement **en français**. |
| EN-15 | L'application mobile est destinée aux étudiants et aux enseignants ; le site web aux postes de travail de la Direction et de la Scolarité. |
| EN-16 | Les messages d'erreur sont clairs et indiquent à l'utilisateur ce qu'il peut faire (ex. « Cet appareil n'est pas celui associé à votre compte. Contactez la scolarité. »). |

### 8.4 Qualité
| Réf. | Exigence |
|---|---|
| EN-17 | La solution est couverte par des **tests automatiques** (unitaires, d'intégration et de bout en bout) et par une collection de 75 requêtes de test de l'API, exécutées à chaque modification. |
| EN-18 | Les évolutions de la base de données sont **versionnées** et rejouables. |

---

## 9. Prérequis et contraintes côté établissement

Pour une mise en service réussie, l'établissement doit fournir ou garantir :

| Domaine | À fournir / garantir |
|---|---|
| **Données de base** | Liste des départements, classes, salles, matières (UE) avec volumes horaires et titulaires ; programmes détaillés (chapitres) de chaque matière ; calendrier de l'année et des semestres |
| **Emploi du temps** | Créneaux hebdomadaires validés par la Direction |
| **Étudiants** | Liste d'inscription (nom, prénom, date de naissance, classe ; téléphone et parents si disponibles) au format Excel/CSV |
| **Délégués** | Résultat des élections par classe |
| **Campus** | Coordonnées GPS du centre du campus et rayon de tolérance (les valeurs actuelles sont fictives, à remplacer) |
| **SMS** | Un compte chez un prestataire d'envoi de SMS pour la production (la configuration actuelle est un bac à sable de test) et un budget d'envoi |
| **Équipements** | Un smartphone par étudiant et par enseignant ; une connexion internet sur le site web pour la Direction et la Scolarité |
| **Réseau** | Idéalement une couverture mobile sur le campus ; le mode hors ligne couvre les coupures, pas l'absence totale de réseau prolongée pour la première activation |
| **Organisation** | Un référent par service (Direction, Scolarité) ; une personne responsable de la sauvegarde de la clé de chiffrement |
| **Cadre réglementaire** | Information des étudiants, enseignants et parents sur la collecte de données (identité, position au moment du pointage, téléphone) |

---

## 10. Mise en œuvre et recette

### 10.1 Démarche recommandée
| Phase | Contenu |
|---|---|
| **1. Cadrage** | Validation du présent cahier des charges ; recueil des données de base ; choix du prestataire SMS |
| **2. Paramétrage** | Création de l'organisation académique, des matières, des programmes et de l'emploi du temps ; réglage du périmètre du campus |
| **3. Reprise des étudiants** | Import de la liste d'inscription ; remise des matricules ; élection des délégués |
| **4. Formation** | Direction, Scolarité, enseignants, délégués puis étudiants (prise en main de l'application) |
| **5. Pilote** | Mise en service sur une ou deux classes pendant quelques semaines ; ajustements |
| **6. Généralisation** | Ouverture à tout l'établissement ; suivi des premiers mois |

Le calendrier et les conditions financières sont à convenir entre les parties.

### 10.2 Critères de recette
La solution est acceptée lorsque les scénarios suivants sont réussis devant l'établissement :

| # | Scénario | Résultat attendu |
|---|---|---|
| R1 | Créer un enseignant | Il reçoit son SMS, se connecte et doit changer son mot de passe |
| R2 | Importer une liste d'étudiants (avec erreurs volontaires) | Aperçu correct, lignes valides importées, lignes en erreur listées, réimport sans doublon |
| R3 | Activer un compte étudiant | Activation par matricule, téléphone associé, SMS de confirmation |
| R4 | Saisir deux créneaux en conflit (même salle, même enseignant, même classe) | Les trois conflits sont refusés avec un message explicite |
| R5 | Publier le semestre | Toutes les séances sont créées ; une seconde publication n'en crée pas de nouvelles |
| R6 | Reporter une séance, changer sa salle, désigner un remplaçant | Les séances concernées sont mises à jour pour tous |
| R7 | Faire un pointage complet avec plusieurs étudiants | Présences enregistrées ; le QR change toutes les 30 secondes ; une photo du QR ne fonctionne plus |
| R8 | Scanner depuis un autre téléphone, un autre étudiant, hors du campus | Chaque cas est refusé avec le bon message |
| R9 | Couper le réseau pendant une séance | Le QR de l'enseignant continue ; un scan hors ligne est accepté au retour du réseau |
| R10 | Clôturer une séance | Les non-pointés deviennent absents ; les parents reçoivent un SMS |
| R11 | Absences multiples le même jour | Un SMS à la première absence, un récapitulatif en fin de journée |
| R12 | Déposer et valider un justificatif ; tenter d'en redéposer un | Absence justifiée et non modifiable ; second dépôt refusé |
| R13 | Déposer un fichier non conforme (mauvais type, trop volumineux) | Refus avec message |
| R14 | Rédiger une fiche, la contester, la corriger, la signer | Statuts successifs corrects ; signature visible ; fiche dans le cahier de texte |
| R15 | Vérifier l'avancement et un retard de programme | Taux cohérents ; retard signalé à partir de 15 points |
| R16 | Exporter chaque état en CSV avec chaque profil | Chaque profil n'obtient que ses états |
| R17 | Tenter une action hors rôle | Refus systématique |
| R18 | Verrouillage de compte après erreurs répétées | Le compte se verrouille puis se rouvre après le délai |

---

## 11. Limites et évolutions possibles

### 11.1 Limites actuelles
1. Le **retard d'un étudiant** à une séance n'est pas géré : présent ou absent uniquement.
2. Le **refus d'un justificatif est définitif** : aucune seconde chance n'est prévue (à confirmer avec l'établissement).
3. Les comptes **Direction et Scolarité** ne se créent pas depuis l'interface : ils sont préparés à la mise en place, ou obtenus en attribuant un rôle d'administration à un enseignant.
4. Le motif d'un **report** de séance n'est pas conservé.
5. En cas de forte dérive de l'horloge d'un téléphone (plus de 5 minutes), un scan légitime peut être refusé.
6. Un test en conditions réelles du mode hors ligne sur téléphone (mode avion) reste à réaliser pendant la recette.

### 11.2 Évolutions envisageables
- Gestion du **retard** des étudiants.
- Relances automatiques des retards de programme.
- Module de notes et d'évaluations.
- Application mobile pour la Direction et la Scolarité.
- Tableaux de bord complémentaires et exports vers d'autres formats.

---

## 12. Glossaire

| Terme | Définition |
|---|---|
| **UE** | Unité d'enseignement : une matière, avec son code, son volume horaire et son titulaire |
| **Chapitre** | Partie du programme d'une UE ; peut contenir des sous-chapitres |
| **Créneau** | Case hebdomadaire de l'emploi du temps (ex. mardi 8h-10h, salle B2) |
| **Séance** | Un cours réel, à une date précise, issu d'un créneau |
| **Appel** | Liste des étudiants inscrits d'une séance avec leur statut de présence |
| **QR code dynamique** | Code affiché par l'enseignant, renouvelé toutes les 30 secondes |
| **Fiche de cours** | Compte rendu d'une séance, rédigé par le délégué et signé par l'enseignant |
| **Cahier de texte** | Journal des cours effectués, visible des étudiants (fiches signées uniquement) |
| **Délégué / sous-délégué** | Étudiant élu, chargé de rédiger les fiches de cours de sa classe |
| **Justificatif** | Pièce déposée par l'étudiant pour justifier une absence |
| **Géofencing** | Contrôle de la position de l'étudiant par rapport au campus |
| **Mode hors ligne** | Fonctionnement du pointage sans connexion internet |
| **Matricule** | Identifiant unique : étudiant `CIRAS-année-numéro`, enseignant `ENS-numéro` |
| **Retard de programme** | Écart de 15 points ou plus entre les heures consommées et l'avancement réel d'une matière |

---

## Annexe A - Structure de la base de données

Les 21 ensembles d'informations conservés par la plateforme. Les champs marqués † sont chiffrés.

| Table | Contenu principal | Liens |
|---|---|---|
| `utilisateurs` | Identifiant, nom †, prénom †, téléphone †, statut du compte, mot de passe (haché), téléphone de pointage, compteurs de sécurité. Étudiant : matricule, date de naissance †. Enseignant : matricule, spécialité, rôle d'administration. Personnel : fonction | Étudiants, enseignants et personnel dans une même table |
| `parents` | Nom †, prénom †, téléphone †, lien de filiation | |
| `parents_etudiants` | Liaison parent ↔ étudiant | Un parent peut avoir plusieurs enfants |
| `sessions` | Jeton de connexion (haché), appareil (web / mobile), expiration | → utilisateur |
| `codes_verification` | Code (haché), objet (mot de passe / téléphone), expiration, tentatives, nouveau numéro † | → utilisateur |
| `envois_sms` | Date, destinataire †, message †, motif, statut, tentatives, prochaine tentative | |
| `sequences` | Compteurs pour les matricules | |
| `annees_academiques` | Libellé, dates de début et de fin | |
| `semestres` | Libellé, dates | → année |
| `departements` | Nom, code unique | |
| `classes` | Nom, filière, niveau (L1 à D3) | → département |
| `salles` | Nom, capacité, bâtiment | |
| `ues` | Nom, code unique, volume horaire | → département, enseignant titulaire |
| `chapitres` | Titre, objectif pédagogique, ordre | → UE, chapitre parent |
| `inscriptions` | Date, statut (actif, redoublant, transféré, abandonné) | → étudiant, classe, année |
| `bureaux_de_classe` | Rôle (délégué / sous-délégué), date d'élection | → classe, année, étudiant |
| `emplois_du_temps` | Jour, heure de début et de fin, statut (brouillon / publié) | → UE, enseignant, classe, salle, semestre |
| `seances` | Date, heures, statut (prévue, en cours, effectuée, annulée, reportée), heures de démarrage et de clôture, secret du QR, remplaçant, salle spécifique, séance d'origine en cas de report | → créneau |
| `presences` | Statut (présent, absent, absent justifié), mode (automatique, manuel, différé), « sans téléphone », parent notifié, motif †, fichier, statut et date du justificatif, téléphone, position, précision, heure du scan | → séance, étudiant. Une seule ligne par étudiant et par séance |
| `fiches_de_cours` | Contenu, remarques, dates de saisie et de signature, statut (en attente, signée, contestée), motif de contestation †, signature manuscrite, empreinte | → séance, rédacteur (étudiant), signataire (enseignant) |
| `fiches_chapitres` | Liaison fiche ↔ chapitres traités | |

## Annexe B - Garanties d'intégrité

- Une séance est unique pour un créneau et une date.
- Une présence est unique pour un étudiant et une séance.
- Un téléphone ne peut être associé qu'à un seul compte étudiant.
- Les codes de matières et de départements sont uniques.
- Un élément référencé ailleurs ne peut pas être supprimé (salle utilisée, classe inscrite, chapitre cité par une fiche…).
