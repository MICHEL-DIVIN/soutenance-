# eduKa - Plateforme de gestion de la vie académique

eduKa numérise les trois suivis qu'un établissement d'enseignement supérieur tient encore souvent sur papier : **qui était présent à quel cours**, **ce qui a réellement été enseigné**, et **pourquoi un étudiant était absent**.

Elle se compose d'un **site web** (Direction, Scolarité) et d'une **application mobile** (étudiants, enseignants), reliés à un même serveur.

Un cours se déroule ainsi : l'enseignant affiche un QR code qui change toutes les 30 secondes, les étudiants le scannent avec leur téléphone, les absents sont enregistrés à la clôture et leurs parents reçoivent un SMS. Le délégué de classe indique ensuite ce qui a été vu, et l'enseignant signe à l'écran.

eduKa est conçue comme une **base extensible** : ses données (étudiants, classes, matières, séances, présences, rôles) servent de socle à d'autres modules universitaires (voir [Vers une application universitaire complète](#vers-une-application-universitaire-complète)).

## Le problème

| Constat habituel | Ce que change eduKa |
|---|---|
| L'appel prend du temps de cours et peut être faussé : un étudiant répond « présent » pour un camarade | Pointage par QR code dynamique, vérifié : inscription dans la classe, position sur le campus, téléphone de l'étudiant |
| Les justificatifs se perdent et les décisions ne sont pas tracées | Dépôt depuis le téléphone, décision motivée de la Scolarité, historique conservé |
| Les parents sont prévenus tard, ou pas du tout | SMS dès la première absence du jour, puis un récapitulatif en fin de journée |
| La Direction découvre les retards de programme en fin de semestre | Avancement de chaque matière calculé après chaque cours, retard signalé |
| Les statistiques demandent des recopies manuelles longues et peu fiables | Tableaux de bord et exports prêts à l'emploi, à tout moment |

## Ce que fait l'application, profil par profil

Chaque profil ne voit et ne peut faire que ce qui relève de son rôle ; toute action hors rôle est refusée par le serveur.

| Profil | Outil | Ce qu'il fait |
|---|---|---|
| **Direction** | Site web | Organise l'établissement (années, semestres, classes, salles, matières, programmes), construit et publie l'emploi du temps, gère annulations, reports et remplacements, suit les présences et l'avancement des programmes |
| **Scolarité** | Site web | Gère les inscriptions (import des listes), les comptes étudiants, les délégués et les justificatifs d'absence ; tient le dossier de chaque étudiant |
| **Enseignant** | Application mobile et site | Démarre la séance, affiche le QR code, suit l'appel en direct, corrige à la main si besoin, clôture, signe ou conteste les fiches de cours, suit la progression et l'assiduité de ses matières |
| **Étudiant** | Application mobile et site | Consulte son emploi du temps, pointe en scannant le QR, suit ses présences et absences, dépose ses justificatifs, lit le cahier de texte de sa classe |
| **Délégué et sous-délégué** | Application mobile et site | Étudiants élus par classe : ils cochent après chaque cours les chapitres du programme qui ont été traités, avec une précision libre |
| **Parent** | SMS | Pas de compte : il est prévenu par SMS des absences de son enfant |

Le délégué n'a pas de compte à part : c'est un étudiant auquel la Scolarité confie un mandat pour une classe et une année. Un enseignant peut aussi recevoir un rôle d'administration sur son propre compte.

## Le pointage des présences

1. L'enseignant démarre la séance, au plus tôt 30 minutes avant l'heure prévue. Un QR code s'affiche et se renouvelle toutes les 30 secondes : une photo de l'écran devient inutilisable.
2. Chaque étudiant scanne le QR avec l'application.
3. Le système contrôle, dans l'ordre : la validité du QR, la séance en cours, l'inscription de l'étudiant dans cette classe, sa présence sur le campus et son téléphone. En cas de refus, un message explique pourquoi.
4. L'enseignant suit l'appel en direct (présents et manquants) et peut corriger à la main.
5. À la clôture, tout inscrit qui n'a pas pointé est enregistré absent. Si l'enseignant oublie de clôturer, le système le fait à l'heure de fin et l'en avertit.

