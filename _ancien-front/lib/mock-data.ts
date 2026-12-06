// Données de démonstration statiques - pas encore branchées à une API.

export const dashboardStats = {
  studentsEnrolled: { value: 1248, trend: "+2%" },
  // Comptes de connexion n'existent pas pour les étudiants dans eduKa (seuls
  // Scolarité/Direction/Enseignant/Bureau de Classe en ont, cf. comptes-acces)
  // - la vraie mesure « 1 étudiant = 1 profil actif » côté Scolarité est
  // l'enrôlement biométrique, pas un compte.
  biometricEnrollment: { value: 1190, total: 1248 },
  pendingJustifications: { value: 24, trend: "+5" },
  dailyAbsenceRate: { value: "4.2%", trend: "-0.5%" },
};

export const weeklyAttendance = [
  { day: "Lun", present: 92, absent: 8 },
  { day: "Mar", present: 88, absent: 12 },
  { day: "Mer", present: 95, absent: 5 },
  { day: "Jeu", present: 90, absent: 10 },
  { day: "Ven", present: 84, absent: 16 },
];

export const todayStatus = {
  presentRate: 92,
  present: 1148,
  justified: 32,
  unjustified: 10,
};

export const upcomingEvents = [
  {
    title: "Conseil de Classe BTS",
    detail: "14:00 - Salle A2",
    tone: "accent" as const,
  },
  {
    title: "Maintenance Biométrique",
    detail: "Demain, 08:00",
    tone: "warning" as const,
  },
];

export const recentActivity = [
  {
    text: "Justification validée pour M. Dupont",
    meta: "Il y a 10 min par Admin",
  },
  {
    text: "Alerte : 3 absences consécutives C. Leroy",
    meta: "Il y a 45 min - Système",
  },
  {
    text: "Synchronisation pointeuse Entrée A terminée.",
    meta: "Il y a 2 heures",
  },
];

// Organisation LMD (Licence-Master-Doctorat) : chaque classe porte un niveau
// structuré, indépendant de son nom libre (qui reste un identifiant lisible,
// ex. "L3 GL (A)") - c'est ce niveau qui alimente le sélecteur de création,
// les filtres réels et la répartition par cycle, pas un parsing du nom.
export type Niveau = "L1" | "L2" | "L3" | "M1" | "M2" | "D1" | "D2" | "D3";
export type Cycle = "Licence" | "Master" | "Doctorat";

export const NIVEAUX: Niveau[] = ["L1", "L2", "L3", "M1", "M2", "D1", "D2", "D3"];

export const NIVEAU_CYCLE: Record<Niveau, Cycle> = {
  L1: "Licence",
  L2: "Licence",
  L3: "Licence",
  M1: "Master",
  M2: "Master",
  D1: "Doctorat",
  D2: "Doctorat",
  D3: "Doctorat",
};

export const NIVEAU_LABEL: Record<Niveau, string> = {
  L1: "L1 - Licence 1re année",
  L2: "L2 - Licence 2e année",
  L3: "L3 - Licence 3e année",
  M1: "M1 - Master 1re année",
  M2: "M2 - Master 2e année",
  D1: "D1 - Doctorat 1re année",
  D2: "D2 - Doctorat 2e année",
  D3: "D3 - Doctorat 3e année",
};

/** Extrait un niveau LMD (préfixe L/M/D + chiffre) d'un identifiant de classe
 * en texte libre (ex. "L3 GL" → "L3") - pour les référentiels de classes qui
 * ne portent pas encore de champ niveau structuré (Emploi du Temps, ECUE),
 * plutôt que de dupliquer un second champ niveau à ces endroits. */
export function parseNiveau(label: string): Niveau | undefined {
  const code = label.trim().toUpperCase().match(/^([LMD][1-3])\b/)?.[1];
  return code && (NIVEAUX as string[]).includes(code) ? (code as Niveau) : undefined;
}

// Le "S1"/"S2" que portent ECUE, séances et affectations désigne le premier ou
// second semestre de l'année en cours - un repère de calendrier partagé au même
// moment par tous les niveaux. Mais la numérotation LMD réelle est continue sur
// tout le cursus (L1 = S1/S2, L2 = S3/S4, L3 = S5/S6, M1 = S7/S8, M2 = S9/S10) :
// une classe de L3 en "S1" de son année est en réalité en S5. Le Doctorat n'est
// volontairement pas numéroté ici - il ne suit pas ce découpage semestriel/ECTS.
export const NIVEAU_SEMESTERS: Partial<Record<Niveau, [number, number]>> = {
  L1: [1, 2],
  L2: [3, 4],
  L3: [5, 6],
  M1: [7, 8],
  M2: [9, 10],
};

export function absoluteSemester(niveau: Niveau | undefined, half: "S1" | "S2"): number | undefined {
  const pair = niveau && NIVEAU_SEMESTERS[niveau];
  return pair ? pair[half === "S1" ? 0 : 1] : undefined;
}

/** Libellé combinant le repère d'année (S1/S2) et le vrai numéro LMD qui en
 * découle pour ce niveau, ex. "S1 (S5)" pour une classe de L3 - accepte soit
 * un niveau déjà résolu, soit un identifiant de classe en texte libre. */
export function semesterLabel(niveauOrClasse: Niveau | string, half: "S1" | "S2"): string {
  const niveau = (NIVEAUX as string[]).includes(niveauOrClasse) ? (niveauOrClasse as Niveau) : parseNiveau(niveauOrClasse);
  const abs = absoluteSemester(niveau, half);
  return abs ? `${half} (S${abs})` : half;
}

// Un département se décline en parcours (filières), chacun portant ses propres
// classes/promotions - hiérarchie Département > Parcours > Classe, alignée sur
// l'organisation réelle d'une direction des études (elle définit la structure ;
// la Scolarité ne fait qu'y inscrire des étudiants, cf. lib/calendar.ts pour le
// même principe appliqué aux dates).
export type ParcoursClass = { name: string; niveau: Niveau; students: number };
export type Parcours = { name: string; code: string; classes: ParcoursClass[] };
export type Department = { name: string; code: string; attendance: string; parcours: Parcours[] };

