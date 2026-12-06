# CIRAS / eduKa - Cahier des charges complet

| | |
|---|---|
| **Projet** | CIRAS / eduKa - plateforme de suivi des présences et de l'avancement pédagogique |
| **Version du document** | 2.0 (reconstruite à partir du code, 19/10/2026) |
| **Sources** | Code de `backend/` (source de vérité), `web/`, `mobile/`, `README-ROLES.md`, `backend/README.md` |
| **Conventions** | **RG-xx** = règle de gestion · **CU-n** = cas d'utilisation du mémoire · les codes d'erreur sont ceux renvoyés par l'API (`{erreur, code}`) |

## Sommaire

1. Contexte, objectifs, périmètre, glossaire
2. Acteurs et rôles
3. Architecture technique
4. Logique globale : cycle de vie et machines à états
5. Modules : spécification détaillée
   - 5.1 Comptes et authentification · 5.2 Dossier étudiant, inscriptions, import · 5.3 Structure académique et planification · 5.4 Pointage · 5.5 Justificatifs · 5.6 Suivi pédagogique · 5.7 Restitution · 5.8 SMS et notifications · 5.9 Planificateur · 5.10 Stockage et santé
6. Interactions et liaisons entre modules
7. Modèle de données : toutes les tables
8. Fonctionnement détaillé de chaque rôle (écrans, actions, interactions)
9. Catalogue des routes de l'API
10. Sécurité
11. Exigences non fonctionnelles, qualité, exploitation
12. Scénarios de bout en bout
13. Limites, hors périmètre, points d'attention

---

## 1. Contexte, objectifs, périmètre, glossaire

### 1.1 Contexte
Un établissement d'enseignement supérieur (Brazzaville) suit aujourd'hui les présences à l'appel papier et
l'avancement des cours dans des cahiers de texte physiques. Les absences sont difficiles à prouver, les
justificatifs se perdent, la Direction ne voit les retards de programme qu'en fin de semestre.

### 1.2 Objectifs
| # | Objectif | Moyen |
|---|---|---|
| O1 | Remplacer l'appel papier par un pointage fiable, rapide, difficile à frauder | QR code dynamique de 30 s, vérification serveur (inscription, position, appareil) |
| O2 | Garantir la continuité du pointage sans réseau | QR calculé localement par l'enseignant, scans différés par l'étudiant |
| O3 | Dématérialiser les justificatifs d'absence | Dépôt par l'étudiant, décision définitive de la Scolarité, notifications |
| O4 | Prévenir les parents | SMS à la première absence du jour, récapitulatif en fin de journée |
| O5 | Documenter chaque cours | Fiche de cours rédigée par le délégué, signée manuscritement par l'enseignant |
| O6 | Piloter l'avancement pédagogique | Avancement des programmes et retards calculés à partir des fiches signées |
| O7 | Donner des états exploitables | Tableaux de bord, exports CSV filtrés par rôle |

### 1.3 Périmètre fonctionnel
35 cas d'utilisation (CU1 à CU35), un site web (Direction, Scolarité, Enseignant, Étudiant), une application mobile
(Étudiant, Enseignant), une API unique.

### 1.4 Hors périmètre
- **Retard d'un étudiant à une séance** : le pointage est binaire (présent / absent). À ne pas confondre avec le
  *retard de programme* (voir 5.6), qui, lui, est géré.
- Notes, évaluations, bulletins, paiement de scolarité, messagerie interne.
- Relance automatique des enseignants en retard de programme : le système **signale** seulement.
- Application mobile pour la Direction et la Scolarité (le serveur refuse leur connexion mobile : `CLIENT_NON_AUTORISE`).
- Création de comptes Direction / Scolarité depuis l'interface : ils sont créés par script (`npm run seed`) ou en
  attribuant un `roleAdministratif` à un enseignant.

### 1.5 Glossaire
| Terme | Définition |
|---|---|
| UE | Unité d'enseignement : matière avec code unique, volume horaire, titulaire |
| Chapitre | Élément du programme d'une UE, hiérarchique (chapitre → sous-chapitres), ordonné |
| Créneau | Case hebdomadaire de l'emploi du temps (UE + enseignant + classe + salle + jour + horaire), `brouillon` ou `publie` |
| Séance | Occurrence datée d'un créneau (un cours réel) |
| Appel | Liste des inscrits d'une séance avec leur statut de présence |
| Secret de séance | Clé aléatoire générée au démarrage ; sert à signer le QR (HMAC) |
| Tranche | Fenêtre de 30 s ancrée sur l'epoch ; le QR change à chaque tranche |
| Fiche de cours | Compte rendu d'une séance (contenu, chapitres traités, remarques) |
| Délégué / sous-délégué | Étudiant porteur d'un mandat de classe pour une année |
| Cahier de texte | Vue étudiante des fiches **signées** de sa classe |
| Pin d'appareil | Association du premier téléphone utilisé au compte étudiant |
| Géofencing | Contrôle de position par rapport au périmètre du campus |
| Matricule | Identifiant métier : étudiant `CIRAS-{année}-{n}`, enseignant `ENS-{0001}` |

---

## 2. Acteurs et rôles

### 2.1 Acteurs humains
| Acteur | Type de compte | Plateforme | Mission |
|---|---|---|---|
| **Direction** | Personnel administratif (fonction « Direction ») **ou** enseignant avec `roleAdministratif = Direction` | Web | Organiser l'enseignement, piloter |
| **Scolarité** | Personnel administratif (« Gestionnaire de scolarité ») **ou** enseignant avec ce rôle | Web | Gérer personnes, inscriptions, justificatifs |
| **Enseignant** | Enseignant | Mobile + web | Faire l'appel, signer les fiches |
| **Étudiant** | Étudiant | Mobile + web | Pointer, justifier, consulter |
| **Délégué / sous-délégué** | Étudiant + mandat | Mobile + web | Rédiger les fiches de cours de sa classe |

