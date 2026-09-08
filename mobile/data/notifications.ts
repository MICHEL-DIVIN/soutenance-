// Miroir fidèle de smsLog (d:/archive/edutrack/lib/mock-data.ts) — mêmes
// messages, mêmes statuts. Seuls Sarah Martin, Jean Dupont, Ibrahim Ba et
// Thomas Leroy ont une entrée côté web ; les autres étudiants mockés voient
// donc honnêtement une liste vide plutôt qu'un historique inventé.
export type NotificationStatus = "delivre" | "echoue" | "en-attente";

export type NotificationEntry = {
  matricule: string;
  dateTime: string;
  type: string;
  status: NotificationStatus;
};

export const notifications: NotificationEntry[] = [
  { matricule: "L3-2023-089", dateTime: "12 Nov, 08:15", type: "Absence", status: "delivre" },
  { matricule: "L3-2023-112", dateTime: "4 Nov, 08:30", type: "Absence", status: "delivre" },
  { matricule: "M1-2023-034", dateTime: "9 Nov, 14:00", type: "Absence", status: "echoue" },
  { matricule: "L3-2023-045", dateTime: "11 Nov, 10:15", type: "Retard", status: "en-attente" },
];
