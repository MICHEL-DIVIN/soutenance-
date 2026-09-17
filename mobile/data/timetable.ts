// Semaine type par classe. ts-1 à ts-6 reprennent exactement les séances du
// web (timetableSessions : mêmes id, enseignants, salles) ; les autres
// complètent chaque classe en un vrai emploi du temps hebdomadaire (≈6
// matières), avec les enseignants et salles du référentiel web autant que
// possible. Données propres au mobile — le web n'est pas modifié.
export type SessionType = "CM" | "TD" | "TP";

export type TimetableSession = {
  id: string;
  /** 0 = Lundi … 4 = Vendredi */
  day: number;
  slot: number;
  type: SessionType;
  subject: string;
  title: string;
  teacher: string;
  room: string;
  /** Une classe ("L3 GL") ou plusieurs jointes par " + " pour un CM mutualisé. */
  classe: string;
  /** Section précise ("A", "B") pour un TD/TP dédoublé ; absent = toute la classe. */
  section?: string;
  semester: "S1" | "S2";
};

export const dayLabels = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];
export const dayShortLabels = ["Lun", "Mar", "Mer", "Jeu", "Ven"];

export type Slot = { start: number; end: number };
/** Créneaux en minutes depuis minuit. */
export const slots: Slot[] = [
  { start: 8 * 60, end: 10 * 60 },
  { start: 10 * 60, end: 12 * 60 },
  { start: 13 * 60, end: 15 * 60 },
  { start: 15 * 60, end: 17 * 60 },
];