export const departments: Department[] = [
  {
    name: "Génie Logiciel",
    code: "GL - Cycle Ingénieur",
    attendance: "94%",
    parcours: [
      {
        name: "Développement & Architecture Logicielle",
        code: "GL-DAL",
        classes: [
          { name: "L3 GL (A)", niveau: "L3", students: 32 },
          { name: "L3 GL (B)", niveau: "L3", students: 28 },
        ],
      },
      {
        // M1 GL est déjà référencée par l'ECUE GL-401 (mutualisée avec M1 RT,
        // groupe TP à 40 étudiants) et par l'Emploi du Temps - elle n'avait
        // simplement jamais été rattachée à un parcours réel côté structure
        // académique, effectif repris du groupe TP existant plutôt qu'inventé.
        name: "Architecture & Ingénierie Logicielle",
        code: "GL-AIL",
        classes: [{ name: "M1 GL", niveau: "M1", students: 40 }],
      },
    ],
  },
  {
    name: "Réseaux & Télécoms",
    code: "RT - Cycle Ingénieur",
    attendance: "88%",
    parcours: [
      {
        name: "Administration Réseaux & Cybersécurité",
        code: "RT-ARC",
        classes: [{ name: "M1 RT", niveau: "M1", students: 25 }],
      },
    ],
  },
];

/** Répartition des effectifs par cycle LMD (Licence/Master/Doctorat), toutes
 * classes confondues - source de la vue "par cycle" sur Départements. */
export function cycleBreakdown(depts: Department[]): Record<Cycle, number> {
  const counts: Record<Cycle, number> = { Licence: 0, Master: 0, Doctorat: 0 };
  for (const department of depts) {
    for (const parcours of department.parcours) {
      for (const cls of parcours.classes) {
        counts[NIVEAU_CYCLE[cls.niveau]] += cls.students;
      }
    }
  }
  return counts;
}

export function departmentClassCount(department: Department): number {
  return department.parcours.reduce((sum, p) => sum + p.classes.length, 0);
}

export function departmentStudentCount(department: Department): number {
  return department.parcours.reduce((sum, p) => sum + p.classes.reduce((s, c) => s + c.students, 0), 0);
}

export const academicOverview = {
  totalDepartments: 5,
  totalClasses: 18,
  totalStudents: 450,
};

// Flux mensuel (pas un cumul) : nouvelles inscriptions et désistements du
// mois même, pas un total qui roule - ça fluctue réellement d'un mois à
// l'autre (pic en septembre/janvier aux rentrées, creux en cours d'année),
// contrairement à un total cumulé qui ne peut que croître. Le total actuel
// (academicOverview.totalStudents) reste affiché ailleurs sur la page.
export const enrollmentTrend = {
  labels: ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept."],
  newEnrollments: [58, 22, 15, 28, 19, 12, 24, 35, 62],
  withdrawals: [6, 9, 4, 11, 7, 5, 8, 6, 10],
};

export const incompleteOffices = [
  { className: "L2 Informatique" },
  { className: "M2 Sécurité" },
];

export const classBureaus: Record<string, { chef: string; adjoint: string; secretaire: string }> = {
  "L3 GL (A)": { chef: "Amadou Fall", adjoint: "Ibrahim Ba", secretaire: "Kadiatou Diallo" },
  "L3 GL (B)": { chef: "Moussa Diakité", adjoint: "Aïcha Koné", secretaire: "Bintou Traoré" },
  "M1 RT": { chef: "Fatoumata Cissé", adjoint: "Seydou Bah", secretaire: "Aminata Sow" },
};

export const userAccounts = [
  {
    name: "Marie Dubois",
    email: "m.dubois@eduka.edu",
    role: "Scolarité",
    status: "actif" as const,
    lastLogin: "Aujourd'hui, 08:42",
  },
  {
    name: "Alain Lambert",
    email: "a.lambert@eduka.edu",
    role: "Direction",
    status: "actif" as const,
    lastLogin: "Hier, 17:30",
  },
  {
    name: "Sophie Martin",
    email: "s.martin@eduka.edu",
    role: "Enseignant",
    status: "inactif" as const,
    lastLogin: "Il y a 3 jours",
  },
  {
    name: "Lucas Kone",
    email: "l.kone@etu.eduka.edu",
    role: "Bureau de Classe",
    status: "actif" as const,
    lastLogin: "Aujourd'hui, 07:15",
  },
];

export const accessOverview = [
  { role: "Scolarité", count: 12 },
  { role: "Direction", count: 5 },
  { role: "Enseignant", count: 84 },
  { role: "Bureau de Classe", count: 41 },
];

export const securityActivity = [
  {
    text: "Tentatives échouées (x5)",
    meta: "Compte : a.lambert@... - Il y a 10 min",
    tone: "danger" as const,
  },
  {
    text: "Mot de passe réinitialisé",
    meta: "Par : Marie Dubois - Il y a 1h",
    tone: "neutral" as const,
  },
  {
    text: "Nouveau compte créé",
    meta: "Rôle : Enseignant - Hier, 14:20",
    tone: "neutral" as const,
  },
];

export const biometricStats = {
  totalStudents: 124,
  enrolled: 98,
  enrolledRate: 79,
  pending: 26,
};