Garanties :

- **Un étudiant, un téléphone** : le premier téléphone utilisé est associé au compte, et un même téléphone ne peut pas servir à deux étudiants. Le changement passe par la Scolarité.
- **Position** : contrôle par rapport au périmètre du campus (centre et rayon paramétrables, contrôle désactivable), avec une marge pour la précision du GPS plafonnée à 100 m.
- **Sans réseau** : le QR de l'enseignant continue de s'afficher si la connexion est perdue ; le scan d'un étudiant est conservé sur son téléphone avec sa position et son heure réelles, puis envoyé au retour du réseau.
- **Saisie de secours** : l'enseignant peut marquer un étudiant présent ou absent à la main, pendant la séance et jusqu'à 24 heures après sa clôture, avec la mention « sans téléphone » si besoin.
- **Traçabilité** : chaque présence conserve son mode (automatique, manuel ou différé), son téléphone, sa position et l'heure du scan.

## Emplois du temps et vie des séances

La Direction décrit l'établissement une fois, construit l'emploi du temps par créneaux hebdomadaires, et le système crée automatiquement toutes les séances datées de l'année.

- **Organisation académique** : années et semestres, départements, classes (de la L1 au doctorat), salles (capacité, bâtiment) et matières avec leur volume horaire et leur enseignant titulaire. Les licences et les masters ont chacun leur calendrier de semestre.
- **Programme de chaque matière** : chapitres et sous-chapitres ordonnés, avec leur objectif pédagogique. Le programme est figé dès qu'un cours de la matière a commencé, pour ne pas fausser les indicateurs d'avancement.
- **Pas de conflit** : un même enseignant, une même salle ou une même classe ne peuvent pas avoir deux créneaux qui se chevauchent. Deux cours qui se suivent (10 h-12 h puis 12 h-14 h) sont acceptés.
- **Brouillon, puis publication** : les créneaux restent invisibles des étudiants et des enseignants jusqu'à la publication du semestre. Publier crée toutes les séances ; relancer la publication ne recrée jamais une séance existante.
- **Imprévus** : la Direction peut annuler une séance, la reporter à une autre date (l'ancienne est conservée et reliée à la nouvelle), changer sa salle et désigner un remplaçant parmi les enseignants disponibles. Le remplaçant a alors les droits du titulaire sur cette séance.
- **Congés et examens** : un congé ou une session d'examens suspend les séances concernées, et chacun en est prévenu en un seul message.
- **Charge horaire** : la Direction consulte, pour chaque enseignant, les heures publiées et provisoires ainsi que ses matières.

## Absences, justificatifs et alertes aux familles

**Le justificatif**

- L'étudiant voit son absence dans l'application et dépose sa pièce depuis son téléphone (photos ou PDF), avec un motif facultatif, uniquement sur sa propre absence.
- Le système vérifie le contenu réel du fichier, pas seulement son extension, et refuse les fichiers non conformes.
- La Scolarité consulte les pièces dans une visionneuse, puis valide ou refuse. Un refus s'accompagne d'un **motif écrit** que l'étudiant lit dans l'application.
- Une validation transforme l'absence en « absence justifiée », qui ne peut plus être modifiée. La décision est définitive et tracée.
- Seuls l'étudiant propriétaire et la Scolarité peuvent ouvrir un justificatif.

**Les alertes aux parents**

- À la première absence de la journée d'un étudiant, ses parents reçoivent un SMS immédiatement.
- Les absences suivantes du même jour ne déclenchent pas d'autres SMS : un seul récapitulatif part quand il ne reste plus de cours à venir ce jour-là pour la classe.
- Les SMS passent par une file d'attente avec **reprises automatiques** (30 secondes, 2 minutes, 10 minutes). Une panne du prestataire ne bloque jamais le pointage.
- L'historique des SMS envoyés se consulte dans le dossier de l'étudiant.
- Le prestataire d'envoi est **interchangeable** (Gesflow Sender, utilisé en production, ainsi que Twilio, Africa's Talking et D7 Networks sont pris en charge) : on retient celui qui livre le mieux chez les opérateurs du pays. Le coût des SMS est à la charge de l'établissement.