### 2.2 Acteurs non humains
| Acteur | Rôle |
|---|---|
| **Système (planificateur)** | Toutes les 5 s : clôture automatique des séances échues, envoi de la file SMS |
| **Passerelle SMS** (Africa's Talking / Twilio) | Livre les SMS (activation, codes, mot de passe temporaire, alertes parents) |
| **Stockage fichiers** (Supabase Storage / disque local) | Conserve les justificatifs chiffrés |

### 2.3 Dérivation des rôles (RG-ROLE)
- **RG-ROLE-1** Le rôle n'est **jamais stocké** : il est dérivé du type de compte à chaque requête.
- **RG-ROLE-2** Étudiant → `etudiant`. Personnel → `direction` ou `scolarite` selon sa fonction. Enseignant →
  `enseignant`, **plus** `direction` ou `scolarite` si son `roleAdministratif` est renseigné.
- **RG-ROLE-3** Un utilisateur peut donc porter plusieurs rôles ; le contrôle d'accès vérifie une **intersection**
  d'ensembles.
- **RG-ROLE-4** Le mandat de délégué n'est pas un rôle mais un droit supplémentaire d'un étudiant, vérifié au moment
  de l'action (RG-FICHE-1).
- **RG-ROLE-5** Toute action hors rôle est refusée côté serveur (403 `INTERDIT`), indépendamment de l'écran.

---

## 3. Architecture technique

| Composant | Technologie | Responsabilité |
|---|---|---|
| `backend/` | NestJS 12, TypeORM, PostgreSQL (Supabase), Vitest | Seule API, toute la logique métier, tous les contrôles d'accès |
| `web/` | Next.js | Interface Direction / Scolarité / Enseignant / Étudiant. Aucune route API locale, aucune donnée locale |
| `mobile/` | Expo / React Native | Étudiant (scan, justificatifs, cahier de texte) et enseignant (appel, signature) |
| Base de données | PostgreSQL via Supabase (pooler transaction pour l'exécution, pooler session pour les migrations) | 21 tables métier, schéma versionné par migrations |
| Stockage | Supabase Storage (bucket privé `justificatifs`) ou disque local (dev) | Fichiers justificatifs chiffrés |
| SMS | Africa's Talking ou Twilio ; sans configuration : simulation journalisée | Notifications sortantes |
| Hébergement | Render (API), `GET /health` | Disponibilité |

**Organisation du backend** : un module Nest par groupe de cas d'utilisation (`auth`, `dossier`, `planification`,
`pointage`, `suivi`, `restitution`) + transverses (`config`, `database`, `common`, `identity`, `storage`,
`scheduler`, `health`). Chaque module : contrôleurs (routes + rôles) → services (logique) → entités (TypeORM) →
DTO (validation).

**Principes**
- **P1** `web/` et `mobile/` parlent uniquement au backend ; aucune donnée fictive.
- **P2** Schéma modifié uniquement par migrations (`synchronize` toujours `false`).
- **P3** Les indicateurs (avancement, retards, notifications, tableaux de bord) sont **calculés**, jamais stockés.
- **P4** Enveloppe d'erreur unique `{erreur, code}` pour tous les échecs métier.
- **P5** Ordre des gardes globaux : limitation de débit → authentification de session → mot de passe à changer →
  rôles.

---

## 4. Logique globale : cycle de vie et machines à états

### 4.1 Les quatre temps
```
 MISE EN PLACE                 PLANIFICATION                EXÉCUTION (chaque séance)            SUIVI
 Année, semestre,        →     Créneaux (brouillon)   →     Démarrage → QR → scans → clôture →   Tableaux de bord,
 départements, classes,        → publication = génération  → absences → justificatifs           avancement, retards,
 salles, UE, chapitres,          des séances datées        → fiche de cours → signature         exports CSV
 comptes, inscriptions,                                    → cahier de texte
 bureaux de classe
```

### 4.2 Machines à états

**Compte** (`statutCompte`)
```
 en_attente_activation ──activation (matricule + mot de passe)──▶ actif ◀──réactivation── suspendu
          ▲                                                          │  ──suspension──▶
          └────────────── annulation d'activation (Scolarité) ───────┘
```
- Enseignant : créé directement `actif` avec mot de passe temporaire (`motDePasseAChanger = true`).
- Étudiant : créé `en_attente_activation`.

**Séance** (`statut`)
```
 prevue ──démarrage──▶ en_cours ──clôture (manuelle/auto)──▶ effectuee
   │ ──annulation──▶ annulee
   └ ──report────▶ reportee   (+ création d'une nouvelle séance `prevue` pointant vers l'originale)
```

**Créneau** : `brouillon` → `publie` (à la publication du semestre).

**Présence** : `present` | `absent` | `absent_justifie`.
- Création : scan (→ `present`), saisie manuelle, ou clôture (→ `absent` pour les inscrits non pointés).
- Un scan valide peut transformer un `absent` en `present` (y compris différé après clôture).
- `absent` → `absent_justifie` uniquement par validation d'un justificatif. **Irréversible côté enseignant.**

**Justificatif** (`statutValidationJustificatif`) : `null` → `en_attente` → `valide` | `refuse`. Décision définitive.

**Fiche de cours** (`statutSignature`)
```
 (création/resoumission) en_attente ──signature──▶ signe (définitive)
                              │ ──contestation (motif)──▶ conteste ──resoumission par le délégué──▶ en_attente
```

**Envoi SMS** (`statut`) : `en_attente` → `envoye` | `echec` | `bloque` | `non_configure` | `simule`.

---

## 5. Modules : spécification détaillée

### 5.1 Comptes et authentification (`auth/`) - CU1, 21, 24, 25, 26, 34, 35

#### 5.1.1 Création des comptes
**Enseignant (CU21)** - acteur : Direction.
- Entrées : nom, prénom, contact, spécialité, `roleAdministratif` (facultatif : « Direction » ou « Gestionnaire de scolarité »).
- RG-CPT-1 Matricule `ENS-{n sur 4 chiffres}` issu d'un compteur atomique ; il sert aussi d'identifiant de connexion.
- RG-CPT-2 Mot de passe temporaire au format `{3 chiffres}Ci{3 chiffres}ra` (conforme à la politique de robustesse).
- RG-CPT-3 Le compte est `actif` avec `motDePasseAChanger = true` : toute route est refusée (`MOT_DE_PASSE_A_CHANGER`)
  sauf le changement de mot de passe.
- RG-CPT-4 Le mot de passe temporaire est envoyé par SMS. **Si l'envoi échoue réellement, la création est annulée**
  (le compte est supprimé, erreur `SMS_NON_ENVOYE`, 502).

**Étudiant** : créé par la Scolarité (voir 5.2). Matricule `CIRAS-{année}-{n}`.

#### 5.1.2 Activation d'un compte étudiant (CU24)
- Entrées : matricule, mot de passe choisi, identifiant technique de l'appareil, description de l'appareil (≤ 120 car.).
- RG-ACT-1 **Le matricule seul suffit** (l'étudiant a pu être inscrit sans téléphone) : aucun code SMS n'est demandé et
  la Scolarité n'intervient pas.
- RG-ACT-2 Seul un compte `en_attente_activation` s'active ; sinon `INVALIDE` « Matricule inconnu, ou compte déjà activé ».
- RG-ACT-3 La mise à jour est conditionnée au statut en base : deux activations simultanées ne peuvent pas réussir toutes les deux.
- RG-ACT-4 Le téléphone utilisé devient l'**appareil de pointage** (`identifiantAppareil`, `appareilDecrit`) ; `activeLe` est horodaté.
- RG-ACT-5 Si l'étudiant a un numéro, un SMS « compte activé sur <appareil> » l'avertit (détection d'usurpation).
- RG-ACT-6 La Scolarité peut **annuler une activation** signalée comme frauduleuse : mot de passe, appareil et sessions
  effacés, statut remis à `en_attente_activation`, présences intactes.
- RG-ACT-7 La session ouverte est de client `mobile`.

#### 5.1.3 Connexion (CU1)
- Entrées : identifiant (insensible à la casse, recherche exacte), mot de passe, client (`web` | `mobile`).
- Contrôles dans l'ordre : compte existant → compte activé → compte non verrouillé → mot de passe valide →
  compte non suspendu → type de compte autorisé sur le client.
- Erreurs : `IDENTIFIANTS_INCORRECTS` (401, message volontairement identique pour compte inconnu, mot de passe faux et
  compte verrouillé), `COMPTE_NON_ACTIVE` (403), `COMPTE_SUSPENDU` (403), `CLIENT_NON_AUTORISE` (403, personnel sur mobile).
- RG-CNX-1 **Verrouillage progressif par compte** : à partir du 5ᵉ échec consécutif, délai 1 s, 2 s, 4 s… plafonné à
  5 min ; une fenêtre de 15 min sans échec remet le compteur à zéro ; écriture sous verrou de ligne (anti-concurrence).
- RG-CNX-2 Un succès remet les compteurs à zéro et met à jour `dernierAcces`.
- RG-CNX-3 Session : jeton opaque de 32 octets, **seul son hash SHA-256 est stocké**, durée 7 jours, un enregistrement
  par connexion. Le jeton est transmis par cookie httpOnly (web) ou en-tête (mobile).
- RG-CNX-4 Une session n'est valide que si le compte est `actif`.
- Déconnexion : supprime uniquement la session courante.

#### 5.1.4 Changement de mot de passe (CU25)
- RG-MDP-1 Politique : ≥ 8 caractères, au moins une lettre et un chiffre.
- RG-MDP-2 L'ancien mot de passe est exigé et le nouveau doit être différent.
- RG-MDP-3 Succès : `motDePasseAChanger = false` et **toutes** les sessions de l'utilisateur sont invalidées.
- Hachage : argon2id (mémoire 19 Mo, 2 itérations).

#### 5.1.5 Mot de passe oublié (CU26)
1. `POST /auth/mot-de-passe-oublie` (identifiant + contact) : réponse **toujours identique** (pas d'énumération de
   comptes), sauf compte non activé → message invitant à l'activation mobile. Si identifiant et contact concordent
   et le compte est `actif` : code à 6 chiffres envoyé par SMS.
2. `POST …/confirmation` (identifiant, code, nouveau mot de passe) : consomme le code, applique la politique de
   robustesse, invalide toutes les sessions.
- RG-OTP-1 Code : 6 chiffres, haché par HMAC secret (jamais stocké en clair), valable **10 minutes**, usage unique,
  **5 tentatives** maximum, comparaison en temps constant, consommation atomique (`UPDATE … WHERE utilise = false`).
- Erreur : `CODE_INVALIDE` (400).

#### 5.1.6 Changement de téléphone (CU34)
1. `POST /auth/telephone` : valide le format (`+?` 9 à 15 chiffres), refuse un numéro déjà utilisé, envoie un code au
   **nouveau** numéro.
2. `POST /auth/telephone/confirmation` : après code valide, met à jour le contact et **prévient l'ancien numéro** par SMS.
- Le téléphone **de pointage** (appareil) est distinct du numéro de contact.

#### 5.1.7 Gestion des comptes étudiants par la Scolarité (CU35)
Liste filtrable (matricule, identifiant, nom, prénom - filtre en mémoire car nom/prénom sont chiffrés),
**suspension** (invalide les sessions), **réactivation** (uniquement si suspendu, sinon 409), **annulation
d'activation**, **réinitialisation d'appareil** (efface `identifiantAppareil`). Un compte ne révèle jamais
l'identifiant technique de l'appareil, seulement s'il y en a un.

---

### 5.2 Dossier étudiant, inscriptions, import (`dossier/`) - CU9, 31

#### 5.2.1 Inscription d'un nouvel étudiant
- Entrées : nom, prénom, date de naissance, classe, contact (**facultatif**), date d'inscription (déf. aujourd'hui),
  parents (nom, prénom, lien de filiation, téléphone).
- RG-INS-1 Matricule `CIRAS-{année}-{n}` (compteur atomique par année) ; compte créé `en_attente_activation`.
- RG-INS-2 La classe doit exister (404) ; une année académique doit exister (409).
- RG-INS-3 Le numéro de l'étudiant doit être valide (`INVALIDE`) et unique (409 « déjà associé à un compte »).
- RG-INS-4 Chaque parent doit avoir nom, prénom, lien et téléphone valide ; un parent déjà connu par son numéro est
  **réutilisé** (fratrie), jamais dupliqué.
- RG-INS-5 Si un numéro est connu, SMS contenant le matricule ; si le SMS échoue, le matricule reste affiché à l'écran
  pour être remis à la main.
- RG-INS-6 La Scolarité peut compléter ou corriger le téléphone **avant** activation (`PATCH /etudiants/:id/telephone`) ;
  après activation, 409 : l'étudiant le change lui-même (5.1.6).

#### 5.2.2 Inscription dans une classe
Un étudiant est inscrit dans une classe pour une année, statut `actif`, `redoublant`, `transfere` ou `abandonne`
(modifiable). **Seuls `actif` et `redoublant` comptent** pour déterminer :
- la classe courante de l'étudiant (emploi du temps, séances, cahier de texte),
- les inscrits à qui reprocher une absence à la clôture,
- le droit de scanner.

#### 5.2.3 Import de la liste de la secrétaire (CU9)
Fichier CSV enregistré depuis Excel, 2 000 lignes maximum.
- Colonnes reconnues (variantes de libellés tolérées) : `nom`, `prenom`, `date_naissance`, `classe`, `telephone`,
  `date_inscription`, `parent_nom`, `parent_prenom`, `parent_telephone`, `parent_lien`.
- Obligatoires : nom, prénom, date de naissance, classe.
- RG-IMP-1 L'en-tête est cherché dans les 10 premières lignes (titre au-dessus du tableau toléré).
- RG-IMP-2 Le format des dates (JJ/MM ou MM/JJ) est déduit du fichier entier et affiché dans l'aperçu.
- RG-IMP-3 **Deux temps** : `apercu` n'écrit rien et rend un verdict par ligne (erreurs = ligne rejetée,
  avertissements = non bloquants) ; `importer` refait toute l'analyse (jamais confiance à un aperçu ancien) et écrit
  les lignes valides dans **une transaction sous verrou**.
- RG-IMP-4 Les lignes rejetées n'empêchent pas les autres ; un réimport est sans effet sur ce qui est déjà inscrit
  (verdict `deja_inscrit`).
- RG-IMP-5 Une classe dont le nom est porté par deux départements est ambiguë (rejet).
- RG-IMP-6 L'année cible est l'année en cours, sinon la prochaine (jamais une année close).
- RG-IMP-7 Les SMS de matricule ne sont mis en file **qu'après validation** de la transaction.
- Le rapport rend le matricule de chaque création/réinscription pour remise à l'étudiant.

#### 5.2.4 Bureaux de classe
- RG-BUR-1 Une élection enregistre (classe, année, étudiant, rôle `delegue` | `sous_delegue`, date).
- RG-BUR-2 Le titulaire « en exercice » est l'élection la **plus récente** pour (classe, année, rôle) ; une nouvelle
  élection supplante silencieusement la précédente, rien n'est supprimé.
- RG-BUR-3 Un mandat n'est valable que si l'étudiant est inscrit dans cette classe pour l'année.

#### 5.2.5 Dossier et assiduité individuelle (CU31)
Dossier : identité, inscriptions, parents, mandats. Assiduité : toutes les présences de l'étudiant (filtrables par
année et période) + historique des SMS envoyés à ses parents.

