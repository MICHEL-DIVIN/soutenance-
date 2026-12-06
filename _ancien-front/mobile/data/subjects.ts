import type { ComponentProps } from "react";
import type { Ionicons } from "@expo/vector-icons";
import type { TintKey } from "@/theme/colors";

export type IoniconName = ComponentProps<typeof Ionicons>["name"];

// Matières (ECUE) suivies par chaque classe mockée. GL-301 (Algorithmique
// Avancée) et GL-401 (Architecture Logicielle) reprennent les ECUE réelles
// du web (ecuePrograms) ; les autres complètent la maquette pour qu'une
// classe ait un vrai semestre complet (≈6 matières) côté mobile - choix
// validé explicitement ("enrichir le mobile"), le web n'est pas modifié.
export type Subject = {
  code: string;
  name: string;
  /** Libellé court pour les tuiles de la grille "Mes matières". */
  short: string;
  icon: IoniconName;
  tint: TintKey;
};

export const subjects: Subject[] = [
  { code: "GL-301", name: "Algorithmique Avancée", short: "Algorithmique", icon: "git-network-outline", tint: "blue" },
  { code: "GL-305", name: "Bases de Données", short: "Bases de Données", icon: "server-outline", tint: "purple" },
  { code: "GL-307", name: "Développement Web Avancé", short: "Développement Web", icon: "code-slash-outline", tint: "green" },
  { code: "GL-309", name: "Systèmes d'exploitation", short: "Systèmes d'exploitation", icon: "desktop-outline", tint: "teal" },
  { code: "MA-301", name: "Mathématiques Discrètes", short: "Mathématiques", icon: "calculator-outline", tint: "indigo" },
  { code: "LG-301", name: "Anglais Technique", short: "Anglais", icon: "language-outline", tint: "pink" },

  { code: "GL-401", name: "Architecture Logicielle", short: "Architecture Logicielle", icon: "layers-outline", tint: "blue" },
  { code: "GL-403", name: "Tests & Qualité Logicielle", short: "Tests & Qualité", icon: "checkmark-done-outline", tint: "green" },
  { code: "GL-405", name: "Cloud & DevOps", short: "Cloud & DevOps", icon: "cloud-outline", tint: "teal" },
  { code: "SC-401", name: "Sécurité des Systèmes", short: "Sécurité", icon: "shield-checkmark-outline", tint: "orange" },
  { code: "GP-401", name: "Gestion de Projet", short: "Gestion de Projet", icon: "briefcase-outline", tint: "purple" },
  { code: "LG-401", name: "Anglais Professionnel", short: "Anglais", icon: "language-outline", tint: "pink" },
  { code: "RT-401", name: "Réseaux Avancés", short: "Réseaux", icon: "wifi-outline", tint: "indigo" },
  { code: "RT-405", name: "IoT & Systèmes Embarqués", short: "IoT & Embarqué", icon: "hardware-chip-outline", tint: "green" },
];

export function subjectByCode(code: string): Subject {
  return subjects.find((s) => s.code === code) ?? subjects[0];
}
