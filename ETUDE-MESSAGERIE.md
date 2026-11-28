# Étude — Messagerie interne CIRAS/eduKa

## Sommaire

---

## 1. Synthèse et recommandation

### 1.1 La demande
Ajouter à la plateforme une **messagerie interne** : un enseignant écrit à ses étudiants, la Scolarité écrit à un enseignant, la Direction écrit aux enseignants, etc. Cette étude mesure l'intérêt de la fonction, ce qu'elle implique pour le logiciel et pour la conception, et propose un plan de réalisation. Elle part de l'audit du **mémoire** (`Memoire_CIRAS_complet.docx`, version du 8 octobre 2026), qui reste le document de référence du projet.

### 1.2 Avis
L'idée est **bonne pour l'établissement** : elle prolonge directement la problématique du mémoire, qui demande d'« informer sans délai la Direction, la Scolarité et les parents ». Aujourd'hui, ces échanges passent par WhatsApp, le téléphone ou le bouche-à-oreille, hors de tout contrôle de l'établissement.

Mais elle est **hors du cœur du sujet**. Le mémoire définit la valeur du projet par quatre manques comblés (pointage anti-fraude, fonctionnement hors ligne, cahier de texte engageant l'enseignant, information immédiate des parents). La messagerie n'en fait pas partie : c'est un **confort**, pas un manque.

### 1.3 Bénéfices et risques
| Bénéfices | Risques |
|---|---|
| Un canal officiel, tracé et conservé, à la place des groupes WhatsApp | Usage abusif : harcèlement, messages hors horaires, sollicitations sans fin des enseignants |
| L'enseignant prévient sa classe d'un imprévu en un message | Responsabilité de l'établissement sur ce qui s'écrit |
| La Scolarité relance un étudiant (justificatif incomplet) ou un enseignant (fiche non signée, absence à vérifier) sans téléphoner | Nouvelles données personnelles sensibles à protéger et à conserver |
| Les échanges sont rattachés à leur objet : séance, justificatif, fiche | Charge de développement et de documentation réelle (voir section 13) |
| Pas de coût d'envoi : la messagerie ne passe pas par SMS | Sans notification push, un message peut rester non lu longtemps |

### 1.4 Recommandations
1. **Pour la soutenance** : ne pas intégrer la messagerie dans le corps du mémoire. Elle toucherait les chapitres 4, 5 et 6 et les annexes (environ 25 éléments, section 13), avec un risque d'incohérence juste avant la soutenance. L'ajouter en **perspective d'amélioration**, et garder cette étude en appui (annexe ou document séparé à présenter au jury si la question se pose).
2. **Pour le produit** : réaliser une **messagerie institutionnelle encadrée**, pas un « WhatsApp interne » :
   - chaque échange est rattaché à un **contexte** (classe, UE, séance, justificatif, fiche) ;
   - les droits d'écriture se **déduisent des relations déjà en base** : inscription, créneau, titulariat d'UE, mandat de délégué ;
   - la **séparation Direction / Scolarité** du mémoire s'applique aussi aux messages ;
   - **pas d'échange étudiant ↔ étudiant** ;
   - **rien ne s'efface** : un message se retire mais laisse une trace, et il peut être signalé.

### 1.5 Les deux options
| Option | Contenu | Effort documentaire | Recommandation |
|---|---|---|---|
| **A. Perspective** | Une ligne « Messagerie interne encadrée » dans les perspectives de la conclusion ; cette étude en annexe ou à part | Très faible : une phrase et éventuellement une annexe | **Avant la soutenance** |
| **B. Intégration complète** | Nouveau besoin, nouvelles règles, nouveaux cas, nouvelles classes, nouveau module, nouvelles tables, nouveaux diagrammes | Élevé : chapitres 4, 5, 6, annexes, documents de conception et cahiers des charges | **Après la soutenance**, au titre d'une itération I5 |

---

## 2. Audit de cohérence avec le mémoire

### 2.1 Ce que dit le mémoire, et ce que cela implique
| Élément du mémoire | État actuel | Conséquence pour la messagerie |
|---|---|---|
| Problématique (Introduction) | « Informer sans délai la Direction, la Scolarité et les parents » | La messagerie prolonge la problématique : argument favorable |
| Hypothèses (Introduction) | Smartphone chez la majorité ; hébergement distant ; pointage hors ligne | Inchangées. La messagerie n'a pas besoin du hors ligne en phase 1 : il faut le dire |
| Contraintes (1.1.6) | Délai du calendrier de L3 2025-2026 ; coût faible (Render, Vercel, Supabase) ; réseau instable ; données personnelles | Coût : aucun SMS par message. Données : messages chiffrés. Délai : risque principal avant la soutenance |
| Tableau comparatif (3.1.4) | 7 critères ; les logiciels de vie scolaire « informent les parents » | Ces logiciels offrent souvent une messagerie : on pourrait ajouter un critère « Communication interne » |
| Synthèse critique (3.1.5) | 4 manques couverts | La messagerie n'en fait pas partie : c'est un confort |
| Choix de la solution (3.2) | Séparation Direction (enseignement) / Scolarité (dossier de l'étudiant) | À appliquer aux messages : qui écrit à qui, sur quel sujet |
| Besoins fonctionnels (tableau 4.1) | BF1 à BF10 | Nouveau **BF11** |
| Besoins techniques (4.1.2) | Plateformes, hors ligne, sécurité, performance, fiabilité, maintenabilité, traçabilité | Ajouter : conservation des messages, modération, absence de temps réel en phase 1 |
| Règles de gestion (tableau 4.2) | RG1 à RG34 | Nouvelles règles à partir de **RG35** |
| Acteurs (tableau 4.3) | 9 acteurs ; le Parent est sans compte, destinataire des SMS | Le Parent ne peut pas utiliser la messagerie : pour lui, le canal reste le SMS |
| Cas d'utilisation (tableau 4.4) | 37 CU ; CU36 « Gérer son compte » (abstrait), CU37 « Consulter son profil » | Nouveaux cas à partir de **CU38** |
| Relations entre cas (4.2.4) | Inclusion, extension, généralisation uniquement (UML 2.5 strict) | Mêmes règles pour les nouveaux cas |
| Itérations (classification 4.2.5) | I1 Fondations, I2 Planification, I3 Pointage, I4 Suivi et restitution | Nouvelle itération **I5 Communication** |
| Traçabilité (4.2.10) | BF ↔ CU ↔ RG | Ajouter la ligne BF11 |
| Classes (5.2) | 21 classes (18 métier, 3 techniques), 31 associations, 3 vues partielles et une vue générale A3 | Nouvelle vue partielle « Communication » ; vue A3 à refaire |
| Couverture CRUD (tableau 5.1) | Une ligne par classe, toute absence de suppression est justifiée | 4 lignes de plus ; un message ne se supprime pas, il se retire |
| Modules du serveur (tableau 5.2) | 7 modules et l'ordonnanceur | 8ᵉ module `messagerie` |
| Modèle physique (6.2.2) | 16 types énumérés ; 12 migrations | 2 nouveaux types énumérés, 1 valeur ajoutée, **13ᵉ migration** |
| Interfaces (6.2.5) | Écrans web et mobile par espace | Un écran « Messages » dans chaque espace |
| Perspectives (Conclusion) | Mise en service, notifications push, PDF signés, notes, décrochage, qualité | La messagerie n'y figure pas ; le push mobile en est le prérequis naturel |
| Annexe A, dictionnaire des CU | 37 lignes, chaque cas relié à sa route | Ajout de CU38 à CU43 |
| Annexe B, matrice des droits | 19 actions sur 5 profils | Ajout des actions de messagerie |

### 2.2 Un écart entre les documents : l'ancien CU36
Le document `CIRAS_Cas_Utilisation_v2.docx` (version du 28 septembre) contient un cas **CU36 « Envoyer un message libre à un parent »** :
- acteur : Gestionnaire de scolarité ;
- objet : joindre un parent pour un motif que les notifications automatiques ne couvrent pas (convocation, dossier incomplet, information ponctuelle) ;
- un SMS de **300 caractères au plus**, dont le statut réel (envoyé, échec, passerelle non configurée) est rendu, jamais supposé ;
- refus si le parent n'est pas rattaché à l'étudiant.

Ce cas pose trois problèmes :
1. Il **n'existe pas dans le mémoire** du 8 octobre, où CU36 désigne « Gérer son compte ». Les deux documents se contredisent sur ce numéro.
2. Il **n'est pas codé** : aucune route ni aucun écran ne le réalisent.
3. Le document des cas v2 est donc en retard sur le mémoire.

**Proposition** : reprendre ce cas comme « canal parent » de la messagerie, sous un nouveau numéro (**CU43**, section 5), et corriger le document des cas v2 pour l'aligner sur le mémoire. Sinon, le retirer simplement du document v2. Dans les deux cas, la contradiction doit disparaître avant la soutenance.

### 2.3 Ce qui reste valable sans changement
- Les quatre hypothèses de pointage et toute la chaîne présence → justificatif → parent.
- Les règles RG1 à RG34 : aucune n'est contredite par la messagerie.
- Le choix d'une architecture en modules, chacun réalisant un groupe de cas.
- Le modèle de sécurité : rôles déduits, sessions opaques, chiffrement AES-256-GCM.

---

## 3. Le besoin

### 3.1 Besoin fonctionnel proposé
| Code | Besoin fonctionnel | Cas d'utilisation |
|---|---|---|
| BF11 | Communiquer au sein de l'établissement : messages entre enseignants, étudiants, Scolarité et Direction, rattachés à leur objet, et message libre aux parents par SMS | CU38 à CU43 |

### 3.2 Cas d'usage concrets
| # | Émetteur → destinataire | Exemple | Contexte rattaché |
|---|---|---|---|
| U1 | Enseignant → sa classe | « Le cours de jeudi commence à 10 h ; apportez le TP 3 » | Classe et UE |
| U2 | Enseignant ↔ un étudiant | « Tu étais absent mardi, passe me voir pour le contrôle » | Séance |
| U3 | Étudiant → son enseignant | Question sur un chapitre | UE |
| U4 | Scolarité → étudiant | « Votre justificatif est illisible, merci de le redéposer au bureau » | Justificatif |
| U5 | Scolarité ↔ enseignant | « Trois absences du 12 sont contestées, pouvez-vous vérifier ? » | Séance |
| U6 | Direction → enseignants | « Réunion pédagogique vendredi 15 h » | Aucun ou département |
| U7 | Direction ↔ enseignant | « L'UE Réseaux a 20 points de retard » | UE (avancement) |
| U8 | Délégué ↔ enseignant | Correction d'une fiche contestée | Fiche de cours |
| U9 | Scolarité → parent | Convocation, dossier incomplet (par SMS) | Dossier de l'étudiant |

### 3.3 Ce que la messagerie n'est pas
- Pas de discussion entre étudiants (les réseaux existants y suffisent, et l'établissement n'a pas à en répondre).
- Pas de groupe libre : une diffusion vise une classe ou un ensemble défini par l'établissement.
- Pas de canal vers les parents dans la plateforme : ils n'ont pas de compte (tableau 4.3 du mémoire).
- Pas de messagerie instantanée en temps réel en phase 1 (section 9).

---

## 4. Qui écrit à qui

### 4.1 Principe
Le droit d'écrire ne s'attribue pas à la main : il **se déduit des relations déjà présentes en base**, comme les rôles se déduisent du type de compte (RG1). La messagerie n'ajoute donc aucune table de droits.

| Relation existante | Ce qu'elle autorise |
|---|---|
| L'enseignant est titulaire d'un créneau publié (`emplois_du_temps.enseignantId`) ou remplaçant d'une séance (`seances.remplacantId`) | Écrire à la classe de ce créneau et à chacun de ses étudiants inscrits |
| L'étudiant est inscrit, actif ou redoublant (`inscriptions`) | Écrire aux enseignants de sa classe (option) et répondre à tout message reçu |
| L'étudiant détient un mandat (`bureaux_de_classe`) | Écrire aux enseignants de sa classe au sujet des fiches |
| Rôle `scolarite` | Écrire à tout étudiant et à tout enseignant pour un objet du dossier (justificatif, inscription, compte) ; message libre au parent par SMS |
| Rôle `direction` | Écrire à tout enseignant pour un objet de l'enseignement (planning, avancement, remplacement), et diffuser aux enseignants |

### 4.2 Matrice
| Émetteur ↓ / destinataire → | Étudiant | Sa classe | Enseignant | Scolarité | Direction | Parent (SMS) |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| **Étudiant** | non | non | réponse ; initiative en option | oui | non | non |
| **Délégué** | non | non | oui, ses enseignants | oui | non | non |
| **Enseignant** | ses étudiants | ses classes | oui | oui | oui | non |
| **Scolarité** | oui | oui | oui | — | oui | oui |
| **Direction** | non (passe par la Scolarité) | non | oui, et diffusion | oui | — | non |

Deux lignes appliquent directement la séparation du mémoire : la Direction n'écrit pas aux étudiants (leur dossier relève de la Scolarité), et seule la Scolarité joint les parents.

### 4.3 Point à trancher
**L'étudiant peut-il ouvrir une conversation avec un enseignant ?**
- Oui : plus utile, mais risque de sollicitations multiples.
- Non : l'étudiant ne fait que répondre ; plus simple à encadrer.
- **Proposition** : oui, mais limité aux enseignants de sa classe et à un nombre de nouvelles conversations par jour.

---

## 5. Cas d'utilisation proposés

### 5.1 Recensement (format du tableau 4.4)
| Code | Cas d'utilisation | Acteur principal | Priorité | Risque | Itér. |
|---|---|---|---|---|---|
| CU38 | Échanger un message (cas abstrait) | Utilisateur | Moyenne | Moyen | I5 |
| CU39 | Écrire à une classe | Enseignant, Direction, Gestionnaire de scolarité | Moyenne | Moyen | I5 |
| CU40 | Écrire à un interlocuteur | Utilisateur | Moyenne | Moyen | I5 |
| CU41 | Consulter sa messagerie | Utilisateur | Moyenne | Faible | I5 |
| CU42 | Signaler un message | Utilisateur | Basse | Faible | I5 |
| CU43 | Envoyer un message libre à un parent | Gestionnaire de scolarité | Basse | Moyen | I5 |

### 5.2 Relations (UML 2.5 strict, comme en 4.2.4)
- **Généralisation** : CU39 et CU40 spécialisent le cas abstrait CU38, dont ils héritent l'inclusion de CU1.
- **Inclusion** : CU38, CU41 et CU43 incluent CU1 (s'authentifier).
- **Extension** : CU42 étend CU41, au point d'extension « message reçu affiché ». La réponse dans une conversation ouverte relève de CU40, déclenché depuis CU41 par une note de flux, comme CU5 et CU7 dans le mémoire.
- **Distinction** : CU43 est distinct de CU16. Il est déclenché par une décision humaine, pas par un évènement système, et son contenu est libre, pas un gabarit. Il utilise le contact du parent enregistré par CU9.

### 5.3 Description textuelle — CU39 « Écrire à une classe »
| Rubrique | Description |
|---|---|
| Cas | CU39 : Écrire à une classe |
| Acteur principal | Enseignant (ses classes), Direction (diffusion aux enseignants), Gestionnaire de scolarité (toute classe) |
| Objectif | Prévenir d'un coup tous les étudiants inscrits d'une classe : imprévu, consigne, document à préparer. |
| Préconditions | L'acteur est authentifié (CU1) ; pour un enseignant, il assure au moins un créneau publié de cette classe, comme titulaire ou remplaçant. |
| Postconditions | Une conversation de diffusion est créée ; la liste des destinataires est figée à l'envoi d'après les inscriptions actives ; chaque destinataire voit un message non lu. |
| Scénario nominal | 1. L'acteur ouvre « Nouveau message » et choisit « À une classe ». / 2. Le système propose uniquement les classes que l'acteur peut joindre (RG35). / 3. L'acteur choisit la classe, éventuellement l'UE ou la séance concernée, et rédige son message. / 4. Le système vérifie les droits et la taille (RG36), chiffre le contenu (RG41) et enregistre le message. / 5. Les étudiants inscrits voient le message dans leur messagerie et un compteur de non-lus dans leurs notifications. |
| Scénarios alternatifs | A1. Un étudiant répond : la réponse est **privée**, adressée au seul émetteur, jamais à toute la classe (RG37). / A2. Une inscription est créée après l'envoi : le nouvel étudiant ne reçoit pas le message (RG37). |
| Exceptions | E1. Classe hors du périmètre de l'acteur : refus. / E2. Message vide ou trop long : refus. / E3. Trop d'envois rapprochés : refus temporaire (RG43). |
| Règles | RG35 à RG37, RG41, RG43 |

### 5.4 Description textuelle — CU43 « Envoyer un message libre à un parent »
| Rubrique | Description |
|---|---|
| Cas | CU43 : Envoyer un message libre à un parent |
| Acteur principal | Gestionnaire de scolarité, sur le site web |
| Objectif | Joindre un parent pour un motif que les notifications automatiques (CU16) ne couvrent pas : convocation, dossier incomplet, information ponctuelle. |
| Préconditions | Le gestionnaire est authentifié (CU1) ; le parent est rattaché à l'étudiant dont le dossier est ouvert. |
| Postconditions | Un SMS a été soumis à la passerelle ; son statut réel est rendu au gestionnaire et conservé dans l'historique du dossier (CU31). |
| Scénario nominal | 1. Le gestionnaire ouvre le dossier de l'étudiant et choisit un de ses parents. / 2. Il rédige un message de 300 caractères au plus. / 3. Le système vérifie le rattachement et la longueur, puis envoie le SMS par la file existante. / 4. Le système affiche le statut réel : envoyé, en attente de nouvelle tentative, échec ou passerelle non configurée. |
| Scénarios alternatifs | A1. Échec transitoire : le message reste dans la file, l'ordonnanceur le retente (RG23). |
| Exceptions | E1. Parent non rattaché à l'étudiant : refus. / E2. Message vide ou trop long : refus. / E3. Numéro hors de la liste autorisée en phase de test : statut « bloqué », jamais présenté comme envoyé. |
| Règles | RG23, RG42 |

---

## 6. Règles de gestion proposées (RG35 et suivantes)

| Code | Règle de gestion |
|---|---|
| RG35 | Le droit d'écrire se déduit des relations existantes : un enseignant n'écrit qu'aux classes et étudiants des créneaux publiés qu'il assure (titulaire ou remplaçant) ; la Scolarité écrit pour le dossier de l'étudiant ; la Direction écrit aux enseignants pour l'organisation de l'enseignement. |
| RG36 | Un message contient de 1 à 2 000 caractères. |
| RG37 | Une diffusion à une classe fige la liste de ses destinataires à l'envoi, d'après les inscriptions actives ou redoublantes ; une réponse à une diffusion est privée, adressée au seul émetteur. |
| RG38 | Aucun échange n'est possible entre deux étudiants. |
| RG39 | Un message ne se modifie pas ; son auteur peut le retirer dans les 15 minutes, et une mention « message retiré » remplace son contenu sans effacer la trace de l'envoi. |
| RG40 | Un message est « non lu » pour un participant tant que celui-ci n'a pas ouvert la conversation après sa date d'envoi. |
| RG41 | Le contenu des messages et les motifs de signalement sont chiffrés en base avec AES-256-GCM, comme les données de RG32. |
| RG42 | Un message libre à un parent compte au plus 300 caractères, ne vise qu'un parent rattaché à l'étudiant, et rend le statut réel de l'envoi. |
| RG43 | L'envoi est limité en fréquence par utilisateur ; un étudiant ouvre au plus un nombre fixé de nouvelles conversations par jour. |
| RG44 | Un message de la plateforme ne déclenche jamais de SMS ; seul CU43 utilise la passerelle SMS. |
| RG45 | Les conversations sont conservées pendant une durée fixée par l'établissement, puis archivées ; elles ne sont jamais supprimées pendant l'année académique en cours. |
| RG46 | Un message signalé reste visible de ses participants ; seul un membre de la Direction peut consulter une conversation signalée, et chaque consultation est tracée. |

---

## 7. Modèle de classes : vue partielle « Communication »

### 7.1 Nouvelles classes
| Classe | Attributs | Opérations |
|---|---|---|
| **Conversation** | id, type (direct, diffusion), contexteType (classe, ue, seance, presence, fiche, aucun), contexteId, creeLe, archiveeLe | creer, lister, consulter, archiver |
| **Participant** | id, role (emetteur, destinataire), dernierLuLe, sourdine | marquerLu, mettreEnSourdine |
| **Message** | id, contenu †, envoyeLe, retireLe | envoyer, lister, retirer |
| **Signalement** | id, motif †, statut (ouvert, traite), creeLe, traiteLe | signaler, traiter |

† : attribut chiffré au repos.

### 7.2 Associations
| Association | Multiplicités | Remarque |
|---|---|---|
| Conversation — Participant | 1 — 2..* | Composition : un participant n'existe pas hors de sa conversation |
| Participant — Utilisateur | * — 1 | Un utilisateur participe à plusieurs conversations |
| Conversation — Message | 1 — 1..* | Composition |
| Message — Utilisateur (auteur) | * — 1 | |
| Conversation — Utilisateur (créateur) | * — 1 | |
| Conversation — Classe | * — 0..1 | Diffusion à une classe |
| Message — Signalement | 1 — 0..* | |
| Signalement — Utilisateur (auteur, traitant) | * — 1, * — 0..1 | |

Le contexte (UE, séance, présence, fiche) est porté par le couple contexteType / contexteId, et non par une association par cible : cela évite cinq clés étrangères presque toujours nulles. La contrepartie est l'absence de contrainte référentielle sur le contexte, compensée par une vérification dans le service.

### 7.3 Couverture CRUD (format du tableau 5.1)
| Classe | Créer | Lire | Modifier | Supprimer |
|---|---|---|---|---|
| Conversation | creer | lister, consulter | archiver | non : trace de l'échange |
| Participant | à la création de la conversation | lister | marquerLu, sourdine | non |
| Message | envoyer | lister | non : un message ne se modifie pas | non : il se retire (RG39) |
| Signalement | signaler | lister | traiter | non : trace de modération |

### 7.4 Effet sur le modèle global
- 21 + 4 = **25 classes**, dont 22 métier et 3 techniques.
- Environ **8 associations** de plus (31 → 39).
- **2 nouveaux types énumérés** : `type_conversation`, `statut_signalement` ; la valeur `message_parent` s'ajoute à `objet_sms`.
- La vue générale A3 (figure 5.8) doit être redessinée ; une 4ᵉ vue partielle « Communication » s'ajoute aux figures 5.5 à 5.7.

---

## 8. Schéma relationnel et modèle physique

| Table | Colonnes | Contraintes et index |
|---|---|---|
| `conversations` | id, type, contexteType, contexteId, createurId, classeId, creeLe, archiveeLe | createurId → utilisateurs ; classeId → classes ; index (contexteType, contexteId) |
| `participants_conversation` | id, conversationId, utilisateurId, role, dernierLuLe, sourdine | unique (conversationId, utilisateurId) ; index utilisateurId |
| `messages` | id, conversationId, auteurId, contenu †, envoyeLe, retireLe | index (conversationId, envoyeLe) pour la pagination |
| `signalements` | id, messageId, auteurId, motif †, statut, creeLe, traiteParId, traiteLe | index statut |

- **13ᵉ migration** : 4 tables, 2 types énumérés, 1 valeur ajoutée à `objet_sms`.
- **Volume** : une diffusion à une classe de 40 étudiants crée 1 message et 41 participants, pas 40 copies du message.
- **Sauvegarde et rétention** : appliquer RG45 par archivage, jamais par suppression en cours d'année.

---

## 9. Architecture et contraintes techniques

### 9.1 Nouveau module du serveur
Un module Nest `messagerie/`, sur le modèle des modules existants : contrôleur avec `@Roles`, service, entités TypeORM, DTO validés, erreurs `DomainException`. Les droits fins sont vérifiés dans le service, comme le fait déjà `SeancesService.obtenirVue` pour les séances.

| Module | Cas d'utilisation | Dépend de |
|---|---|---|
| Messagerie | CU38 à CU43 | Identité, Dossier (inscriptions, parents, mandats), Planification (créneaux, séances), Passerelle SMS (CU43) |

### 9.2 Routes prévues
| Route | Rôle | Cas |
|---|---|---|
| `GET /conversations` | authentifié | CU41 |
| `POST /conversations` | authentifié, droits RG35 | CU39, CU40 |
| `GET /conversations/:id/messages` | participant | CU41 |
| `POST /conversations/:id/messages` | participant | CU40 |
| `POST /conversations/:id/lu` | participant | CU41 |
| `POST /messages/:id/retrait` | auteur | RG39 |
| `POST /messages/:id/signalement` | participant | CU42 |
| `GET /destinataires-possibles` | authentifié | CU39, CU40 |
| `POST /etudiants/:id/parents/:parentId/message` | scolarité | CU43 |

### 9.3 Contraintes techniques
| Contrainte | Constat | Réponse proposée |
|---|---|---|
| Temps réel | Le serveur n'a ni WebSocket ni notification push ; l'application mobile n'a pas `expo-notifications` | Phase 1 : rafraîchissement périodique, en réutilisant celui déjà présent dans `web/lib/client/api.ts`. Phase 2 : notifications push Expo, déjà prévues dans les perspectives du mémoire |
| Notifications | Le fil de notifications est calculé à chaque appel (`NotificationsService`) | Ajouter « N messages non lus » au fil de chaque rôle, sans nouvelle table |
| Chiffrement | Comme pour les noms, un contenu chiffré n'est pas cherchable en SQL | Pas de recherche plein texte en phase 1 ; filtre par contexte et par interlocuteur |
| Coût | Le fournisseur SMS n'est pas arrêté et son coût conditionne CU16 (document de déploiement) | RG44 : aucun SMS pour la messagerie interne ; seul CU43 en envoie |
| Hébergement | Une instance Render | Compatible avec un rafraîchissement toutes les 30 à 60 secondes ; le temps réel imposerait de revoir l'hébergement |
| Hors ligne | Le hors ligne ne concerne aujourd'hui que le pointage | Pas de messagerie hors ligne en phase 1 ; un brouillon local au plus |
| Pièces jointes | Le stockage chiffré et la vérification du type réel existent pour les justificatifs (`storage/`, `pointage/mime.ts`) | Réutilisables en phase 2, mêmes limites (PDF ou image, 5 Mo) |

### 9.4 Interfaces
| Espace | Web | Mobile |
|---|---|---|
| Étudiant | Messages : liste, conversation, réponse | Onglet Messages |
| Enseignant | Messages ; « Écrire à ma classe » depuis une séance | Onglet Messages ; bouton depuis l'appel |
| Scolarité | Messages ; « Écrire » depuis un dossier ou un justificatif ; « Message au parent » depuis le dossier | Aucun (profil web) |
| Direction | Messages ; diffusion aux enseignants ; signalements | Aucun (profil web) |

---

## 10. Diagrammes de séquence à produire

### 10.1 Diagramme de séquence système — CU39 « Écrire à une classe »
```
 Enseignant            Système
     │  ouvrir « À une classe »   │
     │──────────────────────────►│
     │  classes joignables (RG35) │
     │◄─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─│
     │  envoyer(classe, contexte, texte)
     │──────────────────────────►│
     │      alt [hors périmètre ou texte invalide]
     │  refus motivé              │
     │◄─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─│
     │      [sinon]               │
     │  message envoyé, N destinataires
     │◄─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─│
```

### 10.2 Diagramme de séquence objets — même cas
Participants, avec les noms réels attendus du code : `MessagerieController` → `MessagerieService` → `InscriptionsService.etudiantsInscrits` (existant) → `Conversation`, `Participant`, `Message` → base de données. À dessiner dans le style des figures du chapitre 5.

---

## 11. Sécurité, données personnelles et modération

| Sujet | Mesure |
|---|---|
| Confidentialité | Contenu chiffré (RG41) ; seuls les participants lisent une conversation |
| Contrôle d'accès | Vérifié par le serveur à chaque appel, jamais par l'écran (RG1 et RG35) |
| Abus | Limitation de fréquence (RG43) ; signalement (CU42) ; pas d'échange entre étudiants (RG38) |
| Modération | Consultation d'une conversation signalée réservée à la Direction, et tracée (RG46) |
| Conservation | Durée fixée par l'établissement, archivage sans suppression en cours d'année (RG45) |
| Information des usagers | Mention dans la charte d'utilisation : messages conservés, consultables en cas de signalement |
| Journalisation | Les journaux techniques ne contiennent jamais le contenu d'un message |
| Respect des horaires | Option « ne pas déranger » côté destinataire ; aucun envoi bloqué, seule la notification est différée |

---

## 12. Plan de réalisation (itération I5)

### 12.1 Phases
| Phase | Contenu | Résultat |
|---|---|---|
| **P1 — Socle** | Module, 4 tables, migration n°13 ; CU38 à CU41 ; rafraîchissement périodique ; compteur de non-lus ; écrans web et mobile | Les enseignants, étudiants, Scolarité et Direction échangent par écrit |
| **P2 — Confort** | Notifications push Expo ; pièces jointes ; CU43 (message au parent par SMS) | Les messages sont vus à temps ; la Scolarité joint les parents depuis le dossier |
| **P3 — Encadrement** | CU42 et traitement des signalements ; plages horaires ; archivage et rétention | La messagerie est gouvernable par l'établissement |

### 12.2 Tests
| Niveau | Contenu |
|---|---|
| Unitaires | Déduction des droits (RG35), diffusion figée (RG37), retrait sous 15 minutes (RG39), calcul des non-lus (RG40) |
| Bout en bout | Une conversation par couple de profils autorisés ; refus pour chaque couple interdit ; diffusion à une classe ; réponse privée ; message au parent |
| Collection Postman | Nouvelles requêtes chaînées pour les 9 routes |

### 12.3 Scénarios de recette
| # | Scénario | Résultat attendu |
|---|---|---|
| R-M1 | Un enseignant écrit à une de ses classes | Tous les inscrits le reçoivent, non lu |
| R-M2 | Un enseignant tente d'écrire à une classe qu'il n'a pas | Refus |
| R-M3 | Un étudiant répond à une diffusion | Seul l'enseignant voit la réponse |
| R-M4 | Un étudiant tente d'écrire à un autre étudiant | Refus |
| R-M5 | La Scolarité écrit à un enseignant au sujet d'une séance | Conversation rattachée à la séance |
| R-M6 | Un auteur retire son message à 10 min, puis à 20 min | Accepté puis refusé ; trace conservée |
| R-M7 | Un message est signalé | La Direction le voit ; sa consultation est tracée |
| R-M8 | La Scolarité envoie un message libre à un parent | Statut réel affiché ; refus si le parent n'est pas rattaché |
| R-M9 | Contrôle en base | Contenu illisible sans la clé de chiffrement |

---

## 13. Impacts documentaires

### 13.1 Si l'on retient l'option A (perspective)
| Document | Modification |
|---|---|
| Mémoire, conclusion | Ajouter la perspective « Messagerie interne encadrée, rattachée aux séances et aux dossiers, prolongeant les notifications push » |
| Document des CU v2 | Résoudre la contradiction sur CU36 (section 2.2) |
| Cahiers des charges | Laisser la messagerie « hors périmètre », avec renvoi vers cette étude |

### 13.2 Si l'on retient l'option B (intégration complète)
| Document | Sections à modifier |
|---|---|
| **Mémoire, chapitre 3** | Tableau comparatif : critère « Communication interne » (facultatif) |
| **Mémoire, chapitre 4** | Tableau 4.1 (BF11) ; 4.1.2 besoins techniques ; tableau 4.2 (RG35 à RG46) ; tableau 4.3 (rôle du Parent précisé) ; tableau 4.4 (CU38 à CU43) ; 4.2.4 relations ; classification et itération I5 ; diagramme de packages ; diagramme du noyau ; descriptions textuelles de CU39 et CU43 ; DSS de CU39 ; tableau de traçabilité |
| **Mémoire, chapitre 5** | DSO de CU39 ; nouvelle vue partielle de classes ; vue générale A3 ; tableau CRUD 5.1 ; tableau des modules 5.2 ; diagramme de composants |
| **Mémoire, chapitre 6** | Schéma relationnel et modèle physique (vue partielle et A3) ; types énumérés ; 13 migrations au lieu de 12 ; interfaces ; tests |
| **Mémoire, annexes** | Dictionnaire des CU (CU38 à CU43) ; matrice des droits ; manuel d'utilisation |
| **Document des CU v2** | Fiches CU38 à CU43 ; correction de CU36 ; diagrammes par acteur |
| **Modèle de classes** | Paquet « Communication » |
| **Diagrammes de séquence** | DSS et DSO de CU39 |
| **Déploiement** | Rafraîchissement périodique, puis service de notifications push |
| **Cahiers des charges** | Retirer la messagerie du « hors périmètre » ; exigences EF et scénarios de recette |

### 13.3 Estimation relative de l'effort
| Lot | Effort relatif |
|---|---|
| Serveur : module, migration, règles, tests | Élevé |
| Web : écrans Messages pour 4 espaces | Moyen |
| Mobile : onglet Messages pour 2 espaces | Moyen |
| Notifications push (P2) | Moyen |
| Documentation du mémoire (option B) | Élevé |

---

## 14. Décisions à prendre

| # | Question | Proposition |
|---|---|---|
| D1 | Perspective (A) ou intégration complète (B) avant la soutenance ? | **A** avant la soutenance, **B** ensuite |
| D2 | L'étudiant peut-il ouvrir une conversation avec un enseignant ? | Oui, limité aux enseignants de sa classe et en nombre par jour |
| D3 | La Direction peut-elle lire les échanges ? | Seulement les conversations signalées, avec trace |
| D4 | Durée de conservation des messages | L'année académique en cours, puis archivage |
| D5 | Plages horaires | Notification différée hors horaires, envoi toujours possible |
| D6 | Sort de l'ancien CU36 (message au parent) | Le reprendre en CU43, et corriger le document des CU v2 |
| D7 | Pièces jointes | Reportées en phase 2 |

---

## 15. Annexe — Récapitulatif chiffré avant et après

| Élément | Mémoire actuel | Après intégration (option B) |
|---|---|---|
| Besoins fonctionnels | 10 (BF1 à BF10) | 11 |
| Règles de gestion | 34 (RG1 à RG34) | 46 |
| Cas d'utilisation | 37 | 43 |
| Itérations | 4 (I1 à I4) | 5 |
| Classes | 21 (18 métier, 3 techniques) | 25 |
| Associations | 31 | environ 39 |
| Types énumérés | 16 | 18 |
| Modules du serveur | 7 et l'ordonnanceur | 8 et l'ordonnanceur |
| Migrations | 12 | 13 |
| Tables de la base | 21 | 25 |