## Suivi pédagogique : fiche de cours et cahier de texte

1. Après le cours, le **délégué** (ou le sous-délégué) coche, dans le plan de la matière, les chapitres qui ont été traités, et ajoute une précision libre si besoin.
2. L'**enseignant** concerné (le remplaçant s'il y en a un, sinon le titulaire) est prévenu et reçoit la fiche à signer.
3. Il **signe** en dessinant au doigt ou au stylet, ou il **conteste** en précisant pourquoi. Dans ce cas, le délégué est averti, corrige et soumet à nouveau.
4. Une fois signée, la fiche est **verrouillée**. La signature est liée au contenu exact de la fiche par une empreinte numérique : toute modification ultérieure serait détectable. Une référence lisible est affichée.
5. La fiche apparaît dans le **cahier de texte** de la classe et fait avancer le suivi du programme.

**Le cahier de texte** présente, pour chaque cours terminé, ce qui a été vu. Il est filtrable par matière et par période, et seul le contenu validé par l'enseignant y est diffusé.

**L'avancement des programmes** est calculé automatiquement à partir des fiches signées : un chapitre terminé compte pour 1, un chapitre en cours pour ½. Un **retard** est signalé lorsque la part d'heures déjà consommées dépasse l'avancement réel de 15 points ou plus. C'est un signal d'aide à la décision : aucune alerte ni sanction automatique n'en découle.

## Pilotage pour la Direction et la Scolarité