export function formatMinutes(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}h${String(m).padStart(2, "0")}`;
}

export function slotLabel(slot: number) {
  const s = slots[slot];
  return `${formatMinutes(s.start)} - ${formatMinutes(s.end)}`;
}

export const timetableSessions: TimetableSession[] = [
  // ——— L3 GL ———
  { id: "ts-1", day: 0, slot: 0, type: "CM", subject: "GL-301", title: "Algorithmique Avancée", teacher: "Dr. M. Ndiaye", room: "Amphi A", classe: "L3 GL", semester: "S1" },
  { id: "l3-2", day: 0, slot: 1, type: "CM", subject: "GL-305", title: "Bases de Données", teacher: "Mme. A. Mbaye", room: "Amphi A", classe: "L3 GL", semester: "S1" },
  { id: "l3-3", day: 0, slot: 2, type: "CM", subject: "MA-301", title: "Mathématiques Discrètes", teacher: "M. P. Nkounkou", room: "Salle 102", classe: "L3 GL", semester: "S1" },
  { id: "l3-4", day: 1, slot: 0, type: "CM", subject: "GL-307", title: "Développement Web Avancé", teacher: "Dr. K. Sow", room: "Amphi B", classe: "L3 GL", semester: "S1" },
  { id: "l3-5", day: 1, slot: 1, type: "TD", subject: "GL-309", title: "Systèmes d'exploitation", teacher: "Dr. B. Diallo", room: "Salle 204", classe: "L3 GL", semester: "S1" },
  { id: "l3-6", day: 1, slot: 3, type: "TD", subject: "LG-301", title: "Anglais Technique", teacher: "Mme. J. Wilson", room: "Salle A102", classe: "L3 GL", semester: "S1" },
  { id: "ts-2", day: 2, slot: 0, type: "TD", subject: "GL-301", title: "Algorithmique Avancée (Groupe A)", teacher: "Mme. S. Diop", room: "Salle 204", classe: "L3 GL", section: "A", semester: "S1" },
  { id: "l3-8", day: 2, slot: 1, type: "TP", subject: "GL-305", title: "Bases de Données", teacher: "Mme. A. Mbaye", room: "Labo Info 1", classe: "L3 GL", semester: "S1" },
  { id: "l3-9", day: 2, slot: 2, type: "TP", subject: "GL-307", title: "Développement Web Avancé", teacher: "Dr. K. Sow", room: "Labo Info 2", classe: "L3 GL", semester: "S1" },
  { id: "ts-3", day: 3, slot: 0, type: "TD", subject: "GL-301", title: "Algorithmique Avancée (Groupe B)", teacher: "Dr. K. Sow", room: "Salle 102", classe: "L3 GL", section: "B", semester: "S1" },
  { id: "l3-11", day: 3, slot: 1, type: "CM", subject: "GL-309", title: "Systèmes d'exploitation", teacher: "Dr. B. Diallo", room: "Amphi A", classe: "L3 GL", semester: "S1" },
  { id: "l3-12", day: 3, slot: 2, type: "TD", subject: "MA-301", title: "Mathématiques Discrètes", teacher: "M. P. Nkounkou", room: "Salle 102", classe: "L3 GL", semester: "S1" },
  { id: "l3-13", day: 4, slot: 0, type: "TP", subject: "GL-309", title: "Systèmes d'exploitation", teacher: "Dr. B. Diallo", room: "Labo Info 1", classe: "L3 GL", semester: "S1" },
  { id: "l3-14", day: 4, slot: 1, type: "TD", subject: "LG-301", title: "Anglais Technique", teacher: "Mme. J. Wilson", room: "Salle A102", classe: "L3 GL", semester: "S1" },

  // ——— M1 GL + M1 RT (mutualisés) ———
  { id: "ts-4", day: 0, slot: 1, type: "CM", subject: "GL-401", title: "Architecture Logicielle (Mutualisé)", teacher: "Prof. K. Sylla", room: "Amphi B", classe: "M1 GL + M1 RT", semester: "S1" },
  { id: "m1-2", day: 0, slot: 2, type: "CM", subject: "SC-401", title: "Sécurité des Systèmes (Mutualisé)", teacher: "Dr. A. Fall", room: "Amphi B", classe: "M1 GL + M1 RT", semester: "S1" },
  { id: "m1-3", day: 1, slot: 2, type: "CM", subject: "GP-401", title: "Gestion de Projet (Mutualisé)", teacher: "M. R. Mabiala", room: "Amphi A", classe: "M1 GL + M1 RT", semester: "S1" },
  { id: "m1-4", day: 3, slot: 3, type: "TD", subject: "LG-401", title: "Anglais Professionnel", teacher: "Mme. J. Wilson", room: "Salle A102", classe: "M1 GL + M1 RT", semester: "S1" },

  // ——— M1 GL ———
  { id: "mgl-1", day: 1, slot: 0, type: "CM", subject: "GL-403", title: "Tests & Qualité Logicielle", teacher: "Mme. S. Diop", room: "Salle 204", classe: "M1 GL", semester: "S1" },
  { id: "ts-5", day: 1, slot: 1, type: "TP", subject: "GL-401", title: "Architecture Logicielle", teacher: "Dr. M. Ndiaye", room: "Labo Info 1", classe: "M1 GL", semester: "S1" },
  { id: "mgl-3", day: 2, slot: 0, type: "CM", subject: "GL-405", title: "Cloud & DevOps", teacher: "Dr. F. Kane", room: "Salle 102", classe: "M1 GL", semester: "S1" },
  { id: "mgl-4", day: 2, slot: 2, type: "TP", subject: "GL-405", title: "Cloud & DevOps", teacher: "Dr. F. Kane", room: "Labo Info 1", classe: "M1 GL", semester: "S1" },
  { id: "mgl-5", day: 3, slot: 1, type: "TD", subject: "SC-401", title: "Sécurité des Systèmes", teacher: "Dr. A. Fall", room: "Salle 204", classe: "M1 GL", semester: "S1" },
  { id: "mgl-6", day: 4, slot: 0, type: "TP", subject: "GL-403", title: "Tests & Qualité Logicielle", teacher: "Mme. S. Diop", room: "Labo Info 2", classe: "M1 GL", semester: "S1" },
  { id: "mgl-7", day: 4, slot: 1, type: "TD", subject: "GP-401", title: "Gestion de Projet", teacher: "M. R. Mabiala", room: "Salle 102", classe: "M1 GL", semester: "S1" },

  // ——— M1 RT ———
  { id: "mrt-1", day: 1, slot: 0, type: "CM", subject: "RT-401", title: "Réseaux Avancés", teacher: "Dr. Touré", room: "Amphi A", classe: "M1 RT", semester: "S1" },
  { id: "ts-6", day: 2, slot: 1, type: "TP", subject: "GL-401", title: "Architecture Logicielle", teacher: "Dr. Touré", room: "Labo Info 2", classe: "M1 RT", semester: "S1" },
  { id: "mrt-3", day: 2, slot: 2, type: "TP", subject: "RT-401", title: "Réseaux Avancés", teacher: "M. Fall", room: "Labo Réseaux", classe: "M1 RT", semester: "S1" },
  { id: "mrt-4", day: 3, slot: 0, type: "CM", subject: "RT-405", title: "IoT & Systèmes Embarqués", teacher: "M. Fall", room: "Salle 102", classe: "M1 RT", semester: "S1" },
  { id: "mrt-5", day: 4, slot: 0, type: "TP", subject: "RT-405", title: "IoT & Systèmes Embarqués", teacher: "M. Fall", room: "Labo Réseaux", classe: "M1 RT", semester: "S1" },
  { id: "mrt-6", day: 4, slot: 2, type: "TD", subject: "SC-401", title: "Sécurité des Systèmes", teacher: "Dr. A. Fall", room: "Salle 102", classe: "M1 RT", semester: "S1" },
];

/** Section d'un nom de classe précis : "L3 GL (A)" → "A". */
export function classSection(className: string): string | null {
  const m = className.match(/\(([^)]*)\)\s*$/);
  return m ? m[1].trim() : null;
}

/** La séance concerne-t-elle cet étudiant (classe, CM mutualisé, section) ? */
export function sessionConcerns(session: TimetableSession, className: string) {
  const base = className.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const inClass = session.classe
    .split("+")
    .map((c) => c.trim())
    .includes(base);
  if (!inClass) return false;
  if (!session.section) return true;
  return classSection(className) === session.section;
}

export function sessionsForClass(className: string) {
  return timetableSessions
    .filter((s) => sessionConcerns(s, className))
    .sort((a, b) => a.day - b.day || a.slot - b.slot);
}
