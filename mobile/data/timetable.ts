// Miroir des séances 2024-2025 / S1 de timetableSessions
// (d:/archive/edutrack/lib/mock-data.ts) pertinentes aux classes des
// étudiants mockés (L3 GL, M1 GL, M1 RT) — mêmes id, enseignants, salles,
// horaires que le web. Les séances de L2 RT (ts-7/8/9) et les séances
// archivées 2023-2024 sont omises : aucun étudiant mocké n'appartient à
// ces classes/années, pas de raison de les afficher côté mobile.
export type TimetableSession = {
  id: string;
  day: number;
  slot: number;
  type: "CM" | "TD" | "TP";
  title: string;
  teacher: string;
  room: string;
  classe: string;
  semester: "S1" | "S2";
};

export const dayLabels = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];
export const slotLabels = ["08:00 - 10:00", "10:00 - 12:00", "13:00 - 15:00"];

export const timetableSessions: TimetableSession[] = [
  { id: "ts-1", day: 0, slot: 0, type: "CM", title: "Algorithmique Avancée", teacher: "Dr. M. Ndiaye", room: "Amphi A", classe: "L3 GL", semester: "S1" },
  { id: "ts-2", day: 2, slot: 0, type: "TD", title: "Algorithmique Avancée (Groupe A)", teacher: "Mme. S. Diop", room: "Salle 204", classe: "L3 GL", semester: "S1" },
  { id: "ts-3", day: 3, slot: 0, type: "TD", title: "Algorithmique Avancée (Groupe B)", teacher: "Dr. K. Sow", room: "Salle 102", classe: "L3 GL", semester: "S1" },
  { id: "ts-4", day: 0, slot: 1, type: "CM", title: "Architecture Logicielle (Mutualisé)", teacher: "Prof. K. Sylla", room: "Amphi B", classe: "M1 GL + M1 RT", semester: "S1" },
  { id: "ts-5", day: 1, slot: 1, type: "TP", title: "Architecture Logicielle", teacher: "Dr. M. Ndiaye", room: "Labo Info 1", classe: "M1 GL", semester: "S1" },
  { id: "ts-6", day: 2, slot: 1, type: "TP", title: "Architecture Logicielle", teacher: "Dr. Touré", room: "Labo Info 2", classe: "M1 RT", semester: "S1" },
];