// Le tuteur est identifié par (tutorName + tutorPhone) : Thomas Leroy et Sarah
// Martin partagent volontairement le même couple nom/téléphone pour modéliser
// un tuteur avec plusieurs enfants inscrits - le cas réel qui justifie une vue
// "Tuteur" distincte de la fiche par étudiant.
export const enrollmentList = [
  {
    matricule: "L3-2023-045",
    name: "Thomas Leroy",
    className: "L3 GL (A)",
    indexLeft: true,
    indexRight: true,
    status: "complet" as const,
    tutorName: "Bernard Leroy",
    tutorPhone: "+242 06 111 22 33",
  },
  {
    matricule: "L3-2023-089",
    name: "Sarah Martin",
    className: "L3 GL (A)",
    indexLeft: false,
    indexRight: false,
    status: "non-enrole" as const,
    tutorName: "Bernard Leroy",
    tutorPhone: "+242 06 111 22 33",
  },
  {
    matricule: "L3-2023-112",
    name: "Jean Dupont",
    className: "L3 GL (B)",
    indexLeft: true,
    indexRight: false,
    status: "incomplet" as const,
    tutorName: "Christine Dupont",
    tutorPhone: "+242 06 222 33 44",
  },
  {
    matricule: "L3-2023-118",
    name: "Fatou Ndiaye",
    className: "L3 GL (B)",
    indexLeft: true,
    indexRight: true,
    status: "complet" as const,
    tutorName: "Moussa Ndiaye",
    tutorPhone: "+242 06 333 44 55",
  },
  {
    matricule: "M1-2023-058",
    name: "Grâce Mbemba",
    className: "M1 GL",
    indexLeft: true,
    indexRight: true,
    status: "complet" as const,
    tutorName: "Alphonse Mbemba",
    tutorPhone: "+242 06 666 77 88",
  },
  {
    matricule: "M1-2023-067",
    name: "David Okemba",
    className: "M1 GL",
    indexLeft: false,
    indexRight: false,
    status: "non-enrole" as const,
    tutorName: "Pauline Okemba",
    tutorPhone: "+242 06 777 88 99",
  },
  {
    matricule: "M1-2023-021",
    name: "Aïcha Koné",
    className: "M1 RT",
    indexLeft: true,
    indexRight: true,
    status: "complet" as const,
    tutorName: "Salimata Koné",
    tutorPhone: "+242 06 444 55 66",
  },
  {
    matricule: "M1-2023-034",
    name: "Ibrahim Ba",
    className: "M1 RT",
    indexLeft: false,
    indexRight: false,
    status: "non-enrole" as const,
    tutorName: "Moussa Ba",
    tutorPhone: "+242 06 555 66 77",
  },
];

/** Retire le suffixe de section ("(A)", "(B)"...) d'un nom de classe précis
 * pour retrouver le niveau/groupe global auquel il appartient, ex.
 * "L3 GL (A)" → "L3 GL" - les séances (Emploi du Temps, cahier de texte)
 * ne portent que ce niveau global, pas la section précise. */