---

### 5.3 Structure académique et planification (`planification/`) - CU9, 10, 11, 12, 13, 32

#### 5.3.1 Structure (Direction)
| Objet | Création | Règle |
|---|---|---|
| Département | nom | code `DEP-…` généré par le serveur (un code envoyé est ignoré) ; suppression bloquée (409) si utilisé |
| Classe | nom, filière, niveau (L1 L2 L3 M1 M2 D1 D2 D3), département | suppression bloquée si inscriptions/créneaux |
| UE | nom, volume horaire, département, titulaire (facultatif) | code `UE-…` généré ; titulaire peut être vide (signalé à la Direction) |
| Chapitre | UE, parent (facultatif), titre, objectif pédagogique, ordre ≥ 0 | arbre ; suppression bloquée si référencé par une fiche |
| Salle | nom, capacité, bâtiment | suppression bloquée si utilisée |
| Année académique | libellé, date début, date fin | suppression bloquée si semestre rattaché |
| Semestre | année, libellé, dates | suppression bloquée si créneau rattaché |

- **RG-PRG-1 Programme figé** : dès qu'une séance de l'UE est `en_cours` ou `effectuee`, création, modification,
  déplacement et suppression de chapitres sont refusés (`INVALIDE` « Le programme de cette UE est figé »), car cela
  fausserait rétroactivement avancement et retards.
- **RG-PRG-2** Les suppressions bloquées par une clé étrangère (`ON DELETE RESTRICT`) remontent en 409 avec un message
  explicite.
- **Référentiel** (`GET /referentiel`) : en un appel, années, semestres, départements, classes, UE, chapitres, salles,
  enseignants, `anneeCouranteId`, `semestreCourantId`, `aujourdhui`.
- **RG-PER-1** Année courante = celle qui contient la date du jour, sinon la plus récemment terminée. Semestre courant
  = celui en cours, sinon le prochain à venir, sinon le dernier passé.

#### 5.3.2 Emploi du temps (CU11)
- Créneau : jour (lundi→samedi), `heureDebut`/`heureFin` au format `HH:MM`, UE, enseignant, classe, salle, semestre.
- **RG-CRE-1 Conflits** : sur le même semestre et le même jour, deux créneaux dont les plages se **chevauchent
  strictement** (10:00-12:00 et 12:00-14:00 ne se chevauchent pas) ne peuvent pas partager l'**enseignant**, la **salle**
  ou la **classe** → 409 « Cet enseignant a déjà un créneau… », « Cette salle est déjà occupée… », « Cette classe a déjà
  un créneau… ».
- **RG-CRE-2** Vérification et insertion dans la même transaction, sérialisées par un **verrou consultatif** sur
  (semestre, jour) : deux créations simultanées ne peuvent pas passer toutes les deux.
- **RG-CRE-3** Un créneau naît `brouillon` ; il n'est **visible ni des étudiants ni des enseignants** tant qu'il n'est pas publié.
- **RG-CRE-4** Suppression refusée (409) si des séances ont déjà été générées.
- **RG-CRE-5 Visibilité** : Direction/Scolarité voient tout ; un étudiant voit les créneaux publiés de sa classe
  courante ; un enseignant voit les siens.

#### 5.3.3 Publication du semestre
`POST /semestres/:id/publication` (idempotent) : passe tous les créneaux `brouillon` du semestre à `publie`, puis
génère pour **chaque créneau** une séance par date correspondant à son jour de semaine entre les dates du semestre
(bornes incluses), sans jamais recréer une date existante. Réponse : nombre de créneaux publiés et de séances créées.
Unicité (créneau, date) garantie en base.

