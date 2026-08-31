// Données de démonstration statiques — pas encore branchées à une API.

export const dashboardStats = {
  studentsEnrolled: { value: 1248, trend: "+2%" },
  activeAccounts: { value: 1190, total: 1248 },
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

export const pendingJustificationRequests = [
  {
    id: "ABS-2023-142",
    student: "Lucas Martin",
    className: "BTS SIO 1",
    absenceDate: "23 Oct 2023",
    reason: "Médical",
  },
  {
    id: "ABS-2023-141",
    student: "Emma Dubois",
    className: "Licence Pro 3",
    absenceDate: "22 Oct 2023",
    reason: "Transport",
  },
];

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

// Un département se décline en parcours (filières), chacun portant ses propres
// classes/promotions — hiérarchie Département > Parcours > Classe, alignée sur
// l'organisation réelle d'une direction des études (elle définit la structure ;
// la Scolarité ne fait qu'y inscrire des étudiants, cf. lib/calendar.ts pour le
// même principe appliqué aux dates).
export type ParcoursClass = { name: string; students: number };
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
          { name: "L3 GL (A)", students: 32 },
          { name: "L3 GL (B)", students: 28 },
        ],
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
        classes: [{ name: "M1 RT", students: 25 }],
      },
    ],
  },
];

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
    email: "m.dubois@cfi-ciras.edu",
    role: "Scolarité",
    status: "actif" as const,
    lastLogin: "Aujourd'hui, 08:42",
  },
  {
    name: "Alain Lambert",
    email: "a.lambert@cfi-ciras.edu",
    role: "Direction",
    status: "actif" as const,
    lastLogin: "Hier, 17:30",
  },
  {
    name: "Sophie Martin",
    email: "s.martin@cfi-ciras.edu",
    role: "Enseignant",
    status: "inactif" as const,
    lastLogin: "Il y a 3 jours",
  },
  {
    name: "Lucas Kone",
    email: "l.kone@etu.cfi-ciras.edu",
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

export const enrollmentList = [
  {
    matricule: "L3-2023-045",
    name: "Thomas Leroy",
    indexLeft: true,
    indexRight: true,
    status: "complet" as const,
  },
  {
    matricule: "L3-2023-089",
    name: "Sarah Martin",
    indexLeft: false,
    indexRight: false,
    status: "non-enrole" as const,
  },
  {
    matricule: "L3-2023-112",
    name: "Jean Dupont",
    indexLeft: true,
    indexRight: false,
    status: "incomplet" as const,
  },
];

export const justificationRequests = [
  {
    id: "ABS-2023-142",
    student: "Marie Laurent",
    className: "BTS SIO 1",
    submitted: "Il y a 2h",
    absenceDate: "12 Octobre 2023 (Matin)",
    reason: "Rendez-vous médical",
    attachments: 1,
  },
  {
    id: "ABS-2023-143",
    student: "Thomas Dubois",
    className: "Bachelor 2",
    submitted: "Hier",
    absenceDate: "11 Octobre 2023 (Journée)",
    reason: "Problème de transport",
    attachments: 1,
  },
  {
    id: "ABS-2023-144",
    student: "Sophie Ahmed",
    className: "Mastère 1",
    submitted: "Hier",
    absenceDate: "11 Octobre 2023 (Après-midi)",
    reason: "Convocation officielle",
    attachments: 2,
  },
];

export const smsLog = [
  {
    student: "Jean Dupont",
    className: "Terminale S1",
    dateTime: "12 Oct, 08:15",
    type: "Absence",
    status: "delivre" as const,
  },
  {
    student: "Marie Laurent",
    className: "Première ES",
    dateTime: "12 Oct, 08:30",
    type: "Retard",
    status: "en-attente" as const,
  },
  {
    student: "Karim Benali",
    className: "Seconde 3",
    dateTime: "11 Oct, 14:00",
    type: "Information",
    status: "echoue" as const,
  },
  {
    student: "Sophie Martin",
    className: "Terminale L",
    dateTime: "11 Oct, 10:15",
    type: "Absence",
    status: "delivre" as const,
  },
];

export const deliveryOverview = {
  delivered: 94,
  pending: 4,
  failed: 2,
  failedToday: 4,
};

export const academicYear = {
  current: "2024 - 2025",
  status: "S1 en cours",
  holidaysCount: 14,
  lastConfigured: "Pâques",
  semester1: "15 Sep - 31 Jan",
  semester2: "01 Fév - 30 Jui",
};

export type CalendarEvent = { date: string; label: string; tone: "danger" | "accent" };

export const calendarEvents: CalendarEvent[] = [
  { date: "2024-11-01", label: "Toussaint", tone: "danger" },
  { date: "2024-11-11", label: "Armistice", tone: "danger" },
  { date: "2024-11-12", label: "Conseil de classe S1", tone: "accent" },
  { date: "2024-12-21", label: "Vacances de Noël", tone: "accent" },
  { date: "2025-01-01", label: "Jour de l'An", tone: "danger" },
  { date: "2025-01-31", label: "Fin Semestre 1", tone: "accent" },
  { date: "2025-02-01", label: "Rentrée Semestre 2", tone: "accent" },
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

export const directionDashboardStats = {
  activeEcue: 42,
  plannedSessions: 128,
  conflicts: 3,
  ecueAtRisk: 5,
};

export const ecueProgressChart = {
  labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4", "Sem 5", "Sem 6"],
  actual: [8, 22, 34, 44, 52, 55],
  projected: [16, 32, 48, 64, 80, 96],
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
  day: number;
  slot: number;
  type: "CM" | "TD" | "TP";
  title: string;
  teacher: string;
  room: string;
  color: "accent" | "violet" | "success" | "warning";
  conflict?: boolean;
};

// Capacité réelle des salles — une affectation de créneau qui dépasse l'effectif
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

export const timetableSessions: TimetableSession[] = [
  { day: 0, slot: 0, type: "CM", title: "Architecture des Ordinateurs", teacher: "Dr. Koffi", room: "Amphi A", color: "accent" },
  { day: 2, slot: 0, type: "TD", title: "Mathématiques Discrètes", teacher: "M. Sylla", room: "Salle 204", color: "violet" },
  { day: 3, slot: 0, type: "CM", title: "Architecture des Ordinateurs", teacher: "Dr. Koffi", room: "Amphi A", color: "accent" },
  { day: 0, slot: 1, type: "TP", title: "Programmation C++", teacher: "Mme. Diallo", room: "Labo Info 1", color: "success" },
  { day: 1, slot: 1, type: "CM", title: "Bases de Données", teacher: "Dr. Ndoye", room: "Salle 102", color: "warning" },
  { day: 2, slot: 1, type: "TD", title: "Bases de Données", teacher: "Dr. Ndoye", room: "Salle 102", color: "warning", conflict: true },
  { day: 4, slot: 1, type: "TP", title: "Programmation C++", teacher: "M. Traoré", room: "Labo Info 2", color: "success" },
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

// Une ECUE réunit plusieurs groupes (CM mutualisé, TD/TP dédoublés) qui peuvent
// chacun avoir un intervenant distinct du responsable de l'UE — comme dans une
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
// différents, avec des séances distinctes — c'est cette réalité qu'un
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
export const academicYears = ["2024-2025", "2023-2024"] as const;

export const ecueProgramsArchive: Record<string, { code: string; name: string; department: string; teacher: string; level: string; semester: "S1" | "S2"; credits: number; hours: number; doneHours: number }[]> = {
  "2023-2024": [
    { code: "GL-301", name: "Algorithmique Avancée", department: "Génie Logiciel", teacher: "Dr. M. Ndiaye", level: "L3 GL", semester: "S1", credits: 4, hours: 45, doneHours: 45 },
    { code: "GL-401", name: "Architecture Logicielle", department: "Génie Logiciel", teacher: "Prof. K. Sylla", level: "M1 GL", semester: "S1", credits: 6, hours: 60, doneHours: 60 },
    { code: "RT-210", name: "Réseaux Avancés", department: "Réseaux & Télécoms", teacher: "Dr. A. Fall", level: "L2 RT", semester: "S2", credits: 5, hours: 50, doneHours: 47 },
  ],
};

export const hoursTracking = [
  {
    ecue: "Architecture Logicielle Avancée",
    code: "GL-M1-S1",
    teacher: "Dr. Touré",
    planned: 45,
    done: 30,
    remaining: 15,
    progress: 66,
  },
  {
    ecue: "Sécurité des Systèmes",
    code: "RT-L3-S5",
    teacher: "Prof. Ndiaye",
    planned: 60,
    done: 15,
    remaining: 45,
    progress: 25,
  },
  {
    ecue: "Algorithmique Distribuée",
    code: "GL-M2-S3",
    teacher: "M. Fall",
    planned: 30,
    done: 30,
    remaining: 0,
    progress: 100,
  },
];

export const semesterProgress = {
  labels: ["Sep", "Oct", "Nov", "Dec", "Jan"],
  actual: [10, 32, 48, 58, 68],
  projected: [15, 38, 58, 78, 95],
  projectedEndDate: "15 Juin 2026",
  totalHoursDone: 450,
  totalHoursPlanned: 600,
  hoursLate: 24,
  hoursLateSubjects: 3,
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

export const ecueDetails = [
  { ecue: "Algorithmique Avancée", teacher: "Dr. M. Ndiaye", planned: 45, done: 32, status: "en-cours" as const },
  { ecue: "Bases de Données Réparties", teacher: "Prof. A. Fall", planned: 30, done: 30, status: "complete" as const },
  { ecue: "Systèmes d'Exploitation", teacher: "Mme. S. Diop", planned: 60, done: 40, status: "en-retard" as const },
  { ecue: "Génie Logiciel", teacher: "Dr. K. Sow", planned: 45, done: 15, status: "en-cours" as const },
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

export const incidentHistory = [
  { date: "Aujourd'hui, 09:45", type: "Vidéoprojecteur HS", room: "Amphi B", status: "ouvert" as const },
  { date: "12 Nov 2023", type: "Panne de climatisation", room: "Salle 302", status: "traite" as const },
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

export const teacherEcueProgress = {
  code: "GL-301",
  name: "Algorithmie Avancée",
  semester: "Semestre 2 • 2023-2024",
  globalProgress: 68,
  chapters: [
    { status: "done" as const, title: "1. Complexité Algorithmique", detail: "Notations O, Omega, Theta", planned: 4.5, done: 4.5 },
    { status: "current" as const, title: "2. Structures de Données Avancées", detail: "Arbres AVL, Graphes, Tas", planned: 9, done: 6 },
    { status: "upcoming" as const, title: "3. Algorithmes sur les Graphes", detail: "Dijkstra, Bellman-Ford, A*", planned: 6, done: null },
  ],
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

export const attendanceValidations = [
  {
    id: "v1",
    status: "a-valider" as const,
    dateRange: "Hier, 14:00 - 17:00",
    title: "L3 GL - Algorithmique Avancée",
    submittedBy: "Bureau de Classe (Amadou Fall)",
    presentCount: 32,
    total: 35,
    students: [
      { name: "Mamadou Diop", present: true },
      { name: "Fatou Sy", present: false },
      { name: "Ibrahim Ba", present: true },
    ],
  },
  {
    id: "v2",
    status: "verrouille" as const,
    dateRange: "Ce matin, 08:00 - 10:00",
    title: "M1 GL - Architecture Logicielle",
    submittedBy: "Vous-même",
    presentCount: 0,
    total: 0,
    students: [],
  },
];

export const weeklyAttendanceRate = 94;

// --- Bureau de Classe ---

export const bureauGreeting = { firstName: "Amadou", className: "L3 Génie Logiciel" };

export const bureauStats = {
  sessionsToConfirm: 3,
  manualAttendancePending: 12,
  openIncidents: 1,
};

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

export const bureauIncidentSessionOptions = ["Architecture Logicielle - Salle 104 (En cours)"];
export const bureauIncidentTypeOptions = ["Matériel défaillant", "Salle indisponible", "Autre"];
export const bureauSeverityLevels = ["Faible", "Moyen", "Critique"] as const;

export const bureauIncidentHistory = [
  { date: "12 Nov, 09:15", type: "Absence non justifiée", room: "Amphi A", status: "traite" as const },
  { date: "14 Nov, 14:30", type: "Matériel défaillant", room: "Salle 104", status: "ouvert" as const },
  { date: "02 Nov, 10:00", type: "Conflit horaire", room: "Labo C", status: "traite" as const },
];

export const planningExceptionSessions = ["Bases de Données (Jeu 14:00)"];

export const manualAttendanceSessionLabel = "Algorithme L3 GL - Hier (14:00 - 16:00)";

export const manualAttendanceStudents = [
  { matricule: "L3GL-2023-042", name: "Amadou Fall", isSelf: true, present: false },
  { matricule: "L3GL-2023-018", name: "Mamadou Diop", isSelf: false, present: true },
  { matricule: "L3GL-2023-088", name: "Fatou Sy", isSelf: false, present: false },
];

export const manualAttendanceSessionDetails = {
  time: "14:00 - 16:00",
  date: "29 Oct 2023",
  teacher: "Dr. Niang",
  teacherRole: "Enseignant titulaire",
  room: "Amphi B",
  location: "Campus Principal",
};