function classBase(className: string): string {
  return className.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

/** Étudiants réellement inscrits correspondant au groupe d'une séance (ex.
 * "L3 GL" retrouve les inscrits de "L3 GL (A)" et "L3 GL (B)") - la feuille
 * de présence nominative n'invente jamais de noms, elle peut simplement
 * revenir vide pour un groupe qui n'a pas d'inscrits réels en base. Prend le
 * référentiel d'inscrits en paramètre (source partagée, cf. shared-enrollment.ts)
 * plutôt que de lire enrollmentList en dur, pour rester à jour avec les
 * inscriptions faites depuis Étudiants & Classes. */
export function rosterForClass<T extends { className: string }>(group: string, roster: T[]): T[] {
  return roster.filter((e) => e.className === group || classBase(e.className) === group);
}

// Modèles réutilisables pour les SMS envoyés aux tuteurs - remplacent la
// saisie libre par un texte standard par catégorie, avec des jetons
// remplacés à l'envoi ({etudiant}, {classe}, {date}).
export type MessageTemplate = {
  id: string;
  category: "Absence" | "Retard" | "Convocation" | "Information";
  label: string;
  body: string;
};

export const messageTemplates: MessageTemplate[] = [
  {
    id: "tpl-1",
    category: "Absence",
    label: "Absence non justifiée",
    body: "eduKa : {etudiant} ({classe}) est noté(e) absent(e) le {date}. Merci de contacter la Scolarité si besoin.",
  },
  {
    id: "tpl-2",
    category: "Retard",
    label: "Retard en cours",
    body: "eduKa : {etudiant} ({classe}) est arrivé(e) en retard le {date}. 3 retards équivalent à 1 absence.",
  },
  {
    id: "tpl-3",
    category: "Convocation",
    label: "Convocation Direction",
    body: "eduKa : suite aux absences cumulées de {etudiant} ({classe}), une convocation est requise. Merci de contacter la Scolarité.",
  },
  {
    id: "tpl-4",
    category: "Information",
    label: "Information générale",
    body: "eduKa : information concernant {etudiant} ({classe}) - merci de consulter votre espace parent pour plus de détails.",
  },
];

export type AttendanceEntry = {
  date: string;
  course: string;
  type: "CM" | "TD" | "TP" | "TPE";
  status: "present" | "absent" | "retard" | "justifie";
};

/** Historique de présence par étudiant, clé = matricule - consultable depuis la fiche biométrique. */
export const studentAttendanceHistory: Record<string, AttendanceEntry[]> = {
  "L3-2023-045": [
    { date: "2024-11-12", course: "Architecture Logicielle", type: "CM", status: "present" },
    { date: "2024-11-08", course: "Développement Web Avancé", type: "TP", status: "present" },
    { date: "2024-11-05", course: "Sécurité des Systèmes", type: "TD", status: "absent" },
    { date: "2024-10-29", course: "Architecture Logicielle", type: "CM", status: "present" },
  ],
  "L3-2023-089": [
    { date: "2024-11-12", course: "Architecture Logicielle", type: "CM", status: "absent" },
    { date: "2024-11-08", course: "Développement Web Avancé", type: "TP", status: "retard" },
    { date: "2024-10-29", course: "Architecture Logicielle", type: "CM", status: "absent" },
  ],
  "L3-2023-112": [
    { date: "2024-11-11", course: "Architecture Logicielle", type: "CM", status: "present" },
    { date: "2024-11-04", course: "Architecture Logicielle", type: "CM", status: "justifie" },
    { date: "2024-10-28", course: "Développement Web Avancé", type: "TP", status: "present" },
  ],
  "L3-2023-118": [
    { date: "2024-11-11", course: "Architecture Logicielle", type: "CM", status: "present" },
    { date: "2024-11-04", course: "Architecture Logicielle", type: "CM", status: "present" },
    { date: "2024-10-28", course: "Développement Web Avancé", type: "TP", status: "retard" },
  ],
  "M1-2023-021": [
    { date: "2024-11-09", course: "Sécurité des Systèmes", type: "TD", status: "present" },
    { date: "2024-11-02", course: "Sécurité des Systèmes", type: "TD", status: "present" },
    { date: "2024-10-26", course: "Sécurité des Systèmes", type: "CM", status: "justifie" },
  ],
  "M1-2023-034": [
    { date: "2024-11-09", course: "Sécurité des Systèmes", type: "TD", status: "absent" },
    { date: "2024-11-02", course: "Sécurité des Systèmes", type: "TD", status: "absent" },
  ],
};

// Noms alignés sur enrollmentList (empreintes-biometriques) plutôt que des
// étudiants fictifs distincts, pour que la fiche individuelle d'un étudiant
// puisse croiser ses justifications avec son historique de présence.
export const justificationRequests = [
  {
    id: "ABS-2023-142",
    student: "Sarah Martin",
    className: "L3 GL (A)",
    submitted: "Il y a 2h",
    absenceDate: "12 Novembre 2024 (Matin)",
    reason: "Rendez-vous médical",
    attachments: 1,
  },
  {
    id: "ABS-2023-143",
    student: "Jean Dupont",
    className: "L3 GL (B)",
    submitted: "Hier",
    absenceDate: "4 Novembre 2024 (Journée)",
    reason: "Problème de transport",
    attachments: 1,
  },
  {
    id: "ABS-2023-144",
    student: "Ibrahim Ba",
    className: "M1 RT",
    submitted: "Hier",
    absenceDate: "9 Novembre 2024 (Après-midi)",
    reason: "Convocation officielle",
    attachments: 2,
  },
];

// Réconcilié avec enrollmentList / studentAttendanceHistory : chaque message
// correspond à un étudiant et une classe réels de l'app, pas à des noms
// inventés indépendamment (même correction que justificationRequests).
export const smsLog = [
  {
    student: "Sarah Martin",
    className: "L3 GL (A)",
    dateTime: "12 Nov, 08:15",
    type: "Absence",
    status: "delivre" as const,
  },
  {
    student: "Jean Dupont",
    className: "L3 GL (B)",
    dateTime: "4 Nov, 08:30",
    type: "Absence",
    status: "delivre" as const,
  },
  {
    student: "Ibrahim Ba",
    className: "M1 RT",
    dateTime: "9 Nov, 14:00",
    type: "Absence",
    status: "echoue" as const,
  },
  {
    student: "Thomas Leroy",
    className: "L3 GL (A)",
    dateTime: "11 Nov, 10:15",
    type: "Retard",
    status: "en-attente" as const,
  },
];

export const deliveryOverview = {
  delivered: 94,
  pending: 4,
  failed: 2,
  failedToday: 4,
};

// Bornes réelles des semestres (dates ISO), pas de simples libellés texte -
// c'est ce qui permet au calendrier de savoir dans quel semestre se trouve
// le mois affiché, plutôt que de porter un statut ("S1 en cours") figé à la
// main et potentiellement faux dès que la date change.
// holidaysCount et lastConfigured ne sont plus stockés ici : ils se dérivent
// de calendarEvents (nombre de jours fériés déclarés, dernier ajouté) côté
// page, pour ne jamais désynchroniser un compteur d'un événement supprimé.
export const academicYear = {
  current: "2024 - 2025",
  semester1: { start: "2024-09-15", end: "2025-01-31" },
  semester2: { start: "2025-02-01", end: "2025-06-30" },
};

export type CalendarEvent = { id: string; date: string; label: string; type: "ferie" | "evenement" };

export const calendarEvents: CalendarEvent[] = [
  { id: "cal-1", date: "2024-11-01", label: "Toussaint", type: "ferie" },
  { id: "cal-2", date: "2024-11-11", label: "Armistice", type: "ferie" },
  { id: "cal-3", date: "2024-11-12", label: "Conseil de classe S1", type: "evenement" },
  { id: "cal-4", date: "2024-12-21", label: "Vacances de Noël", type: "evenement" },
  { id: "cal-5", date: "2025-01-01", label: "Jour de l'An", type: "ferie" },
  { id: "cal-6", date: "2025-01-31", label: "Fin Semestre 1", type: "evenement" },
  { id: "cal-7", date: "2025-02-01", label: "Rentrée Semestre 2", type: "evenement" },
];

export const upcomingMilestones = [
  {
    title: "Fin Semestre 1",
    detail: "31 Janvier 2025",
    note: "Verrouillage des notes à 23h59.",
  },
  {
    title: "Vacances d'Hiver",
    detail: "15 Fév - 03 Mars 2025",
  },
];

export const alertThresholds = {
  level1Consecutive: 3,
  level2Cumulative: 5,
  channels: { email: true, sms: true, mobileApp: true },
  lateTolerance: "10 minutes",
  lateConversion: "Après 3 retards = 1 absence",
};

// --- Direction Pédagogique ---


// Heures enseignées par semaine (pas un cumul) : fluctue naturellement d'une
// semaine à l'autre (Sem 3 = semaine allégée), contrairement à un pourcentage
// d'avancement qui ne peut que croître - c'est justement ce qui permet à la
// courbe d'onduler sans mentir sur ce qu'elle représente.
export const weeklyTeachingLoad = {
  labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4", "Sem 5", "Sem 6"],
  actual: [18, 23, 11, 21, 25, 17],
  projected: [20, 20, 12, 22, 22, 20],
};

export const directionEvents = [
  {
    title: "Réunion Pédagogique",
    detail: "Avril 2 · 09:00 - 12:00",
    location: "Salle A12",
    tone: "accent" as const,
  },
  {
    title: "Workshop Enseignants",
    detail: "Avril 5 · 14:00 - 16:00",
    location: "Amphi B",
    tone: "warning" as const,
  },
];

export const timetableWeek = {
  label: "Semaine 42 : 16 Oct - 21 Oct",
  days: [
    { label: "Lundi", date: "16 Oct" },
    { label: "Mardi", date: "17 Oct" },
    { label: "Mercredi", date: "18 Oct" },
    { label: "Jeudi", date: "19 Oct" },
    { label: "Vendredi", date: "20 Oct" },
  ],
  slots: ["08:00 - 10:00", "10:00 - 12:00", "13:00 - 15:00"],
};

export type TimetableSession = {
  id: string;
  day: number;
  slot: number;
  type: "CM" | "TD" | "TP";
  title: string;
  teacher: string;
  room: string;
  // Une classe précise (le TD/TP d'une promotion donnée), ou plusieurs classes
  // jointes par " + " pour un CM mutualisé - même convention que EcueGroup.classe
  // dans les Affectations, pour rester cohérent entre les deux pages.
  classe: string;
  semester: "S1" | "S2";
  color: "accent" | "violet" | "success";
  // Rattache le créneau à une année académique réelle (même référentiel que
  // academicYears, cf. Affectations) - sans ce champ, l'Emploi du Temps ne
  // pouvait représenter qu'une seule version de S1/S2, sans possibilité de
  // préparer l'année suivante à l'avance ni de consulter les années passées.
  academicYear: string;
};

// Classes réellement enseignées par département - sert à la fois de filtre
// "Niveau" dans l'Emploi du temps et de source pour le champ Classe des
// Affectations, pour que les deux pages parlent du même référentiel.
export const departmentClasses: Record<string, string[]> = {
  "Génie Logiciel": ["L3 GL", "M1 GL"],
  "Réseaux & Télécoms": ["L2 RT", "M1 RT"],
};

// Capacité réelle des salles - une affectation de créneau qui dépasse l'effectif
// de la classe sur la capacité de la salle doit être bloquée, comme dans un vrai
// système de gestion d'emploi du temps.
export const rooms = [
  { name: "Amphi A", capacity: 120 },
  { name: "Amphi B", capacity: 100 },
  { name: "Salle 102", capacity: 40 },
  { name: "Salle 204", capacity: 40 },
  { name: "Labo Info 1", capacity: 24 },
  { name: "Labo Info 2", capacity: 24 },
];

// Les créneaux reprennent les mêmes enseignants et les mêmes ECUE que les
// Affectations Pédagogiques (teacherRoster / ecuePrograms) - l'emploi du temps
// est la mise en séances de ce qui a été affecté, pas un référentiel séparé.
export const timetableSessions: TimetableSession[] = [
  { id: "ts-1", day: 0, slot: 0, type: "CM", title: "Algorithmique Avancée", teacher: "Dr. M. Ndiaye", room: "Amphi A", classe: "L3 GL", semester: "S1", color: "accent", academicYear: "2024-2025" },
  { id: "ts-2", day: 2, slot: 0, type: "TD", title: "Algorithmique Avancée (Groupe A)", teacher: "Mme. S. Diop", room: "Salle 204", classe: "L3 GL", semester: "S1", color: "violet", academicYear: "2024-2025" },
  { id: "ts-3", day: 3, slot: 0, type: "TD", title: "Algorithmique Avancée (Groupe B)", teacher: "Dr. K. Sow", room: "Salle 102", classe: "L3 GL", semester: "S1", color: "violet", academicYear: "2024-2025" },
  { id: "ts-4", day: 0, slot: 1, type: "CM", title: "Architecture Logicielle (Mutualisé)", teacher: "Prof. K. Sylla", room: "Amphi B", classe: "M1 GL + M1 RT", semester: "S1", color: "accent", academicYear: "2024-2025" },
  { id: "ts-5", day: 1, slot: 1, type: "TP", title: "Architecture Logicielle", teacher: "Dr. M. Ndiaye", room: "Labo Info 1", classe: "M1 GL", semester: "S1", color: "success", academicYear: "2024-2025" },
  { id: "ts-6", day: 2, slot: 1, type: "TP", title: "Architecture Logicielle", teacher: "Dr. Touré", room: "Labo Info 2", classe: "M1 RT", semester: "S1", color: "success", academicYear: "2024-2025" },
  { id: "ts-7", day: 0, slot: 0, type: "CM", title: "Réseaux Avancés", teacher: "Dr. A. Fall", room: "Amphi A", classe: "L2 RT", semester: "S2", color: "accent", academicYear: "2024-2025" },
  { id: "ts-8", day: 1, slot: 0, type: "TP", title: "Réseaux Avancés (Groupe 1)", teacher: "M. Fall", room: "Labo Info 1", classe: "L2 RT", semester: "S2", color: "success", academicYear: "2024-2025" },
  { id: "ts-9", day: 2, slot: 0, type: "TP", title: "Réseaux Avancés (Groupe 2)", teacher: "Dr. Touré", room: "Labo Info 2", classe: "L2 RT", semester: "S2", color: "success", academicYear: "2024-2025" },

  // Année archivée - reprend les mêmes ECUE/enseignants que
  // ecueProgramsArchive["2023-2024"] (GL-301/GL-401/RT-210), pas une
  // nouvelle donnée inventée, pour que l'Emploi du Temps consulté en lecture
  // seule raconte la même histoire que les Affectations de cette année-là.
  { id: "ts-archive-1", day: 0, slot: 0, type: "CM", title: "Algorithmique Avancée", teacher: "Dr. M. Ndiaye", room: "Amphi A", classe: "L3 GL", semester: "S1", color: "accent", academicYear: "2023-2024" },
  { id: "ts-archive-2", day: 0, slot: 1, type: "CM", title: "Architecture Logicielle", teacher: "Prof. K. Sylla", room: "Amphi B", classe: "M1 GL", semester: "S1", color: "accent", academicYear: "2023-2024" },
  { id: "ts-archive-3", day: 1, slot: 0, type: "CM", title: "Réseaux Avancés", teacher: "Dr. A. Fall", room: "Amphi A", classe: "L2 RT", semester: "S2", color: "accent", academicYear: "2023-2024" },
];

export const schedulingConflicts = [
  {
    id: "conflict-1",
    type: "teacher" as const,
    title: "Prof. Ndiaye",
    label: "Double Réservation",
    dateRange: "15 Nov, 08:00 - 10:00",
    rows: [
      { label: "ECUE 101 - Mathématiques", value: "Salle A201" },
      { label: "ECUE 102 - Physique", value: "Salle B104" },
    ],
  },
  {
    id: "conflict-2",
    type: "room" as const,
    title: "Salle C302",
    label: "Capacité Dépassée",
    dateRange: "16 Nov, 14:00 - 16:00",
    rows: [
      { label: "Étudiants Assignés", value: "45" },
      { label: "Capacité de la Salle", value: "30" },
    ],
  },
];

export const upcomingPriorities = [
  { title: "Vérifier les disponibilités enseignants", detail: "14:00 - 15:00", badge: "Aujourd'hui" },
];

// Exceptions enseignants - absences/indisponibilités déclarées qui impactent
// l'emploi du temps déjà publié, distinctes des conflits (qui sont des
// erreurs de planification, pas des aléas côté enseignant).
export const teacherExceptions = [
  {
    id: "exc-1",
    teacher: "Dr. M. Ndiaye",
    type: "Absence" as const,
    dateRange: "8 Nov, journée",
    reason: "Congé maladie - 2 séances (GL-301) à reprogrammer.",
  },
  {
    id: "exc-2",
    teacher: "Dr. A. Fall",
    type: "Indisponibilité" as const,
    dateRange: "14 Nov, 08:00 - 12:00",
    reason: "Jury de soutenance externe - TP Réseaux Avancés à décaler.",
  },
];

// Une ECUE réunit plusieurs groupes (CM mutualisé, TD/TP dédoublés) qui peuvent
// chacun avoir un intervenant distinct du responsable de l'UE - comme dans une
// maquette pédagogique réelle où le cours magistral et les groupes de TD/TP
// n'ont pas forcément le même chargé. Un groupe porte une "classe" : soit une
// classe précise (le TD/TP d'une promotion donnée), soit "Toutes" pour un CM
// mutualisé entre plusieurs classes.
export type EcueGroup = {
  label: string;
  type: "CM" | "TD" | "TP";
  teacher: string;
  studentsCount: number;
  hours: number;
  classe: string;
};

// Le syllabus (chapitres, heures prévues, description) est la référence de la
// maquette, commune à toutes les classes qui suivent l'ECUE. En revanche,
// l'avancement réel (heures faites, validation) est propre à chaque classe :
// deux promotions qui suivent la même ECUE progressent à des rythmes
// différents, avec des séances distinctes - c'est cette réalité qu'un
// avancement unique et global à l'ECUE ne pouvait pas représenter.
export type EcueChapter = { title: string; hours: number; description: string };
export type ClassProgress = { level: string; validated: boolean; doneHours: Record<string, number> };

export const ecuePrograms = [
  {
    code: "GL-301",
    name: "Algorithmique Avancée",
    department: "Génie Logiciel",
    teacher: "Dr. M. Ndiaye", // Responsable de l'ECUE (maquette, syllabus, validation)
    classes: ["L3 GL"],
    semester: "S1" as const,
    credits: 4,
    hours: 45,
    groups: [
      { label: "CM - Amphi", type: "CM", teacher: "Dr. M. Ndiaye", studentsCount: 70, hours: 20, classe: "L3 GL" },
      { label: "TD Groupe A", type: "TD", teacher: "Mme. S. Diop", studentsCount: 35, hours: 12.5, classe: "L3 GL" },
      { label: "TD Groupe B", type: "TD", teacher: "Dr. K. Sow", studentsCount: 35, hours: 12.5, classe: "L3 GL" },
    ] as EcueGroup[],
    syllabus: [
      { title: "Chapitre 1 : Introduction aux Graphes", hours: 6, description: "Définitions de base, représentation mémoire, parcours en largeur et profondeur." },
      { title: "Chapitre 2 : Arbres Couvrants", hours: 8, description: "Algorithmes de Kruskal et Prim, applications réseaux." },
      { title: "Chapitre 3 : Plus Courts Chemins", hours: 12, description: "Dijkstra, Bellman-Ford et cas d'usage." },
    ] as EcueChapter[],
    progress: [
      {
        level: "L3 GL",
        validated: false,
        doneHours: {
          "Chapitre 1 : Introduction aux Graphes": 6,
          "Chapitre 2 : Arbres Couvrants": 5,
          "Chapitre 3 : Plus Courts Chemins": 0,
        },
      },
    ] as ClassProgress[],
  },
  {
    // ECUE mutualisée : ouverte à deux classes différentes (élective GL/RT),
    // avec un CM commun mais un avancement suivi indépendamment par classe.
    code: "GL-401",
    name: "Architecture Logicielle",
    department: "Génie Logiciel",
    teacher: "Prof. K. Sylla",
    classes: ["M1 GL", "M1 RT"],
    semester: "S1" as const,
    credits: 6,
    hours: 60,
    groups: [
      { label: "CM - Amphi (Mutualisé)", type: "CM", teacher: "Prof. K. Sylla", studentsCount: 80, hours: 40, classe: "Toutes" },
      { label: "TP M1 GL", type: "TP", teacher: "Dr. M. Ndiaye", studentsCount: 40, hours: 20, classe: "M1 GL" },
      { label: "TP M1 RT", type: "TP", teacher: "Dr. Touré", studentsCount: 40, hours: 20, classe: "M1 RT" },
    ] as EcueGroup[],
    syllabus: [
      { title: "Chapitre 1 : Styles Architecturaux", hours: 10, description: "Monolithe, microservices, architecture hexagonale." },
      { title: "Chapitre 2 : Patrons de Conception", hours: 14, description: "Patrons créationnels, structurels et comportementaux." },
    ] as EcueChapter[],
    progress: [
      {
        level: "M1 GL",
        validated: true,
        doneHours: { "Chapitre 1 : Styles Architecturaux": 10, "Chapitre 2 : Patrons de Conception": 14 },
      },
      {
        level: "M1 RT",
        validated: false,
        doneHours: { "Chapitre 1 : Styles Architecturaux": 8, "Chapitre 2 : Patrons de Conception": 0 },
      },
    ] as ClassProgress[],
  },
  {
    code: "RT-210",
    name: "Réseaux Avancés",
    department: "Réseaux & Télécoms",
    teacher: "Dr. A. Fall",
    classes: ["L2 RT"],
    semester: "S2" as const,
    credits: 5,
    hours: 50,
    groups: [
      { label: "CM - Amphi", type: "CM", teacher: "Dr. A. Fall", studentsCount: 60, hours: 20, classe: "L2 RT" },
      { label: "TP Groupe 1", type: "TP", teacher: "M. Fall", studentsCount: 30, hours: 15, classe: "L2 RT" },
      { label: "TP Groupe 2", type: "TP", teacher: "Dr. Touré", studentsCount: 30, hours: 15, classe: "L2 RT" },
    ] as EcueGroup[],
    syllabus: [
      { title: "Chapitre 1 : Routage Dynamique", hours: 12, description: "OSPF, BGP et convergence réseau." },
    ] as EcueChapter[],
    progress: [
      { level: "L2 RT", validated: false, doneHours: { "Chapitre 1 : Routage Dynamique": 12 } },
    ] as ClassProgress[],
  },
];

// Corps enseignant mobilisable par la Direction pour affecter/réaffecter une ECUE.
// La Direction est seule responsable de ce lien Enseignant ↔ ECUE ↔ Classe ↔ Semestre,
// et arbitre la charge de chacun par rapport à son service dû (statutaire ou vacataire),
// comme dans le suivi de charge d'un grand établissement.
export const teacherRoster = [
  { name: "Dr. M. Ndiaye", department: "Génie Logiciel", statut: "Permanent" as const, serviceDu: 192 },
  { name: "Prof. K. Sylla", department: "Génie Logiciel", statut: "Permanent" as const, serviceDu: 192 },
  { name: "Mme. S. Diop", department: "Génie Logiciel", statut: "Vacataire" as const, serviceDu: 96 },
  { name: "Dr. K. Sow", department: "Génie Logiciel", statut: "Vacataire" as const, serviceDu: 96 },
  { name: "Dr. A. Fall", department: "Réseaux & Télécoms", statut: "Permanent" as const, serviceDu: 192 },
  { name: "Dr. Touré", department: "Réseaux & Télécoms", statut: "Permanent" as const, serviceDu: 192 },
  { name: "M. Fall", department: "Réseaux & Télécoms", statut: "Vacataire" as const, serviceDu: 96 },
];

// Vue historique par année académique : les années passées sont consultables
// mais figées (archive), seule l'année en cours est éditable par la Direction.
// Le premier élément est toujours dérivé de academicYear.current (déclaré
// plus haut) - jamais un second libellé écrit à la main, qui a fini par
// diverger (espaces différents, jusqu'à une année différente ailleurs).
export const academicYears = [academicYear.current.replace(/\s*-\s*/, "-"), "2023-2024"] as const;

export const ecueProgramsArchive: Record<string, { code: string; name: string; department: string; teacher: string; level: string; semester: "S1" | "S2"; credits: number; hours: number; doneHours: number }[]> = {
  "2023-2024": [
    { code: "GL-301", name: "Algorithmique Avancée", department: "Génie Logiciel", teacher: "Dr. M. Ndiaye", level: "L3 GL", semester: "S1", credits: 4, hours: 45, doneHours: 45 },
    { code: "GL-401", name: "Architecture Logicielle", department: "Génie Logiciel", teacher: "Prof. K. Sylla", level: "M1 GL", semester: "S1", credits: 6, hours: 60, doneHours: 60 },
    { code: "RT-210", name: "Réseaux Avancés", department: "Réseaux & Télécoms", teacher: "Dr. A. Fall", level: "L2 RT", semester: "S2", credits: 5, hours: 50, doneHours: 47 },
  ],
};

export const semesterProgress = {
  labels: ["Sep", "Oct", "Nov", "Dec", "Jan"],
  actual: [10, 32, 48, 58, 68],
  projected: [15, 38, 58, 78, 95],
};

export const pedagogicalAlerts = [
  {
    title: "Retard Critique - Systèmes d'Exploitation",
    detail: "Déficit de 20h. Action requise pour reprogrammation.",
    tone: "danger" as const,
  },
  {
    title: "Absence Enseignant",
    detail: "Dr. M. Ndiaye absent le 08 Nov.",
    tone: "neutral" as const,
  },
];

export const pedagogicalActivity = [
  {
    text: "Séance Validée",
    meta: "Bases de Données Réparties - 3h · Il y a 2 heures",
  },
  {
    text: "Mise à jour Planning",
    meta: "Génie Logiciel déplacé à Vendredi · Hier à 14:30",
  },
];


// --- Enseignant ---

export const incidentSessionOptions = [
  "L3 GL - Algorithmique Avancée (08:30 - 10:30)",
  "L2 RT - Développement Web Avancé (10:45 - 12:45)",
  "M1 SSI - Sécurité des Systèmes (14:00 - 17:00)",
];

export const incidentTypeOptions = [
  "Matériel pédagogique",
  "Réseau / Connexion",
  "Salle / Infrastructure",
  "Autre",
];

export const urgencyLevels = [
  { value: "faible", label: "Faible", detail: "Non bloquant", tone: "success" as const },
  { value: "moyen", label: "Moyen", detail: "Gênant", tone: "warning" as const },
  { value: "eleve", label: "Élevé", detail: "Bloquant", tone: "danger" as const },
];

export const plannedInterventions = [
  { title: "Maintenance Réseau", detail: "Bâtiment A - 14:00" },
];

export const technicalContacts = [{ name: "Support IT", detail: "Poste 404" }];

export const teacherWeekLabel = "Semaine 42";

export type TeacherSession = {
  id: string;
  time: string;
  endTime: string;
  title: string;
  type: "CM" | "TD" | "TP";
  status: "validee" | "en-attente" | "a-venir";
  group: string;
  room: string;
};

export const teacherSessionDays: { day: string; sessions: TeacherSession[] }[] = [
  {
    day: "Lundi 16 Octobre",
    sessions: [
      { id: "s1", time: "08:30", endTime: "10:30", title: "Architecture Logicielle (CM)", type: "CM", status: "validee", group: "L3 GL", room: "Amphi B" },
      { id: "s2", time: "10:45", endTime: "12:45", title: "Développement Web Avancé (TP)", type: "TP", status: "en-attente", group: "L2 RT - Grp 1", room: "Labo 4" },
    ],
  },
  {
    day: "Mardi 17 Octobre",
    sessions: [
      { id: "s3", time: "14:00", endTime: "17:00", title: "Sécurité des Systèmes (TD)", type: "TD", status: "a-venir", group: "M1 SSI", room: "Salle 204" },
    ],
  },
];

export const sessionSheet = {
  title: "Développement Web Avancé",
  group: "L2 RT - Grp 1",
  room: "Labo 4",
  plannedStart: "10:45",
  plannedEnd: "12:45",
  actualStart: "10:50",
  actualEnd: "12:45",
  sessionType: "Travaux Pratiques",
  studentsPresent: 27,
  studentsTotal: 30,
  chapters: [
    { title: "Ch 3 : React Hooks (Rappels)", detail: "useState, useEffect", done: true },
    { title: "Ch 4 : Gestion d'état complexe", detail: "useReducer & Context API", done: true },
    { title: "Mini-projet pratique", detail: "", done: false },
  ],
};

export const institutEvents = [
  { day: "18", month: "OCT", title: "Conseil Pédagogique", detail: "14:00 - Salle Réunion A", urgent: false },
  { day: "20", month: "OCT", title: "Fin saisie notes CC1", detail: "Date limite : 23h59", urgent: true },
];

export const teacherActivity = [
  { text: "Pointage biométrique (Entrée) enregistré avec succès.", meta: "Aujourd'hui, 08:15" },
  { text: 'Validation de la séance "Réseaux (CM)" effectuée.', meta: "Ven 13 Oct, 16:30" },
];

// `chapters`/`globalProgress` ne sont plus stockés ici : ils sont calculés en
// direct depuis le cahier de texte via computeEcueProgress (lib/shared-sessions.ts)
// partout où ils sont affichés (avancement-pédagogique, dashboard enseignant) -
// une seule source de vérité, jamais deux nombres qui pourraient diverger.
export const teacherEcueProgress = {
  code: "GL-301",
  name: "Algorithmie Avancée",
  semester: "Semestre 2 • 2023-2024",
  rhythm: {
    labels: ["Sem 1", "Sem 4", "Aujourd'hui", "Fin Prévue"],
    actual: [8, 38, 55, 55],
    projected: [10, 45, 68, 100],
    current: 2.5,
    required: 3.2,
    endEstimate: "12 Juin (Retard 1 sem)",
  },
};

export const teacherUpcomingSessions = [
  { day: "Auj", date: "14", title: "GL-301 - TD", detail: "14:00 - 15:30 · Salle B201", active: true },
  { day: "Jeu", date: "16", title: "GL-301 - Cours", detail: "09:00 - 12:00 · Amphi A", active: false },
];

export const teacherEcueActivity = [
  { text: "Chapitre 1 validé", meta: "Marqué comme terminé par vos soins. · Il y a 2 heures" },
  { text: "Présences validées", meta: "Séance TD GL-301 (23/25 présents) · Hier, 16:30" },
];

// --- Bureau de Classe ---

export const bureauGreeting = { firstName: "Amadou", className: "L3 Génie Logiciel" };

export const todaySchedule = [
  { time: "08:00", endTime: "10:00", title: "Algorithme", room: "Salle B102", status: "confirmee" as const },
  { time: "10:00", endTime: "12:00", title: "TP Java", room: "Labo Informatique 3", status: "a-confirmer" as const },
  { time: "14:00", endTime: "16:00", title: "Architecture", room: "Amphi A", status: "a-confirmer" as const },
];

export const bureauUpcomingEvents = [
  { day: "06", month: "OCT", title: "Réunion Bureau de Classe", detail: "10:00 - Salle Réunion B" },
  { day: "09", month: "OCT", title: "Remise des notes", detail: "Scolarité Centrale" },
];

export const bureauRecentActivity = [
  { title: "Séance Confirmée", detail: "Base de données", meta: "Il y a 2 heures" },
];

export const sessionsToConfirmList = [
  { id: "algo", label: "Algo Avancée", time: "08:00 - 10:00", room: "Salle C105", state: "done" as const },
  { id: "tpjava", label: "TP Java", time: "10:00 - 12:00", room: "Salle B201", state: "active" as const },
  { id: "sysexp", label: "Sys. d'Exploitation", time: "14:00 - 16:00", room: "Amphi A", state: "upcoming" as const },
];

export const confirmSessionSheet = {
  title: "TP Java",
  className: "L3 GL",
  courseTypes: ["CM", "TD", "TP", "TPE"] as const,
  selectedType: "TP" as const,
  chapters: [
    { title: "Chapitre 2 - Héritage", done: true },
    { title: "Chapitre 3 - Interfaces", done: true },
    { title: "Chapitre 4 - Exceptions", done: false },
  ],
  studentsPresent: 32,
  studentsTotal: 35,
  actualEndTime: "12:05 PM",
};

export const todaySessionsRail = [
  { time: "08:00 - 10:00", status: "Terminé", title: "Algo Avancée", room: "Salle C105", state: "done" as const },
  { time: "10:00 - 12:00", status: "En cours", title: "TP Java", room: "Salle B201", state: "active" as const },
  { time: "14:00 - 16:00", status: "", title: "Sys. d'Exploitation", room: "Amphi A", state: "upcoming" as const },
];

export const recentScans = [
  { name: "Kouamé Marc", detail: "Validé à 10:04", ok: true },
  { name: "Bamba Awa", detail: "Validé à 09:58", ok: true },
  { name: "Touré Jean", detail: "Échec biométrique 09:55", ok: false },
];

export const mandateInfo = {
  name: "Amadou Fall",
  badge: "Chef de classe",
  title: "Représentant Principal",
  className: "L3 Génie Logiciel",
  period: "Sept 2025 - Juin 2026",
};

export const bureauMembers = [
  { name: "Ibrahim Ba", role: "Adjoint" },
  { name: "Kadiatou Diallo", role: "Secrétaire" },
];

export const bureauActionHistory = [
  { text: "Séance confirmée - Architecture Logicielle", meta: "Amadou Fall · Hier, 16:05" },
  { text: "Présence manuelle saisie - 32/35 présents", meta: "Ibrahim Ba · Lundi, 14:10" },
  { text: "Incident signalé - Vidéoprojecteur HS (Salle 104)", meta: "Amadou Fall · Vendredi, 09:20" },
];

export const bureauIncidentSessionOptions = ["Architecture Logicielle - Salle 104 (En cours)"];
export const bureauIncidentTypeOptions = ["Matériel défaillant", "Salle indisponible", "Autre"];
export const bureauSeverityLevels = ["Faible", "Moyen", "Critique"] as const;

export const planningExceptionSessions = ["Bases de Données (Jeu 14:00)"];