| Pour qui | Ce qu'il peut consulter ou faire |
|---|---|
| **Direction** | Tableau de bord des présences (taux global, évolution par semaine, répartition par classe et par matière, justificatifs en attente, les 8 étudiants cumulant le plus d'absences non justifiées), avancement de toutes les matières par classe avec descente jusqu'au détail séance par séance, charge horaire des enseignants |
| **Scolarité** | Mêmes tableaux de présence, plus la gestion des dossiers : inscriptions, comptes, matricules, élection des délégués, changement de téléphone d'un étudiant, historique des SMS |
| **Enseignant** | Assiduité de ses cours (grille étudiants par séances, avec statut, mode de pointage et taux par étudiant) et progression de ses matières chapitre par chapitre |

Les inscriptions peuvent être **importées depuis la liste Excel ou CSV** que tient le secrétariat : le système affiche un aperçu, importe les lignes valides, liste les lignes en erreur, et un réimport ne crée pas de doublon. Chaque état peut être **exporté en CSV**, lisible dans Excel, dans la limite des droits du profil.

## Notifications

| Événement | Qui est prévenu |
|---|---|
| Un cours commence dans 30 minutes | Étudiants de la classe et enseignant |
| Une absence est enregistrée | L'étudiant (et ses parents par SMS) |
| Un justificatif est validé ou refusé | L'étudiant, avec le motif en cas de refus |
| Une fiche de cours est rédigée | L'enseignant, qui doit la signer |
| Une fiche de cours est contestée | Le délégué qui l'a rédigée |
| Une séance est annulée, reportée ou change de salle | La classe et l'enseignant |
| Un enseignant est désigné remplaçant | Le remplaçant |
| Un congé ou un examen suspend des séances | Chaque personne concernée, en un seul message |
| Une séance est clôturée automatiquement | L'enseignant, pour vérifier les absences |

Les avis arrivent en **notification sur le téléphone**, même application fermée, et restent dans un **historique de 30 jours** avec leur état lu ou non lu : le compteur du badge baisse dès qu'on les a ouverts. La Direction et la Scolarité, qui travaillent sur le site, voient leurs alertes (justificatifs en attente, créneaux restés en brouillon, matières sans titulaire) dans la cloche du site.

Les **SMS** sont réservés à ce qui sort de l'application : les alertes d'absence aux parents, qui n'ont pas de compte, et les codes de connexion (activation, mot de passe oublié, changement de numéro).

## Sécurité et données personnelles

- **Droits par profil** : chaque action est contrôlée côté serveur. L'enseignement (emploi du temps, programmes) relève de la Direction, le dossier étudiant (inscriptions, justificatifs) de la Scolarité.
- **Chiffrement** : les noms, prénoms, numéros de téléphone, dates de naissance, motifs et justificatifs sont chiffrés dans la base et sur le stockage de fichiers.
- **Accès** : les mots de passe ne sont jamais conservés en clair ; le nombre de tentatives de connexion est limité et un compte ciblé se verrouille temporairement. Un justificatif n'est lisible que par son propriétaire et la Scolarité.
- **Intégrité** : les opérations sensibles (publication d'un semestre, report, import) réussissent entièrement ou pas du tout, et la base refuse les incohérences (une salle occupée ou un enseignant en conflit ne peuvent pas être enregistrés).
- **Traçabilité** : chaque présence garde son mode, son téléphone, sa position et son heure ; chaque SMS est journalisé ; une signature est liée à son contenu par une empreinte.
- **Phase de test** : les SMS peuvent être limités à une liste de numéros autorisés, pour ne jamais notifier de vraies personnes par erreur.
- **Qualité** : la solution est couverte par des tests automatiques (unitaires, d'intégration, de bout en bout) ; les évolutions de la base sont versionnées et rejouables.

Deux points de vigilance côté établissement : la **clé de chiffrement** est un secret de premier ordre, à sauvegarder en lieu sûr (sa perte rendrait les données chiffrées irrécupérables), et les étudiants, enseignants et parents doivent être **informés** des données collectées (identité, position au moment du pointage, téléphone).

## Architecture technique et hébergement

```mermaid
flowchart TD
    W["Site web<br/>Direction, Scolarité, consultation"] <--> API
    M["Application mobile<br/>Étudiants et enseignants"] <--> API
    API["Serveur eduKa (API)<br/>Droits par profil et règles métier<br/>Tâches automatiques : clôture des séances, rappels, file des SMS"]
    API --> DB["Base de données PostgreSQL<br/>données sensibles chiffrées"]
    API --> F["Justificatifs<br/>pièces chiffrées, accès restreint"]
    API --> S["Passerelle SMS<br/>Gesflow Sender"]
    API --> P["Notifications push<br/>vers le téléphone"]
```

Le site web et l'application mobile parlent au même serveur, qui applique les droits de chaque profil, lance les tâches automatiques et s'appuie sur quatre services : la base de données, le stockage des justificatifs, un prestataire de SMS et les notifications push. Les parents n'ont pas de compte : ils reçoivent les alertes d'absence par SMS.

La pile est standard : serveur Node.js (NestJS), base PostgreSQL, site web Next.js, application mobile React Native (Expo). Aujourd'hui, le serveur, le site et la base tournent sur des services cloud choisis pour leur faible coût de fonctionnement. Le stockage de fichiers et le prestataire de SMS sont interchangeables, et un hébergement chez l'établissement est envisageable.

Le code est organisé en trois dossiers : [`backend/`](backend/), [`web/`](web/) et [`mobile/`](mobile/), chacun avec son propre README.

## Vers une application universitaire complète

eduKa est une base : chaque étape ci-dessous réutilise les comptes, les rôles, les classes, les séances, les notifications et le chiffrement déjà en place, sans repartir de zéro.

| Étape | Domaine | Contenu |
|---|---|---|
| **Aujourd'hui** | En service | Présences par QR code, emplois du temps, justificatifs, alertes SMS, fiches de cours, cahier de texte, avancement des programmes, notifications, tableaux de bord, exports |
| **Étape 1** | Pédagogie | Travail à faire et supports de cours par séance ; messagerie institutionnelle encadrée (étude déjà réalisée) ; gestion du retard des étudiants et relances des retards de programme |
| **Étape 2** | Évaluation | Notes et évaluations, sessions d'examens et rattrapages ; jurys, relevés de notes, bulletins ; attestations PDF avec QR de vérification |
| **Étape 3** | Vie administrative | Frais de scolarité et paiements ; compte parent et dossier étudiant complet ; stages, mémoires et soutenances |
| **Étape 4** | Ouverture | Plusieurs campus ou établissements ; connexion à l'annuaire de l'université (authentification unique) ; API ouverte, indicateurs de décrochage, rapports pour la tutelle |

Les étapes 1 à 4 sont des évolutions possibles, à prioriser avec l'établissement. Le calendrier gère déjà les congés et les sessions d'examens, qui suspendent les séances concernées : l'étape 2 s'y raccorde naturellement.

**Ce qui n'est pas inclus aujourd'hui** :

- les notes, évaluations et bulletins ;
- la gestion financière (frais de scolarité) ;
- une messagerie interne ;
- le retard d'un étudiant à un cours : un étudiant est soit présent, soit absent ;
- une application mobile pour la Direction et la Scolarité, qui travaillent sur le site web.

## Mise en place dans votre établissement

La mise en service se fait par étapes, avec un pilote sur une ou deux classes avant l'ouverture à tous.

| Étape | Contenu |
|---|---|
| 1. Cadrage | Validation du périmètre, recueil des données de base, choix du prestataire SMS |
| 2. Paramétrage | Organisation académique, matières et programmes, emploi du temps, périmètre du campus |
| 3. Reprise des étudiants | Import de la liste d'inscription, remise des matricules, élection des délégués |
| 4. Formation | Direction, Scolarité, enseignants, délégués, puis étudiants |
| 5. Pilote | Une ou deux classes pendant quelques semaines, avec ajustements |
| 6. Généralisation | Ouverture à tout l'établissement, suivi des premiers mois |

Ce que l'établissement fournit :

- les départements, classes, salles et matières, avec volumes horaires, titulaires et programmes détaillés (chapitres) ;
- le calendrier de l'année et des semestres, et un emploi du temps validé par la Direction ;
- la liste d'inscription au format Excel ou CSV (nom, prénom, date de naissance, classe ; téléphone et parents si disponibles) ;
- les résultats des élections de délégués ;
- les coordonnées GPS du centre du campus et un rayon de tolérance ;
- un compte chez un prestataire de SMS et un budget d'envoi ;
- un smartphone par étudiant et par enseignant, une connexion internet pour la Direction et la Scolarité ;
- un référent par service, et une personne responsable de la sauvegarde de la clé de chiffrement.

Le calendrier et les conditions financières sont à convenir entre les parties.

## Prochaines étapes

1. **Démonstration** de la plateforme sur un jeu de données fictif, avec la Direction, la Scolarité et quelques enseignants.
2. **Atelier de cadrage** : vos priorités parmi les modules existants et ceux de la feuille de route, votre calendrier académique, vos contraintes d'organisation et de réseau.
3. **Proposition** de mise en place : périmètre, planning du pilote, conditions financières, choix du prestataire SMS.

## Documentation technique

- [`backend/README.md`](backend/README.md) : API, variables d'environnement, base de données, tests.
- [`web/README.md`](web/README.md) : site web.
- [`mobile/README.md`](mobile/README.md) : application mobile.
- [`README-ROLES.md`](README-ROLES.md) : rôles et droits.
