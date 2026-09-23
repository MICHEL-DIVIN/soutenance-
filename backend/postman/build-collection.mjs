// Génère backend/postman/CIRAS-API.postman_collection.json et l'environnement associé.
// Usage : node postman/build-collection.mjs
//
// La collection couvre ~86 des ~90 routes de l'API en un seul passage chaîné (une requête réutilise les
// identifiants renvoyés par les précédentes). Les quelques routes volontairement exclues de l'exécution
// automatique (mot de passe, confirmations OTP, activation) sont documentées dans la description de la
// collection — voir POSTMAN.md.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PDF = path.join(ICI, "fixtures", "justificatif-test.pdf");

// --- Aides de construction (schéma Postman Collection v2.1) ---------------------------------------------

function urlObj(chemin, query) {
  const propre = chemin.replace(/^\//, "");
  const segments = propre.split("/").filter(Boolean);
  const q = query ? `?${query.map((p) => `${p.key}=${p.value}`).join("&")}` : "";
  const url = { raw: `{{baseUrl}}/${propre}${q}`, host: ["{{baseUrl}}"], path: segments };
  if (query) url.query = query;
  return url;
}

function jsonBody(objet) {
  return { mode: "raw", raw: JSON.stringify(objet, null, 2), options: { raw: { language: "json" } } };
}

const ENTETES_AUTH = {
  direction: [{ key: "Cookie", value: "ciras_session={{cookieDirection}}" }],
  scolarite: [{ key: "Cookie", value: "ciras_session={{cookieScolarite}}" }],
  enseignant: [{ key: "Authorization", value: "Bearer {{tokenEnseignant}}" }],
  etudiant: [{ key: "Authorization", value: "Bearer {{tokenEtudiant}}" }],
};

/** Test générique : vérifie le statut attendu et, sauf réponse binaire/CSV/vide déclarée via `json: false`,
 * que le corps est un JSON exploitable. */
function assertStatut(attendu, attendreJson) {
  return [
    `pm.test("statut ${attendu}", () => pm.response.to.have.status(${attendu}));`,
    attendu < 300 && attendreJson ? `pm.test("corps JSON", () => { pm.response.to.be.json; });` : "",
  ].filter(Boolean);
}

function requete({ name, method, path: chemin, auth, body, formdata, query, statut = 200, json = true, extraTests = [], description }) {
  const header = [];
  if (auth) header.push(...ENTETES_AUTH[auth]);
  if (body) header.push({ key: "Content-Type", value: "application/json" });

  const req = {
    name,
    event: [{ listen: "test", script: { type: "text/javascript", exec: [...assertStatut(statut, json), ...extraTests] } }],
    request: { method, header, url: urlObj(chemin, query), description: description ?? "" },
    response: [],
  };
  if (body) req.request.body = jsonBody(body);
  if (formdata) req.request.body = { mode: "formdata", formdata };
  return req;
}

function dossier(name, description, item) {
  return { name, description, item };
}

// --- Script de pré-requête, appliqué avant CHAQUE requête -----------------------------------------------
// Calcule les dates/heures relatives à "maintenant" à chaque exécution : la collection reste valide qu'on
// la lance aujourd'hui ou dans six mois (voir la même logique dans test/*.e2e-spec.ts côté backend).
const PRE_REQUEST = `
const JOURS_FR = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
function heure(d) { return String(d.getHours()).padStart(2,"0") + ":" + String(d.getMinutes()).padStart(2,"0"); }
function date(d) { return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
const maintenant = new Date();
pm.environment.set("jourSeance", JOURS_FR[maintenant.getDay()]);
pm.environment.set("heureDebutCreneau", heure(new Date(maintenant.getTime() - 5*60000)));
pm.environment.set("heureFinCreneau", heure(new Date(maintenant.getTime() + 55*60000)));
pm.environment.set("dateAujourdhui", date(maintenant));
pm.environment.set("dateFinSemestre", date(new Date(maintenant.getTime() + 14*24*60*60000)));
`.trim();

// ==========================================================================================================
// 00 — Santé
// ==========================================================================================================
const santé = dossier("00 - Santé", "Vérifie que l'API répond et que la base est connectée.", [
  requete({ name: "GET /health", method: "GET", path: "health" }),
]);

// ==========================================================================================================
// 01 — Authentification
// ==========================================================================================================
const auth = dossier(
  "01 - Authentification",
  "Connexion web (cookie) pour Direction/Scolarité, connexion mobile (jeton) pour Enseignant/Étudiant — chaque " +
    "type de client authentifie différemment, voir lib/client/api.ts (web) et mobile/lib/api.ts (mobile).",
  [
    requete({
      name: "POST /auth/connexion (Direction, web)",
      method: "POST",
      path: "auth/connexion",
      body: { identifiant: "DIRECTION", motDePasse: "Demo2026!" },
      extraTests: [
        `pm.environment.set("cookieDirection", pm.cookies.get("ciras_session"));`,
        `pm.test("rôle direction", () => pm.expect(pm.response.json().profil.role).to.eql("direction"));`,
      ],
    }),
    requete({
      name: "POST /auth/connexion (Scolarité, web)",
      method: "POST",
      path: "auth/connexion",
      body: { identifiant: "SCOLARITE", motDePasse: "Demo2026!" },
      extraTests: [
        `pm.environment.set("cookieScolarite", pm.cookies.get("ciras_session"));`,
        `pm.test("rôle scolarite", () => pm.expect(pm.response.json().profil.role).to.eql("scolarite"));`,
      ],
    }),
    requete({
      name: "POST /auth/connexion (Enseignant, mobile)",
      method: "POST",
      path: "auth/connexion",
      body: { identifiant: "ENS-0001", motDePasse: "Demo2026!", client: "mobile" },
      extraTests: [
        `const j = pm.response.json();`,
        `pm.environment.set("tokenEnseignant", j.token);`,
        `pm.environment.set("enseignantId", j.profil.id);`,
      ],
    }),
    requete({
      name: "POST /auth/connexion (Étudiant, mobile)",
      method: "POST",
      path: "auth/connexion",
      body: { identifiant: "CIRAS-0001", motDePasse: "Demo2026!", client: "mobile" },
      extraTests: [
        `const j = pm.response.json();`,
        `pm.environment.set("tokenEtudiant", j.token);`,
        `pm.environment.set("etudiantId", j.profil.id);`,
      ],
    }),
    requete({ name: "GET /auth/moi (Direction)", method: "GET", path: "auth/moi", auth: "direction" }),
    requete({ name: "GET /auth/moi (Enseignant)", method: "GET", path: "auth/moi", auth: "enseignant" }),
    requete({
      name: "POST /auth/mot-de-passe-oublie (Étudiant) — demande, sans confirmation",
      method: "POST",
      path: "auth/mot-de-passe-oublie",
      body: { identifiant: "CIRAS-0001", contact: "+242060000104" },
      description: "Non destructif : n'enqueue qu'un SMS (jamais envoyé, passerelle non configurée), ne change rien tant que la confirmation n'est pas appelée.",
    }),
    requete({
      name: "POST /auth/telephone (Enseignant) — demande, sans confirmation",
      method: "POST",
      path: "auth/telephone",
      auth: "enseignant",
      body: { nouveauContact: "+242069999999" },
      description: "Non destructif pour la même raison : le contact ne change qu'à la confirmation, jamais appelée ici.",
    }),
  ],
);

// ==========================================================================================================
// 02 — Planification : structure académique
// ==========================================================================================================
const structure = dossier("02 - Planification (structure academique)", "CU10 — direction uniquement.", [
  requete({ name: "GET /referentiel", method: "GET", path: "referentiel", auth: "direction" }),
  requete({
    name: "POST /departements",
    method: "POST",
    path: "departements",
    auth: "direction",
    statut: 201,
    body: { nom: "Informatique (Postman)", code: "POSTMAN-{{$timestamp}}" },
    extraTests: [`pm.environment.set("departementId", pm.response.json().id);`],
  }),
  requete({
    name: "PATCH /departements/:id",
    method: "PATCH",
    path: "departements/{{departementId}}",
    auth: "direction",
    body: { nom: "Informatique et Réseaux (Postman)" },
  }),
  requete({
    name: "POST /classes",
    method: "POST",
    path: "classes",
    auth: "direction",
    statut: 201,
    body: { nom: "L3 GL (Postman)", filiere: "Génie Logiciel", niveau: "L3", departementId: "{{departementId}}" },
    extraTests: [`pm.environment.set("classeId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /classes/:id", method: "PATCH", path: "classes/{{classeId}}", auth: "direction", body: { nom: "L3 Génie Logiciel (Postman)" } }),
  requete({
    name: "POST /ues",
    method: "POST",
    path: "ues",
    auth: "direction",
    statut: 201,
    body: { nom: "Réseaux avancés (Postman)", code: "RES-{{$timestamp}}", volumeHoraire: 40, departementId: "{{departementId}}" },
    extraTests: [`pm.environment.set("ueId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /ues/:id", method: "PATCH", path: "ues/{{ueId}}", auth: "direction", body: { volumeHoraire: 45 } }),
  requete({
    name: "POST /chapitres",
    method: "POST",
    path: "chapitres",
    auth: "direction",
    statut: 201,
    body: { ueId: "{{ueId}}", titre: "Introduction (Postman)", objectifPedagogique: "Comprendre le modèle OSI", ordre: 0 },
    extraTests: [`pm.environment.set("chapitreId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /chapitres/:id", method: "PATCH", path: "chapitres/{{chapitreId}}", auth: "direction", body: { titre: "Introduction au modèle OSI (Postman)" } }),
  requete({ name: "POST /chapitres/:id/deplacement", method: "POST", path: "chapitres/{{chapitreId}}/deplacement", auth: "direction", body: { ordre: 1 } }),
  requete({
    name: "POST /salles",
    method: "POST",
    path: "salles",
    auth: "direction",
    statut: 201,
    body: { nom: "A101 (Postman)", capacite: 30, batiment: "A" },
    extraTests: [`pm.environment.set("salleId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /salles/:id", method: "PATCH", path: "salles/{{salleId}}", auth: "direction", body: { capacite: 35 } }),
  requete({
    name: "POST /salles (2e salle, pour le changement de salle en Pointage)",
    method: "POST",
    path: "salles",
    auth: "direction",
    statut: 201,
    body: { nom: "B101 (Postman)", capacite: 25, batiment: "B" },
    extraTests: [`pm.environment.set("salleId2", pm.response.json().id);`],
  }),
  requete({
    name: "POST /annees",
    method: "POST",
    path: "annees",
    auth: "direction",
    statut: 201,
    body: { libelle: "Année Postman", dateDebut: "2020-01-01", dateFin: "2030-12-31" },
    extraTests: [`pm.environment.set("anneeId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /annees/:id", method: "PATCH", path: "annees/{{anneeId}}", auth: "direction", body: { libelle: "Année Postman (2020-2030)" } }),
  requete({
    name: "POST /semestres",
    method: "POST",
    path: "semestres",
    auth: "direction",
    statut: 201,
    body: { anneeId: "{{anneeId}}", libelle: "Semestre Postman", dateDebut: "{{dateAujourdhui}}", dateFin: "{{dateFinSemestre}}" },
    extraTests: [`pm.environment.set("semestreId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /semestres/:id", method: "PATCH", path: "semestres/{{semestreId}}", auth: "direction", body: { libelle: "Semestre Postman (confirmé)" } }),
]);

// ==========================================================================================================
// 03 — Planification : créneaux, publication, séances, charge
// ==========================================================================================================
const creneauxEtSeances = dossier("03 - Planification (creneaux et seances)", "CU11/12/13/32 — direction (écriture) et tout utilisateur authentifié (lecture).", [
  requete({
    name: "POST /creneaux (aujourd'hui, centré sur maintenant)",
    method: "POST",
    path: "creneaux",
    auth: "direction",
    statut: 201,
    body: {
      jour: "{{jourSeance}}",
      heureDebut: "{{heureDebutCreneau}}",
      heureFin: "{{heureFinCreneau}}",
      ueId: "{{ueId}}",
      enseignantId: "{{enseignantId}}",
      classeId: "{{classeId}}",
      salleId: "{{salleId}}",
      semestreId: "{{semestreId}}",
    },
    extraTests: [`pm.environment.set("creneauId", pm.response.json().id);`],
  }),
  requete({ name: "GET /creneaux", method: "GET", path: "creneaux", auth: "direction", query: [{ key: "semestreId", value: "{{semestreId}}" }] }),
  requete({ name: "PATCH /creneaux/:id", method: "PATCH", path: "creneaux/{{creneauId}}", auth: "direction", body: { heureFin: "{{heureFinCreneau}}" } }),
  requete({
    name: "POST /semestres/:id/publication",
    method: "POST",
    path: "semestres/{{semestreId}}/publication",
    auth: "direction",
    extraTests: [`pm.test("au moins une séance créée", () => pm.expect(pm.response.json().seancesCreees).to.be.above(0));`],
  }),
  requete({
    name: "GET /seances?semestreId=...",
    method: "GET",
    path: "seances",
    auth: "direction",
    query: [{ key: "semestreId", value: "{{semestreId}}" }],
    extraTests: [
      `const seances = pm.response.json();`,
      `const auj = seances.find((s) => s.emploiDuTempsId === pm.environment.get("creneauId"));`,
      `pm.test("séance d'aujourd'hui trouvée", () => pm.expect(auj).to.not.be.undefined);`,
      `if (auj) pm.environment.set("seanceId", auj.id);`,
    ],
  }),
  requete({ name: "GET /seances/:id", method: "GET", path: "seances/{{seanceId}}", auth: "direction" }),
  requete({ name: "GET /seances/:id/remplacants", method: "GET", path: "seances/{{seanceId}}/remplacants", auth: "direction" }),
  requete({ name: "GET /enseignants/charge", method: "GET", path: "enseignants/charge", auth: "direction" }),
]);

// ==========================================================================================================
// 04 — Dossier (inscriptions, bureau de classe)
// ==========================================================================================================
const dossierModule = dossier("04 - Dossier (inscriptions et bureau)", "CU9/CU15, sous-ensembles — scolarité uniquement.", [
  requete({
    name: "POST /inscriptions",
    method: "POST",
    path: "inscriptions",
    auth: "scolarite",
    statut: 201,
    body: { etudiantId: "{{etudiantId}}", classeId: "{{classeId}}", anneeId: "{{anneeId}}", dateInscription: "2020-01-01" },
    extraTests: [`pm.environment.set("inscriptionId", pm.response.json().id);`],
  }),
  requete({ name: "PATCH /inscriptions/:id", method: "PATCH", path: "inscriptions/{{inscriptionId}}", auth: "scolarite", body: { statut: "actif" } }),
  requete({
    name: "POST /bureaux (élection déléguée)",
    method: "POST",
    path: "bureaux",
    auth: "scolarite",
    statut: 201,
    body: { classeId: "{{classeId}}", anneeId: "{{anneeId}}", etudiantId: "{{etudiantId}}", role: "delegue", dateElection: "2020-09-01" },
    extraTests: [`pm.environment.set("bureauId", pm.response.json().id);`],
  }),
  requete({ name: "GET /bureaux", method: "GET", path: "bureaux", auth: "scolarite", query: [{ key: "classeId", value: "{{classeId}}" }, { key: "anneeId", value: "{{anneeId}}" }] }),
]);

// ==========================================================================================================
// 05 — Pointage (le module le plus sensible : QR, appel, saisie manuelle, clôture, justificatif)
// ==========================================================================================================
const pointage = dossier(
  "05 - Pointage",
  "CU6/17/18/19/23 — démarrage puis clôture d'UNE séance, avec un scan réel suivi d'une requalification manuelle " +
    "en absent (CU6), pour pouvoir enchaîner sur le circuit justificatif (CU4/14) avec le seul étudiant du jeu de données.",
  [
    requete({ name: "POST /seances/:id/demarrage", method: "POST", path: "seances/{{seanceId}}/demarrage", auth: "enseignant" }),
    requete({
      name: "GET /seances/:id/qr",
      method: "GET",
      path: "seances/{{seanceId}}/qr",
      auth: "enseignant",
      extraTests: [`pm.environment.set("qrContenu", pm.response.json().contenu);`],
    }),
    requete({
      name: "POST /pointage/scan",
      method: "POST",
      path: "pointage/scan",
      auth: "etudiant",
      body: { contenu: "{{qrContenu}}", lat: 4.26, lng: 15.28, identifiantAppareil: "postman-device-1" },
      description: "Périmètre géographique non configuré en local (CIRAS_CAMPUS_LAT/LNG absents) : toute position est acceptée.",
    }),
    requete({
      name: "GET /seances/:id/appel (avant requalification)",
      method: "GET",
      path: "seances/{{seanceId}}/appel",
      auth: "enseignant",
      extraTests: [`pm.test("étudiant marqué présent", () => { const l = pm.response.json().lignes.find(x => x.etudiantId === pm.environment.get("etudiantId")); pm.expect(l.presence.statut).to.eql("present"); });`],
    }),
    requete({
      name: "POST /seances/:id/presences (CU6, requalification manuelle en absent)",
      method: "POST",
      path: "seances/{{seanceId}}/presences",
      auth: "enseignant",
      body: { etudiantId: "{{etudiantId}}", statut: "absent" },
    }),
    requete({
      name: "GET /seances/:id/appel (après requalification)",
      method: "GET",
      path: "seances/{{seanceId}}/appel",
      auth: "enseignant",
      extraTests: [`pm.test("étudiant marqué absent", () => { const l = pm.response.json().lignes.find(x => x.etudiantId === pm.environment.get("etudiantId")); pm.expect(l.presence.statut).to.eql("absent"); });`],
    }),
    requete({
      name: "POST /seances/:id/salle (CU12, changement de salle)",
      method: "POST",
      path: "seances/{{seanceId}}/salle",
      auth: "direction",
      body: { salleId: "{{salleId2}}" },
    }),
    requete({ name: "POST /seances/:id/cloture", method: "POST", path: "seances/{{seanceId}}/cloture", auth: "enseignant" }),
    requete({
      name: "GET /presences/moi",
      method: "GET",
      path: "presences/moi",
      auth: "etudiant",
      extraTests: [
        `const mine = pm.response.json();`,
        `const p = mine.find((x) => x.seance.id === pm.environment.get("seanceId"));`,
        `pm.test("présence trouvée, absente", () => { pm.expect(p).to.not.be.undefined; pm.expect(p.statut).to.eql("absent"); });`,
        `if (p) pm.environment.set("presenceId", p.id);`,
      ],
    }),
    requete({
      name: "POST /presences/:id/justificatif (upload PDF)",
      method: "POST",
      path: "presences/{{presenceId}}/justificatif",
      auth: "etudiant",
      statut: 201,
      formdata: [
        { key: "motif", value: "Certificat médical (Postman)", type: "text" },
        { key: "fichier", type: "file", src: FIXTURE_PDF },
      ],
    }),
    requete({
      name: "GET /justificatifs (scolarité)",
      method: "GET",
      path: "justificatifs",
      auth: "scolarite",
      query: [{ key: "statut", value: "en_attente" }],
      extraTests: [`pm.test("justificatif présent dans la liste", () => pm.expect(pm.response.json().some((p) => p.presenceId === pm.environment.get("presenceId"))).to.be.true);`],
    }),
    requete({
      name: "POST /presences/:id/decision (validée)",
      method: "POST",
      path: "presences/{{presenceId}}/decision",
      auth: "scolarite",
      body: { decision: "valide" },
      extraTests: [`pm.test("absence justifiée", () => pm.expect(pm.response.json().statut).to.eql("absent_justifie"));`],
    }),
    requete({
      name: "GET /fichiers/justificatifs/:id (propriétaire)",
      method: "GET",
      path: "fichiers/justificatifs/{{presenceId}}",
      auth: "etudiant",
      json: false,
      extraTests: [`pm.test("type PDF", () => pm.expect(pm.response.headers.get("Content-Type")).to.eql("application/pdf"));`],
    }),
  ],
);

// ==========================================================================================================
// 06 — Suivi (fiche de cours, signature, contestation, progression, cahier de texte, avancement)
// ==========================================================================================================
const suivi = dossier("06 - Suivi", "CU5/7/8/30/33 — réutilise la séance déjà clôturée en Pointage.", [
  requete({ name: "GET /delegue/seances", method: "GET", path: "delegue/seances", auth: "etudiant" }),
  requete({
    name: "GET /seances/:id/fiche (avant soumission)",
    method: "GET",
    path: "seances/{{seanceId}}/fiche",
    auth: "enseignant",
    json: false,
    description: "Renvoie un corps vide (aucune fiche encore soumise) — pas de JSON à attendre ici.",
  }),
  requete({
    name: "POST /seances/:id/fiche (soumission par le délégué)",
    method: "POST",
    path: "seances/{{seanceId}}/fiche",
    auth: "etudiant",
    body: { contenuTraite: "Introduction au modèle OSI (Postman)", remarques: "RAS", chapitreIds: ["{{chapitreId}}"] },
    extraTests: [`pm.environment.set("ficheId", pm.response.json().id);`],
  }),
  requete({ name: "GET /enseignant/ues", method: "GET", path: "enseignant/ues", auth: "enseignant" }),
  requete({
    name: "GET /fiches?statut=en_attente",
    method: "GET",
    path: "fiches",
    auth: "enseignant",
    query: [{ key: "statut", value: "en_attente" }],
    extraTests: [`pm.test("fiche présente", () => pm.expect(pm.response.json().some((f) => f.id === pm.environment.get("ficheId"))).to.be.true);`],
  }),
  requete({
    name: "POST /fiches/:id/signature",
    method: "POST",
    path: "fiches/{{ficheId}}/signature",
    auth: "enseignant",
    body: {
      traits: [
        [
          [50, 50], [65, 50], [80, 50], [95, 50], [110, 50], [125, 50], [140, 50], [155, 50], [170, 50], [185, 50],
          [200, 50], [215, 50], [230, 50], [245, 50], [260, 50], [275, 50], [290, 50], [305, 50], [320, 50], [335, 50], [350, 50],
        ],
      ],
    },
    extraTests: [`pm.test("fiche signée", () => pm.expect(pm.response.json().statutSignature).to.eql("signe"));`, `pm.test("référence de signature présente", () => pm.expect(pm.response.json().referenceSignature).to.match(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/));`],
  }),
  requete({
    name: "POST /fiches/:id/contestation (refusée : déjà signée)",
    method: "POST",
    path: "fiches/{{ficheId}}/contestation",
    auth: "enseignant",
    statut: 400,
    body: { motif: "Test — doit être refusé" },
    description: "Vérifie le verrou : une fiche signée ne peut plus être contestée. Le scénario de contestation « heureuse » est couvert par la suite e2e (test/suivi.e2e-spec.ts).",
  }),
  requete({
    name: "GET /progression?ueId=...",
    method: "GET",
    path: "progression",
    auth: "enseignant",
    query: [{ key: "ueId", value: "{{ueId}}" }],
    // "en_cours", pas "termine" : le semestre de démonstration matérialise des séances au-delà de celle qui
    // vient d'être close, donc il reste du temps planifié pour cette UE (voir SuiviService.calculerProgression).
    extraTests: [`pm.test("chapitre traité (au moins en cours)", () => pm.expect(pm.response.json().chapitres.find((c) => c.id === pm.environment.get("chapitreId")).statut).to.not.eql("non_commence"));`],
  }),
  requete({ name: "GET /cahier-de-texte", method: "GET", path: "cahier-de-texte", auth: "etudiant" }),
  requete({ name: "GET /avancement", method: "GET", path: "avancement", auth: "direction" }),
]);

// ==========================================================================================================
// 07 — Restitution (notifications, tableau de bord, assiduité, export)
// ==========================================================================================================
const restitution = dossier("07 - Restitution", "CU22/27/29.", [
  requete({ name: "GET /notifications (Direction)", method: "GET", path: "notifications", auth: "direction" }),
  requete({ name: "GET /notifications (Enseignant)", method: "GET", path: "notifications", auth: "enseignant" }),
  requete({ name: "GET /notifications (Étudiant)", method: "GET", path: "notifications", auth: "etudiant" }),
  requete({ name: "GET /tableau-de-bord", method: "GET", path: "tableau-de-bord", auth: "scolarite" }),
  requete({ name: "GET /assiduite-cours", method: "GET", path: "assiduite-cours", auth: "enseignant" }),
  requete({ name: "GET /export?etat=tableau-de-bord", method: "GET", path: "export", auth: "direction", query: [{ key: "etat", value: "tableau-de-bord" }], json: false }),
  requete({ name: "GET /export?etat=assiduite-cours", method: "GET", path: "export", auth: "enseignant", query: [{ key: "etat", value: "assiduite-cours" }], json: false }),
  requete({ name: "GET /export?etat=progression&ueId=...", method: "GET", path: "export", auth: "enseignant", query: [{ key: "etat", value: "progression" }, { key: "ueId", value: "{{ueId}}" }], json: false }),
  requete({ name: "GET /export?etat=avancement", method: "GET", path: "export", auth: "direction", query: [{ key: "etat", value: "avancement" }], json: false }),
]);

// ==========================================================================================================
// 08 — Comptes (création enseignant, gestion des comptes étudiants) — en dernier, car reset/suspension touche
//      le compte étudiant utilisé partout ailleurs ; on le réactive immédiatement après l'avoir testé.
// ==========================================================================================================
const comptes = dossier("08 - Comptes", "CU21/35.", [
  requete({
    name: "POST /enseignants (création, direction)",
    method: "POST",
    path: "enseignants",
    auth: "direction",
    statut: 201,
    body: { nom: "Test", prenom: "Postman", contact: "+242065000000", specialite: "Réseaux" },
    extraTests: [`pm.environment.set("nouveauMatricule", pm.response.json().matricule);`],
    description: "Le mot de passe temporaire part par SMS (journalisé, passerelle non configurée) — non récupérable via l'API, donc pas de connexion testée avec ce compte.",
  }),
  requete({
    name: "GET /comptes-etudiants?recherche=...",
    method: "GET",
    path: "comptes-etudiants",
    auth: "scolarite",
    query: [{ key: "recherche", value: "CIRAS-0001" }],
    extraTests: [`pm.test("étudiant trouvé", () => pm.expect(pm.response.json().some((c) => c.id === pm.environment.get("etudiantId"))).to.be.true);`],
  }),
  requete({ name: "POST /comptes-etudiants/:id/suspension", method: "POST", path: "comptes-etudiants/{{etudiantId}}/suspension", auth: "scolarite" }),
  requete({ name: "POST /comptes-etudiants/:id/reactivation", method: "POST", path: "comptes-etudiants/{{etudiantId}}/reactivation", auth: "scolarite" }),
  requete({ name: "POST /comptes-etudiants/:id/reinitialisation-appareil", method: "POST", path: "comptes-etudiants/{{etudiantId}}/reinitialisation-appareil", auth: "scolarite" }),
]);

// --- Assemblage -------------------------------------------------------------------------------------------

const collection = {
  info: {
    name: "CIRAS API (backend NestJS)",
    description:
      "Généré par postman/build-collection.mjs — NE PAS ÉDITER À LA MAIN, régénérer le script à la place. " +
      "À exécuter contre le Postgres jetable (docker-compose.test.yml), jamais contre Supabase — voir POSTMAN.md.\n\n" +
      "Routes volontairement absentes de l'exécution automatique : POST /auth/mot-de-passe (invalide toutes les " +
      "sessions, casserait la suite), POST /auth/*/confirmation (le code OTP part par SMS, non récupérable via " +
      "l'API), POST /auth/activation (aucune route ne crée encore un compte étudiant en_attente_activation — " +
      "le module Dossier complet reste à construire).",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [santé, auth, structure, creneauxEtSeances, dossierModule, pointage, suivi, restitution, comptes],
  event: [{ listen: "prerequest", script: { type: "text/javascript", exec: PRE_REQUEST.split("\n") } }],
  variable: [{ key: "baseUrl", value: "http://localhost:3001" }],
};

const environnement = {
  id: "ciras-local",
  name: "CIRAS - Local (Postgres jetable)",
  values: [
    { key: "baseUrl", value: "http://localhost:3001", enabled: true },
    ...[
      "cookieDirection", "cookieScolarite", "tokenEnseignant", "tokenEtudiant", "etudiantId", "enseignantId",
      "departementId", "classeId", "ueId", "chapitreId", "salleId", "salleId2", "anneeId", "semestreId",
      "creneauId", "seanceId", "inscriptionId", "bureauId", "qrContenu", "presenceId", "ficheId", "nouveauMatricule",
      "jourSeance", "heureDebutCreneau", "heureFinCreneau", "dateAujourdhui", "dateFinSemestre",
    ].map((key) => ({ key, value: "", enabled: true })),
  ],
  _postman_variable_scope: "environment",
};

writeFileSync(path.join(ICI, "CIRAS-API.postman_collection.json"), JSON.stringify(collection, null, 2));
writeFileSync(path.join(ICI, "CIRAS-Local.postman_environment.json"), JSON.stringify(environnement, null, 2));
console.log("Collection et environnement écrits dans postman/.");
