// Seed reprenant les vraies demandes de justificationRequests
// (d:/archive/edutrack/lib/mock-data.ts) pour les étudiants qui en ont déjà
// une côté web - même id, motif, date, pièces jointes. Le matricule et le
// statut sont ajoutés : ils n'existent pas dans le modèle web actuel
// (justificationRequests ne stocke qu'un nom en clair, jamais de statut -
// une demande disparaît simplement de la liste "en attente" quand elle est
// traitée). Ici le statut est explicite pour pouvoir l'afficher à
// l'étudiant, et toute nouvelle demande soumise depuis l'app reste
// "en_attente" : il n'y a pas de backend qui pourrait la faire progresser.
export type JustificationStatus = "en_attente" | "acceptee" | "refusee";

export type Justification = {
  id: string;
  matricule: string;
  submitted: string;
  absenceDate: string;
  reason: string;
  attachments: number;
  // URI locale (photo/document choisi via expo-image-picker) pour les
  // demandes envoyées depuis l'app - absent pour les entrées du seed (elles
  // reprennent une pièce jointe déjà comptée côté web avant que ce champ
  // n'existe, pas de vraie image à afficher pour celles-là).
  attachmentUri?: string;
  // Occurrence datée justifiée ("<id séance>@YYYY-MM-DD"), quand la demande
  // part d'une absence de l'historique de présence.
  occurrenceKey?: string;
  status: JustificationStatus;
};

export const justificationsSeed: Justification[] = [
  {
    id: "ABS-2023-142",
    matricule: "L3-2023-089", // Sarah Martin
    submitted: "Il y a 2h",
    absenceDate: "12 Novembre 2024 (Matin)",
    reason: "Rendez-vous médical",
    attachments: 1,
    status: "en_attente",
  },
  {
    id: "ABS-2023-143",
    matricule: "L3-2023-112", // Jean Dupont
    submitted: "Hier",
    absenceDate: "4 Novembre 2024 (Journée)",
    reason: "Problème de transport",
    attachments: 1,
    status: "en_attente",
  },
  {
    id: "ABS-2023-144",
    matricule: "M1-2023-034", // Ibrahim Ba
    submitted: "Hier",
    absenceDate: "9 Novembre 2024 (Après-midi)",
    reason: "Convocation officielle",
    attachments: 2,
    status: "en_attente",
  },
];