#### 5.3.4 Gestion des imprévus
| Action (Direction) | Condition | Effet |
|---|---|---|
| **Annuler** (CU12) | séance `prevue` | statut `annulee` |
| **Reporter** (CU12) | séance `prevue` ; date ≥ aujourd'hui ; date ≤ fin du semestre ; pas de séance déjà à cette date | l'originale devient `reportee`, une **nouvelle** séance `prevue` (mêmes heures) est créée avec `reportDeId` = originale (trace d'audit complète) |
| **Changer la salle** (CU13) | séance `prevue` ou `en_cours` ; salle libre (409 sinon) | `salleId` de la séance (prioritaire sur celle du créneau) ; conflit calculé sur la salle effective |
| **Désigner un remplaçant** (CU13) | séance `prevue` ou `en_cours` ; enseignant **sans conflit d'horaire** ce jour-là et différent du titulaire (409 sinon) ; `null` retire le remplaçant | `remplacantId` |
| Lister les remplaçants possibles | - | enseignants disponibles sur ce créneau |

Le remplaçant obtient les droits du titulaire sur la séance (appel, QR, signature de la fiche, notifications).

#### 5.3.5 Séances (CU2, CU20) : liste et détail
Liste filtrable (semestre, enseignant, classe, UE, statut, période - déf. la semaine en cours, lundi→dimanche) sur
créneaux **publiés** uniquement. Visibilité : étudiant → sa classe ; enseignant → ses séances (titulaire ou remplaçant) ;
Direction/Scolarité → tout. Le détail d'une séance hors périmètre → 403.

#### 5.3.6 Charge des enseignants (CU32)
Par enseignant : UE dont il est titulaire, volume horaire prévu, heures hebdomadaires **publiées** et
**provisoires** (brouillon), créneaux. Filtrable par semestre et département.

---

### 5.4 Pointage (`pointage/`) - CU6, 16, 17, 18, 19, 20, 23, 28

#### 5.4.1 Démarrage (CU23)
- Acteur : enseignant titulaire ou remplaçant de la séance (sinon 403).
- **RG-PTG-1** La séance doit être `prevue` ; démarrage autorisé de **30 minutes avant** l'heure de début jusqu'à l'heure
  de fin (exclue) - sinon `INVALIDE` « Trop tôt pour démarrer ».
- **RG-PTG-2** Le serveur fixe `horodatageDemarrage`, passe la séance `en_cours` et génère un **secret de séance**
  aléatoire.
- Réponse : QR courant, secret de séance, nombre de présents et d'inscrits, heure de fin.

#### 5.4.2 QR dynamique (CU18)
- Contenu : `CIRAS|{seanceId}|{tranche}:{hmac}` ; `hmac` = HMAC-SHA256(secret, séance, tranche).
- **RG-QR-1** Tranche = partie entière de (instant ÷ 30 s) : deux appareils indépendants calculent la même tranche, sans
  coordination serveur. Aucune écriture en base à chaque rotation.
- **RG-QR-2** Validité : la fenêtre [tranche, tranche + 30 s) doit recouper la fenêtre officielle de la séance
  [démarrage − 2 s de grâce ; heure de fin prévue + 5 min de grâce d'horloge]. **Elle ne dépend jamais du moment de la
  vérification**, d'où la validité des scans différés.
- `GET /seances/:id/qr` : renvoie le QR courant (et le secret) au titulaire/remplaçant d'une séance `en_cours`.

#### 5.4.3 Scan par l'étudiant en ligne (CU17)
Entrées : contenu du QR, latitude, longitude, précision (facultative), identifiant de l'appareil. Contrôles, **dans l'ordre** :
| # | Contrôle | Erreur |
|---|---|---|
| 1 | Format du QR | `QR_INVALIDE` (400) |
| 2 | Séance existante et `en_cours` | `SEANCE_NON_EN_COURS` (400) |
| 3 | Étudiant inscrit (actif/redoublant) dans la classe de la séance | `AUTRE_CLASSE` (403) |
| 4 | HMAC valide et QR dans la fenêtre | `QR_EXPIRE` (400) |
| 5 | Position fournie | `POSITION_REQUISE` (400) |
| 6 | Position dans le périmètre du campus | `HORS_PERIMETRE` (403) |
| 7 | Appareil conforme (voir RG-APP) | `APPAREIL_NON_RECONNU` (403) / `APPAREIL_DEJA_UTILISE` (409) |

- **RG-GEO-1** Distance de Haversine entre la position et le centre du campus ; la **précision GPS** déclarée est
  soustraite à la distance, **plafonnée à 100 m**, pour ne pas pénaliser un GPS imprécis sans permettre de tricher en
  gonflant la précision. Hors rayon → refus.
- **RG-GEO-2** Variables : centre (`CIRAS_CAMPUS_LAT/LNG`), rayon (déf. 300 m), coupe-circuit `CIRAS_GEOFENCE=off` ;
  non configuré = toujours accepté. Valeurs actuelles de test : centre approximatif de Brazzaville, rayon 25 km.
- **RG-APP-1** Le premier scan **épingle** l'appareil au compte. Ensuite, tout autre appareil est refusé.
- **RG-APP-2** Un même appareil ne peut être épinglé à **deux comptes étudiants** : garantie par un index unique partiel
  en base (violation → `APPAREIL_DEJA_UTILISE`).
- **RG-APP-3** Le changement d'appareil passe par la Scolarité (réinitialisation). La règle ne s'applique **jamais** aux enseignants.
- **RG-PRS-1** Résultat : présence `present`, mode `automatique`, avec traçabilité (appareil, latitude, longitude,
  précision, horodatage client). **Idempotent** : un second scan sur une présence déjà `present` ne réécrit rien (`deja = true`).
  Un scan valide remplace un éventuel `absent`.

#### 5.4.4 Mode hors ligne (CU17/18)
**Enseignant** : le secret est reçu au démarrage et à chaque lecture du QR ; il est mis en cache localement. Si le réseau
tombe, l'application continue de générer le QR **localement** jusqu'à l'heure de fin + 5 min de grâce.

**Étudiant** : sans réseau, le scan est gardé sur le téléphone avec la position GPS et l'heure réelle. Au retour du
réseau, `POST /pointage/scan-differe` envoie un lot (1 à 50 scans, chacun avec `idLocal`, `horodatageScan` ISO 8601).
- **RG-DIF-1** Le lot est rejoué **dans l'ordre chronologique du scan** (pas de la réception) pour que l'épinglage
  d'appareil se comporte comme en ligne.
- **RG-DIF-2** Mêmes contrôles qu'en ligne, **sauf** : la séance peut être `en_cours` **ou `effectuee`** (clôturée
  automatiquement entre-temps) du moment qu'elle a été démarrée.
- **RG-DIF-3** Chaque scan est traité indépendamment : réponse par scan `{idLocal, ok, code?, deja?}` ; un échec n'affecte pas
  les autres. Mode de validation enregistré : `automatique_differe`.
- Un scan fait à 9 h 05 reste valable envoyé à 18 h.

#### 5.4.5 Feuille d'appel (CU20)
`GET /seances/:id/appel` : tous les inscrits de la classe (actif/redoublant, année du semestre) triés par nom, avec
statut, mode, « sans téléphone », heure et état du justificatif ; nul si non pointé.

#### 5.4.6 Saisie manuelle de secours (CU6)
- **RG-MAN-1** Autorisée pendant la séance, ou jusqu'à **24 h après sa clôture**, jamais après.
- **RG-MAN-2** Une ligne à la fois : étudiant + statut `present` | `absent` (jamais `absent_justifie`) + option
  `sansTelephone` (uniquement avec `present` ; effacée si requalifié absent).
- **RG-MAN-3** L'étudiant doit être inscrit dans la classe.
- **RG-MAN-4** Une absence `absent_justifie` (régularisée par la Scolarité) **ne peut plus être modifiée**.
- **RG-MAN-5** Mode `manuel`. Un passage à `absent` remet `parentNotifie` à faux et déclenche la logique de
  notification des parents (5.8.2).

#### 5.4.7 Clôture (CU19, CU28)
- Manuelle (enseignant) ou **automatique** à l'heure de fin **prévue** (déterministe, indépendante de l'heure du tick).
- **RG-CLO-1** La séance doit être `en_cours`.
- **RG-CLO-2** Tout inscrit sans ligne de présence reçoit un `absent` (mode `automatique`), et ses parents sont notifiés.
- **RG-CLO-3** Passage à `effectuee`, `horodatageCloture` fixé.
- **RG-CLO-4** Une clôture automatique génère une notification d'avertissement à l'enseignant pendant 7 jours
  (« vérifiez les absences »).

#### 5.4.8 Mes présences (CU3)
L'étudiant liste ses présences (plus récentes d'abord) avec séance enrichie, statut, mode, motif et état du justificatif,
chemin du fichier.

---

### 5.5 Justificatifs d'absence (`pointage/`) - CU4, CU14

**Dépôt (étudiant)** - `POST /presences/:id/justificatif` (multipart : fichier + motif ≤ 500 car. facultatif).
- RG-JUS-1 Seule **sa propre** absence (403 sinon), de statut `absent`.
- RG-JUS-2 **Un seul justificatif par absence** : s'il y en a déjà un (en attente, validé **ou refusé**), toute
  nouvelle tentative est refusée. Un refus est donc définitif.
- RG-JUS-3 Taille ≤ **5 Mo** ; types autorisés : PDF, JPEG, PNG, WebP.
- RG-JUS-4 Le **type réel** est détecté par les octets magiques du contenu et doit correspondre au type déclaré
  (le `Content-Type` seul n'est jamais cru).
- RG-JUS-5 Le fichier est stocké chiffré sous `justificatifs/{presenceId}-{horodatage}.{ext}`, le motif chiffré en base.

**Traitement (Scolarité)**
- `GET /justificatifs?statut=en_attente|valide|refuse|tous` (déf. en attente) : étudiant, classe, séance, UE, motif,
  fichier ; les `en_attente` d'abord, puis par date décroissante.
- `POST /presences/:id/decision` `{decision: valide|refuse}`.
- RG-JUS-6 Seul un justificatif `en_attente` peut être décidé (« déjà traité » sinon).
- RG-JUS-7 `valide` → la présence passe à `absent_justifie` ; `refuse` → reste `absent`. Date de décision enregistrée.
- RG-JUS-8 Pas de SMS à la décision : l'étudiant est notifié dans l'application (7 jours) ; les parents avaient déjà
  été alertés au moment de l'absence.

**Lecture du fichier** - `GET /fichiers/justificatifs/:presenceId` : propriétaire de l'absence ou Scolarité uniquement ;
en-têtes `nosniff` et `no-store`.

---

### 5.6 Suivi pédagogique (`suivi/`) - CU5, 7, 8, 30, 33

#### 5.6.1 Fiche de cours (CU5)
- Acteur : étudiant **délégué ou sous-délégué** de la classe de la séance, pour l'année courante.
- RG-FICHE-1 Le rédacteur doit être inscrit dans la classe de la séance **et** détenir un mandat → sinon 403.
- RG-FICHE-2 La séance doit être `en_cours` ou `effectuee`.
- RG-FICHE-3 Contenu traité obligatoire ; remarques ; **au moins un chapitre**, tous de l'UE de la séance.
- RG-FICHE-4 Une fiche par séance. Le **signataire** est fixé à la création : le remplaçant s'il y en a un, sinon le titulaire.
- RG-FICHE-5 Toute (re)soumission remet la fiche `en_attente`, efface motif de contestation, signature et empreinte.
- RG-FICHE-6 Une fiche **signée** n'est plus modifiable.
- `GET /delegue/seances` : séances de la classe `en_cours` ou `effectuee`, plus récentes d'abord (vide si pas de mandat).
- `GET /seances/:id/fiche` : Direction, enseignant de la séance, ou étudiant (null s'il n'y a pas de fiche).

#### 5.6.2 Signature et contestation (CU7)
- Acteur : le signataire désigné.
- **Signature manuscrite** : tracé vectoriel dans un cadre 1000 × 400, liste de traits, chaque trait = suite plate
  x1,y1,x2,y2…
- RG-SIG-1 Contrôles : non vide ; ≤ 40 traits ; ≤ 4 000 points ; tout point dans le cadre ; longueur cumulée ≥ 200 ;
  étendue ≥ 90 (un point ou un trait minuscule n'est pas une signature). Coordonnées arrondies avant stockage.
- RG-SIG-2 **Empreinte** SHA-256 liant la signature au contenu exact (id fiche, séance, signataire, contenu, remarques,
  chapitres triés, date, tracé) : toute modification ultérieure est détectable. Une **référence lisible** (12 premiers
  caractères hexadécimaux, ex. `3FA9-12C0-B7D4`) est affichée.
- RG-SIG-3 Une fiche déjà signée ne peut être resignée.
- **Contestation** : possible uniquement sur une fiche `en_attente`, motif obligatoire ≤ 1 000 car. (chiffré) →
  `conteste`. Le délégué est notifié, corrige et resoumet (RG-FICHE-5).
- Seule une fiche **signée** compte comme cours effectivement traité.

#### 5.6.3 Cahier de texte (CU30)
Pour la classe courante de l'étudiant : séances `effectuee` de l'année, filtrables (UE, période), plus récentes d'abord.
RG-CAH-1 Seul le contenu **validé par l'enseignant** est diffusé : une séance dont la fiche est `en_attente` ou
`conteste` n'apparaît pas ; une séance **sans fiche** apparaît avec fiche nulle.

#### 5.6.4 Progression d'une UE (CU8)
Calcul (jamais saisi) pour une UE, éventuellement restreinte à une classe/période :
- **Feuilles** : chapitres terminaux du programme, dans l'ordre.
- **Statut d'une feuille** : `non_commence` si aucune fiche **signée** ne la référence ; sinon `termine` si une feuille
  plus avancée a été traitée **ou** s'il ne reste plus aucune séance à venir pour l'UE dans le périmètre ; sinon `en_cours`.
- **Statut d'un chapitre parent** : `termine` si tous ses enfants le sont ; `en_cours` si au moins un enfant a démarré ;
  sinon `non_commence`.
- **Taux d'avancement (%)** = ( feuilles terminées + 0,5 × feuilles en cours ) ÷ nombre de feuilles × 100, arrondi.
- Indicateurs complémentaires : séances effectuées, **heures effectuées** (somme des durées), fiches signées / en attente /
  contestées, **séances non documentées** (effectuées sans fiche).
- Accès : enseignant qui assure l'UE (titulaire ou ayant enseigné une séance) ou Direction ; sinon 403 « Vous n'assurez pas cette UE ».
- `GET /enseignant/ues` : UE assurées, titulaire ou non, classes concernées.

#### 5.6.5 Avancement (Direction, CU33)
Pour chaque couple (classe, UE) ayant des créneaux publiés (filtrable par département, classe, UE, période) : classe,
UE, enseignant, taux, heures effectuées, chapitres non traités / total, séances effectuées, séances sans fiche, fiches en
attente, fiches contestées. **Détail** : progression de l'UE pour la classe + toutes les séances effectuées avec leur fiche.

#### 5.6.6 Retard de programme (CU33)
- Calculé côté interface (`web/lib/progression.ts`) à chaque consultation, à partir de l'avancement renvoyé par l'API.
- **Part horaire** = min(100, heures effectuées ÷ volume horaire × 100). **Écart** = part horaire − taux d'avancement (arrondi).
- RG-RET-1 **Retard** si écart ≥ **15 points** ; il est alors affiché « en retard de X points ». Sinon 0.
- RG-RET-2 Une UE sans heure effectuée ou sans volume horaire n'est jamais en retard (début de semestre normal).
- RG-RET-3 Le retard est un **signal** : aucune alerte automatique, aucune sanction ; la suite se traite hors système.

---

### 5.7 Restitution (`restitution/`) - CU22, CU27, CU29

#### 5.7.1 Tableau de bord des présences (Direction, Scolarité)
Filtres : période (déf. du début du semestre courant, sinon 30 jours, jusqu'à aujourd'hui), classe, UE. Calculé sur les
séances **effectuées** :
- séances effectuées, présences, absences, **absences non justifiées**, justificatifs en attente ;
- **taux de présence** global = présents ÷ total (100 % si aucun) ;
- tendance hebdomadaire, répartition par classe et par UE (UE triées par taux croissant), **8 étudiants** les plus absents.

#### 5.7.2 Assiduité des cours (enseignant, CU27)
Grille nominative étudiants × séances effectuées par l'enseignant (titulaire ou remplaçant) : statut, mode, « sans
téléphone », justificatif, taux par étudiant. Mêmes filtres.

#### 5.7.3 Export CSV (CU29)
`GET /export?etat=…` ; états : `tableau-de-bord` (Scolarité, Direction), `assiduite-cours` (enseignant),
`progression` (enseignant, Direction ; `ueId` requis), `avancement` (Direction).
- RG-EXP-1 Le rôle est contrôlé **par état** (403 sinon) ; état inconnu → 400.
- RG-EXP-2 Le `Content-Type: text/csv` n'est posé qu'en cas de succès (le client peut lire le JSON d'erreur en cas d'échec).
- Nom : `{état}-{AAAA-MM-JJ}.csv`.

#### 5.7.4 Notifications (CU22)
Calculées à chaque appel, propres à chaque rôle porté (cumulables) ; chaque entrée = ton (`warning`, `danger`, `accent`),
texte, lien.
| Rôle | Notification |
|---|---|
| Scolarité | N justificatifs en attente |
| Direction | N créneaux au brouillon non publiés ; N UE sans titulaire |
| Enseignant | Séance en cours ; N fiches à signer ; séance clôturée automatiquement (7 derniers jours) |
| Étudiant | (si délégué) N fiches contestées à corriger ; justificatif validé/refusé (7 derniers jours) |

---

### 5.8 SMS et notifications aux parents (`auth/services/sms`) - CU16, 21, 26, 34

#### 5.8.1 Passerelle
- Objets : `absence`, `regularisation`, `mot_de_passe_temporaire`, `code_verification`, `compte`, `changement_telephone`.
- Fournisseurs : Africa's Talking (actuel, bac à sable) ou Twilio ; sans fournisseur : état `simule` (journalisé, jamais envoyé).
- RG-SMS-1 **Liste blanche** `CIRAS_SMS_DESTINATAIRES_AUTORISES` (actuellement `+242`) : un numéro hors liste est `bloque`
  (filet de sécurité de démonstration).
- RG-SMS-2 Premier essai synchrone, puis **file persistante** drainée toutes les 5 s : jusqu'à **4 tentatives**, reprises
  à 30 s, 2 min, 10 min ; échec définitif au-delà ou sur erreur non récupérable.
- RG-SMS-3 Délai maximal par appel fournisseur : 15 s.
- RG-SMS-4 Un échec **réel** lève `SMS_NON_ENVOYE` (502) ; les états sans effet (non configuré, simulé, bloqué) n'empêchent
  pas l'appelant de continuer.
- RG-SMS-5 Après un envoi terminal, seuls statut et métadonnées sont conservés ; destinataire et message sont chiffrés en base.

#### 5.8.2 Alertes d'absence aux parents (CU16/28)
Jamais un SMS par séance manquée :
1. **Première absence de l'étudiant dans la journée** → SMS immédiat à chaque parent, `parentNotifie = true`.
2. **Absences suivantes le même jour** → mises en attente (`parentNotifie = false`).
3. Dès qu'il ne reste **plus aucune séance** à venir ou en cours aujourd'hui pour la classe → **un seul récapitulatif**
   (« absent(e) à N séances aujourd'hui ») ; toutes les absences en attente du jour passent à `parentNotifie = true`.
4. Un échec d'envoi ne bloque jamais le pointage.

---

### 5.9 Planificateur (`scheduler/`) - CU28 (acteur « Système »)
Toutes les **5 secondes** : (1) clôture de toute séance `en_cours` dont l'heure de fin prévue est dépassée ;
(2) drainage de la file SMS. Une erreur sur une séance est journalisée sans interrompre les autres.

### 5.10 Stockage, santé, configuration
- **Stockage** : port abstrait ; adaptateurs disque local (dev/tests) et Supabase Storage (prod) ; contenu chiffré, type MIME
  réel empaqueté dans le contenu chiffré côté Supabase. En production sans configuration Supabase, un avertissement est
  journalisé au démarrage (le disque de Render est éphémère).
- **Santé** : `GET /health` → `{statut: "ok", base: "connectee"}` seulement si la connexion Postgres fonctionne.
- **Configuration** : variables validées au démarrage par un schéma Zod ; toute variable obligatoire manquante ou mal formée
  empêche le démarrage.

---

## 6. Interactions et liaisons entre modules

### 6.1 Matrice des dépendances
| Module source | Fournit | Module consommateur |
|---|---|---|
| Planification | Séances, créneaux, UE, chapitres, semestres, année courante | Pointage, Suivi, Restitution, Dossier (vues) |
| Dossier | Inscriptions (qui est dans quelle classe), bureaux de classe | Pointage (droit de scanner, absents à la clôture), Suivi (mandat de délégué, classe courante), Planification (visibilité étudiant) |
| Auth / Identity | Utilisateurs, rôles, appareil épinglé, sessions | Tous (authentification, autorisation), Pointage (appareil) |
| Pointage | Présences, justificatifs, statut des séances | Suivi (séance commencée), Restitution (taux, notifications, exports), Dossier (assiduité individuelle) |
| Suivi | Fiches signées, progression, avancement | Restitution (exports, notifications), Planification (verrouillage du programme via les séances) |
| SMS | Envoi, file, reprises | Auth (codes, mots de passe), Dossier (matricules), Pointage (parents) |
| Storage | Lecture/écriture de fichiers chiffrés | Pointage (justificatifs) |
| Scheduler | Déclenchement périodique | Pointage (clôture), SMS (drainage) |

### 6.2 Chaînes de bout en bout
1. **Du plan au pointage** : `emplois_du_temps` (brouillon) → publication → `seances` → démarrage (secret) → QR → `presences`.
2. **De l'inscription au droit de pointer** : `inscriptions` (actif/redoublant) → inscrit dans la classe → scan accepté / absent à la clôture.
3. **De l'absence au justificatif** : `presences.absent` → dépôt (fichier chiffré) → décision Scolarité → `absent_justifie` → notification étudiant → taux de présence.
4. **Du cours à l'avancement** : séance effectuée → fiche (délégué, mandat issu de `bureaux_de_classe`) → signature enseignant → cahier de texte + progression → avancement + retard.
5. **De l'absence à l'alerte parent** : absence → logique 1ʳᵉ absence du jour / récapitulatif → `envois_sms` → passerelle → statut.
6. **Du programme au verrou** : séance `en_cours`/`effectuee` → programme de l'UE figé → indicateurs stables.

### 6.3 Contrats transverses
- Les vues enrichies (séance, créneau) sont reconstruites **en un aller-retour** pour éviter les requêtes N+1.
- Les noms et prénoms étant chiffrés, tout tri ou recherche textuelle se fait en mémoire après déchiffrement.

---

## 7. Modèle de données : toutes les tables

Les identifiants sont des chaînes préfixées (`usr_`, `ses_`, `sea_`, `pre_`, `fic_`, `edt_`, `chp_`, `dep_`, `cls_`, `ue_`,
`sal_`, `ann_`, `sem_`, `cod_`…). 🔒 = chiffré au repos (AES-256-GCM).

### 7.1 Identité et accès
**`utilisateurs`** - héritage mono-table (discriminant : étudiant / enseignant / personnel)
| Champ | Type | Notes |
|---|---|---|
| id | texte, PK | |
| identifiant | texte, **unique** | matricule ou identifiant de connexion |
| nom 🔒, prenom 🔒 | texte | non déterministe |
| contact 🔒 | texte, nullable | déterministe (recherche d'unicité) ; nul si étudiant inscrit sans téléphone |
| statutCompte | enum | `en_attente_activation`, `actif`, `suspendu` |
| motDePasseHash | texte, nullable | argon2id |
| motDePasseAChanger | booléen | bloque tout sauf le changement |
| echecsConnexion, derniereTentativeConnexionEchouee, connexionBloqueeJusqua | entier, date, date | verrouillage progressif |
| identifiantAppareil, appareilDecrit | texte, nullable | appareil de pointage (index unique partiel sur les étudiants) |
| activeLe, dernierAcces, creeLe | dates | traçabilité |
| *Étudiant* : matricule, dateNaissance 🔒 | | |
| *Enseignant* : matricule, specialite, roleAdministratif (nullable) | | |
| *Personnel* : fonction | enum | « Direction », « Gestionnaire de scolarité » |

**`parents`** : id, nom 🔒, prenom 🔒, contact 🔒 (déterministe), lienFiliation. **`parents_etudiants`** : etudiant_id, parent_id (N–N).
**`sessions`** : id, tokenHash (**unique**), utilisateurId → utilisateurs (cascade), client (`web`/`mobile`), creeLe, expiresAt.
**`codes_verification`** : id, objet (`reinitialisation`/`telephone`), utilisateurId → utilisateurs (cascade), codeHash, nouveauContact 🔒, creeLe, expireA, utilise, tentatives.
**`envois_sms`** : id, date, destinataire 🔒, message 🔒, objet, etudiantId, statut, tentatives, prochaineTentative, envoyeLe, idExterne, erreur.
**`sequences`** : key, value - compteurs atomiques (matricules).

### 7.2 Structure académique
**`annees_academiques`** : id, libelle, dateDebut, dateFin.
**`semestres`** : id, anneeId → annees (cascade), libelle, dateDebut, dateFin.
**`departements`** : id, nom, code (**unique**).
**`classes`** : id, nom, filiere, niveau (L1…D3), departementId → departements (restrict).
**`salles`** : id, nom, capacite, batiment.
**`ues`** : id, nom, code (**unique**), volumeHoraire, departementId → departements (restrict), titulaireId → utilisateurs/enseignant (set null).
**`chapitres`** : id, ueId → ues (cascade), parentId → chapitres (cascade), titre, objectifPedagogique, ordre.

### 7.3 Dossier
**`inscriptions`** : id, etudiantId, classeId, anneeId (tous restrict), dateInscription, statut (`actif`, `redoublant`, `transfere`, `abandonne`) ; index (étudiant, année).
**`bureaux_de_classe`** : id, classeId, anneeId, etudiantId (restrict), role (`delegue`, `sous_delegue`), dateElection ; index (classe, année, rôle).

### 7.4 Planning
**`emplois_du_temps`** : id, jour, heureDebut, heureFin, statut (`brouillon`/`publie`), ueId, enseignantId, classeId, salleId (restrict), semestreId (cascade) ; index (semestre, jour).
**`seances`** : id, emploiDuTempsId (restrict), date, heureDebut, heureFin, statut, horodatageDemarrage, horodatageCloture, secretSeance, remplacantId (set null), salleId (set null), reportDeId → seances (set null) ; **unique (emploiDuTempsId, date)**.

### 7.5 Pointage
**`presences`** : id, seanceId, etudiantId (restrict), statut, heureValidation, modeValidation (`automatique`, `manuel`, `automatique_differe`), sansTelephone, parentNotifie, motifJustificatif 🔒, fichierJustificatif, dateValidationJustificatif, statutValidationJustificatif (`en_attente`, `valide`, `refuse`), identifiantAppareilPointage, latPointage, lngPointage, precisionPointage, horodatageScanClient ; **unique (seanceId, etudiantId)**.

### 7.6 Suivi
**`fiches_de_cours`** : id, seanceId, redacteurId → étudiant, signataireId → enseignant, contenuTraite, dateSaisie, remarques, dateSignature, statutSignature (`en_attente`, `signe`, `conteste`), motifContestation 🔒, signature (JSONB, tracé), empreinteSignature.
**`fiches_chapitres`** : fiche_id → fiches_de_cours, chapitre_id → chapitres (N–N).

### 7.7 Technique
**`migrations`** : historique TypeORM (12 migrations au 19/10/2026).

### 7.8 Ce qui n'est **pas** stocké
Notifications, taux d'avancement, retards, tableaux de bord, statut « en exercice » d'un délégué, présence « manquante » avant clôture.

### 7.9 Relations principales
```
annees_academiques 1─N semestres 1─N emplois_du_temps 1─N seances 1─N presences N─1 utilisateurs(étudiant)
departements 1─N classes 1─N inscriptions N─1 utilisateurs(étudiant)      classes 1─N bureaux_de_classe
departements 1─N ues 1─N chapitres (arbre)      ues 1─N emplois_du_temps N─1 (enseignant, classe, salle)
seances 1─1 fiches_de_cours N─N chapitres      seances N─1 seances (report)      seances N─1 enseignant (remplaçant)
utilisateurs 1─N sessions / codes_verification      étudiants N─N parents
```

---

## 8. Fonctionnement détaillé de chaque rôle

### 8.1 Direction (web)
**Écrans** : Tableau de bord, Structure (départements, classes, salles, années, semestres), UE (et programmes), Enseignants (comptes, charge), Emploi du temps, Séances, Avancement.

| Fonction | Détail | Règles / erreurs |
|---|---|---|
| Construire la structure | CRUD départements, classes, salles, années, semestres | suppression bloquée 409 si référencé |
| Définir UE et programme | UE + titulaire ; chapitres/sous-chapitres ordonnés | programme **figé** dès la première séance en cours/effectuée |
| Créer un enseignant | nom, prénom, contact, spécialité, rôle administratif | SMS du mot de passe temporaire, annulation si échec |
| Bâtir l'emploi du temps | créneaux en brouillon | conflits enseignant/salle/classe → 409 |
| Publier le semestre | génère les séances | idempotent |
| Gérer les imprévus | annuler, reporter, changer de salle, remplaçant | uniquement séances `prevue`/`en_cours` selon l'action |
| Piloter | tableau de bord des présences, avancement UE × classe, détail, retards (≥ 15 pts) | lecture seule ; exports CSV |
| Consulter la charge | heures hebdo publiées/provisoires par enseignant | |
| Notifications | créneaux au brouillon, UE sans titulaire | |

**Interactions** : fournit à la Scolarité les classes/années où inscrire ; fournit aux enseignants leurs UE et séances ; lit les fiches signées ; ne pointe, ne signe et ne rédige rien.

### 8.2 Scolarité (web)
**Écrans** : Tableau de bord, Étudiants (liste, dossier), Comptes, Bureaux, Justificatifs, Import.

| Fonction | Détail |
|---|---|
| Inscrire un étudiant | saisie unitaire ou **import CSV** (aperçu puis import), matricule, SMS |
| Compléter un dossier | téléphone avant activation, ajout de parents |
| Gérer les comptes | suspendre, réactiver, annuler une activation, réinitialiser l'appareil |
| Gérer les inscriptions | statut `actif`/`redoublant`/`transfere`/`abandonne` |
| Élire les délégués | délégué / sous-délégué par classe et année |
| Traiter les justificatifs | consulter le fichier, valider ou refuser (définitif) |
| Suivre | tableau de bord des présences, assiduité individuelle, exports CSV |
| Notifications | N justificatifs en attente |

**Interactions** : ses inscriptions conditionnent ce que voient et peuvent pointer les étudiants ; ses mandats ouvrent le
droit de rédaction des fiches ; ses décisions de justificatif changent les statuts lus par l'enseignant (verrouillés) et la Direction.

### 8.3 Enseignant (mobile + web)
**Écrans mobile** : Accueil, Séances, Appel (QR), Emploi du temps, Fiches, Profil, Progression, Assiduité. **Web** : Séances, Emploi du temps, Fiches, Progression, Assiduité.

| Fonction | Détail |
|---|---|
| Consulter | emploi du temps et séances (titulaire ou remplaçant) |
| Démarrer | dès T − 30 min ; reçoit QR + secret |
| Faire l'appel | QR qui change toutes les 30 s ; suivi en direct présents/manquants ; fonctionne **hors ligne** |
| Corriger à la main | présent/absent, « sans téléphone » ; jusqu'à 24 h après clôture ; absence justifiée intouchable |
| Clôturer | manuel ou auto à l'heure de fin ; absents matérialisés |
| Signer / contester | tracé au doigt ou stylet ; contestation avec motif |
| Suivre | progression de ses UE, assiduité de ses cours, exports CSV |
| Notifications | séance en cours, fiches à signer, clôture automatique à vérifier |

**Interactions** : reçoit son planning de la Direction ; ses démarrages/clôtures alimentent les présences vues par
étudiants, Scolarité et Direction ; ses signatures alimentent cahier de texte, avancement et retards ; il ne voit que ses UE.

### 8.4 Étudiant (mobile + web)
**Écrans mobile** : Accueil, Scanner, Emploi du temps, Présences, Profil, Justifier, Cahier de texte, Fiches de cours, Notifications. **Web** : Emploi du temps, Présences, Cahier de texte, Fiches de cours.

| Fonction | Détail |
|---|---|
| Activer son compte | matricule + mot de passe + appareil ; sans SMS |
| Se connecter / mot de passe | changement, oubli par SMS, changement de téléphone par SMS |
| Pointer | scanner le QR (7 contrôles) ; scan différé hors ligne |
| Justifier | PDF/image ≤ 5 Mo sur une absence non justifiée, une seule fois |
| Consulter | emploi du temps (sa classe), présences/absences, cahier de texte (fiches signées), notifications |

**Interactions** : dépend de son inscription (Scolarité) et du planning (Direction) ; le QR vient de l'enseignant ; ses
justificatifs vont à la Scolarité ; son appareil est épinglé dès le premier scan/l'activation.

### 8.5 Délégué / sous-délégué
Tout ce que fait un étudiant, plus : liste des séances commencées/effectuées de sa classe ; rédaction de la fiche (contenu,
chapitres de l'UE, remarques) ; correction et nouvelle soumission d'une fiche contestée (jamais d'une fiche signée) ;
notification des contestations. Mandat attribué par la Scolarité, par classe et par année, le plus récent faisant foi.

### 8.6 Système (planificateur)
Clôture automatique à l'heure de fin prévue ; drainage et reprise de la file SMS ; aucune autre action autonome.

---

## 9. Catalogue des routes de l'API

`Public` = sans authentification. Sans rôle indiqué = tout utilisateur authentifié.

| Module | Routes (rôle) |
|---|---|
| **Auth** | `POST /auth/connexion` (public, 20/min) · `POST /auth/deconnexion` · `GET /auth/moi` · `POST /auth/activation` (public, 10/min) · `POST /auth/mot-de-passe` · `POST /auth/mot-de-passe-oublie` (public, 5/min) · `POST /auth/mot-de-passe-oublie/confirmation` (public, 10/min) · `POST /auth/telephone` · `POST /auth/telephone/confirmation` |
| **Comptes** | `POST /enseignants` (direction) · `GET /comptes-etudiants` · `POST /comptes-etudiants/:id/suspension` · `/reactivation` · `/annulation-activation` · `/reinitialisation-appareil` (scolarité) |
| **Dossier** | `GET/POST /etudiants` · `GET /etudiants/:id` · `PATCH /etudiants/:id/telephone` · `POST /etudiants/:id/parents` · `GET /etudiants/:id/assiduite` · `GET/POST /bureaux` · `POST /inscriptions` · `PATCH /inscriptions/:id` · `POST /inscriptions/import/apercu` · `POST /inscriptions/import` (scolarité) |
| **Structure** (direction) | `POST/PATCH/DELETE` sur `/departements`, `/classes`, `/ues`, `/chapitres` (+ `POST /chapitres/:id/deplacement`), `/salles`, `/annees`, `/semestres` |
| **Planification** | `GET /referentiel` · `GET /creneaux` · `POST/PATCH/DELETE /creneaux` (direction) · `GET /seances`, `GET /seances/:id` · `POST /seances/:id/annulation` · `/report` · `/salle` · `/remplacant`, `GET /seances/:id/remplacants` (direction) · `POST /semestres/:id/publication` (direction) · `GET /enseignants/charge` (direction) |
| **Pointage** | `POST /seances/:id/demarrage` · `GET /seances/:id/qr` · `GET /seances/:id/appel` · `POST /seances/:id/presences` · `POST /seances/:id/cloture` (enseignant) · `POST /pointage/scan` · `POST /pointage/scan-differe` (étudiant) |
| **Justificatifs** | `GET /presences/moi` · `POST /presences/:id/justificatif` (étudiant) · `POST /presences/:id/decision` · `GET /justificatifs` (scolarité) · `GET /fichiers/justificatifs/:id` (propriétaire ou scolarité) |
| **Suivi** | `GET /delegue/seances` · `POST /seances/:id/fiche` (étudiant-délégué) · `GET /seances/:id/fiche` · `GET /fiches` · `POST /fiches/:id/signature` · `/contestation` · `GET /enseignant/ues` (enseignant) · `GET /progression` (enseignant, direction) · `GET /cahier-de-texte` (étudiant) · `GET /avancement`, `GET /avancement/detail` (direction) |
| **Restitution** | `GET /notifications` · `GET /tableau-de-bord` (scolarité, direction) · `GET /assiduite-cours` (enseignant) · `GET /export` (selon l'état) |
| **Santé** | `GET /health` (public) |

**Codes d'erreur** : `NON_AUTHENTIFIE` 401 · `MOT_DE_PASSE_A_CHANGER` 403 · `INTERDIT` 403 · `INTROUVABLE` 404 · `INVALIDE` 400 ·
`CONFLIT` 409 · `IDENTIFIANTS_INCORRECTS` 401 · `COMPTE_NON_ACTIVE` · `COMPTE_SUSPENDU` · `CLIENT_NON_AUTORISE` ·
`CODE_INVALIDE` · `SMS_NON_ENVOYE` 502 · `QR_INVALIDE` · `QR_EXPIRE` · `SEANCE_NON_EN_COURS` · `POSITION_REQUISE` ·
`HORS_PERIMETRE` · `APPAREIL_NON_RECONNU` · `APPAREIL_DEJA_UTILISE` · `AUTRE_CLASSE`.

---

## 10. Sécurité

| Domaine | Mesure |
|---|---|
| Authentification | Jetons de session opaques, hachés SHA-256 en base, 7 jours, invalidés au changement de mot de passe/suspension |
| Mots de passe | argon2id, politique ≥ 8 caractères avec lettre et chiffre |
| Force brute | Limitation de débit par IP (120/min par défaut, plus strict sur les routes sensibles) **et** verrouillage progressif par compte |
| Autorisation | Rôles dérivés, gardes globaux, contrôle fin dans les services (propriétaire, titulaire, mandat) |
| Entrées | Validation stricte (`whitelist`, `forbidNonWhitelisted`), type réel des fichiers par octets magiques |
| Transport / navigateur | Helmet, cookie httpOnly, CORS en liste blanche explicite (jamais de joker) |
| Chiffrement au repos | AES-256-GCM : identité, contact, date de naissance, parents, motifs, SMS, fichiers justificatifs |
| Clé de chiffrement | `CIRAS_CLE_CHIFFREMENT` : secret de premier ordre ; sa perte rend les données irrécupérables ; ne jamais la régénérer sans migration |
| Anti-fraude pointage | QR 30 s, appareil unique, géofencing, traçabilité de chaque scan |
| Intégrité des fiches | Empreinte SHA-256 de la signature liée au contenu |
| Énumération | Réponses génériques (connexion, mot de passe oublié) |
| Données de test | Jamais de test, seed ou migration contre la base de production sans confirmation explicite |

---

## 11. Exigences non fonctionnelles, qualité, exploitation

- **Disponibilité** : `GET /health` vérifie la base ; stockage de fichiers persistant obligatoire en production.
- **Performance** : vues reconstruites sans requêtes N+1 ; recherches sur champs chiffrés faites en mémoire (volumétrie visée : établissement unique, quelques milliers d'étudiants).
- **Robustesse** : opérations critiques transactionnelles (publication, report, import, création de créneau avec verrou consultatif, activation conditionnelle, consommation de code atomique).
- **Résilience réseau** : pointage hors ligne de bout en bout ; SMS en file avec reprises.
- **Internationalisation** : interface et messages en français ; dates locales sans conversion UTC (`YYYY-MM-DD` + `HH:MM` combinés en heure locale).
- **Tests** : unitaires (logique pure), intégration et e2e contre un Postgres jetable (`docker-compose.test.yml`, jamais Supabase), collection Postman de 75 routes chaînées ; CI : lint → unit → intégration → e2e.
- **Migrations** : 12 migrations versionnées ; `migration:run` sur `DIRECT_URL` (pooler session) ; les migrations de chiffrement rechiffrent les lignes existantes.
- **Exploitation** : seeds idempotents (`npm run seed` : 4 comptes de base, mot de passe démo `Demo2026!` ; `npm run seed:demo` : 25 étudiants, ~479 séances, ~1 260 présences, ~149 fiches).
- **Environnements** : développement (local), test (Postgres jetable), production (Render + Supabase). Variables obligatoires : `DATABASE_URL`, `DIRECT_URL`, `CIRAS_CLE_CHIFFREMENT`.

---

## 12. Scénarios de bout en bout

### S1 - Mise en place d'un semestre
1. La Direction crée l'année, le semestre, les départements, les classes, les salles.
2. Elle crée les enseignants (SMS de mot de passe temporaire), les UE et leurs chapitres.
3. Elle saisit les créneaux (brouillons) ; les conflits sont refusés.
4. Elle publie le semestre : les séances de chaque semaine sont créées.
5. La Scolarité importe la liste d'inscriptions (aperçu, import), remet les matricules, élit les délégués.
6. Chaque étudiant active son compte sur son téléphone avec son matricule.

### S2 - Une séance normale
1. T − 30 min : l'enseignant démarre ; le secret est généré.
2. Les étudiants scannent le QR : 7 contrôles, présence `automatique`.
3. Un étudiant sans téléphone est marqué présent « sans téléphone » à la main.
4. À l'heure de fin (ou avant), clôture : les non-pointés deviennent absents ; SMS aux parents selon RG-SMS/8.
5. Le délégué rédige la fiche ; l'enseignant la signe ; elle entre dans le cahier de texte et l'avancement.

### S3 - Coupure réseau pendant la séance
1. L'enseignant a démarré en ligne ; le réseau tombe ; son QR continue de s'afficher (calcul local).
2. Un étudiant scanne hors ligne ; le scan est mis en file avec GPS et heure.
3. À 18 h, le réseau revient : le scan est envoyé, accepté (séance clôturée mais démarrée), mode `automatique_differe`.

### S4 - Absence justifiée
1. L'étudiant absent dépose un certificat (PDF).
2. La Scolarité le valide : l'absence devient `absent_justifie`, définitive.
3. L'étudiant est notifié ; le taux de présence est recalculé.
4. S'il avait été refusé, il n'aurait plus pu redéposer.

### S5 - Fiche contestée
1. Le délégué soumet une fiche incomplète ; l'enseignant la conteste avec un motif.
2. Le délégué est notifié, corrige, resoumet : la fiche repart `en_attente`.
3. L'enseignant signe : empreinte et référence générées ; la fiche devient visible dans le cahier de texte.

### S6 - Imprévu de planning
1. La Direction constate une absence d'enseignant : elle liste les remplaçants possibles et en désigne un.
2. Le remplaçant démarre la séance, fait l'appel et signe la fiche.
3. Autre cas : report de la séance à une date libre avant la fin du semestre ; l'ancienne est `reportee`, la nouvelle liée.

### S7 - Téléphone perdu
1. L'étudiant prévient la Scolarité ; elle réinitialise l'appareil.
2. Au premier scan sur le nouveau téléphone, l'appareil est épinglé.
3. Si le nouveau téléphone est déjà épinglé à un autre étudiant : `APPAREIL_DEJA_UTILISE`.

### S8 - Activation frauduleuse
1. Un tiers active le compte avec un matricule deviné ; l'étudiant reçoit le SMS d'alerte.
2. La Scolarité annule l'activation ; l'étudiant se réactive depuis son propre téléphone.

---

## 13. Limites, hors périmètre, points d'attention

1. **Retard étudiant non géré** (binaire présent/absent).
2. **Calcul du retard de programme côté interface** : le serveur renvoie taux et heures, le seuil de 15 points est appliqué
   dans `web/lib/progression.ts`. Tout nouveau client doit le reproduire.
3. **Pas de création de compte Direction/Scolarité par l'interface** : script ou rôle administratif d'un enseignant.
4. **Refus de justificatif définitif** : aucune seconde chance prévue (à confirmer avec le métier).
5. **Motif de report non conservé** (paramètre accepté mais non stocké).
6. **Géofencing de test** : rayon de 25 km autour d'un centre approximatif ; à resserrer sur les coordonnées réelles du campus.
7. **SMS en bac à sable** : liste blanche `+242` et fournisseur de test ; à reconfigurer avant la production.
8. **Stockage des justificatifs** : en production, Supabase Storage doit être configuré (`SUPABASE_URL`, clé de service, bucket `justificatifs`) et correspondre au projet Supabase de la base.
9. **Test réel en mode avion** sur téléphone : non automatisable, restant à faire.
10. **Recherche sur noms** en mémoire : acceptable pour un établissement unique, à revoir au-delà de plusieurs dizaines de milliers de comptes.
11. **Dérive d'horloge** : tolérance de 5 min pour le QR hors ligne ; au-delà, un scan légitime peut être refusé (`QR_EXPIRE`).
