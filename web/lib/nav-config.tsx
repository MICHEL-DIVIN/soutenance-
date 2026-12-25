import {
  Activity,
  BarChart3,
  DatabaseBackup,
  ScrollText,
  SlidersHorizontal,
  BookOpenCheck,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  FileCheck2,
  FilePenLine,
  GraduationCap,
  KeyRound,
  ShieldCheck,
  LayoutGrid,
  ListChecks,
  NotebookText,
  PenLine,
  School,
  TrendingUp,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { ProfilSession, Role } from "./domain";

export type NavItem = { label: string; href: string; icon: LucideIcon; cas: string };
export type NavGroup = { label: string; items: NavItem[] };

const ETUDIANT: NavGroup[] = [
  {
    label: "Scolarité",
    items: [
      { label: "Emploi du temps", href: "/etudiant/emploi-du-temps", icon: CalendarDays, cas: "CU5" },
      { label: "Mes présences", href: "/etudiant/presences", icon: ListChecks, cas: "CU13 · CU16" },
      { label: "Cahier de texte", href: "/etudiant/cahier-de-texte", icon: NotebookText, cas: "CU6" },
    ],
  },
];

const DELEGUE: NavGroup = {
  label: "Délégué",
  items: [{ label: "Fiches de cours", href: "/etudiant/fiches-de-cours", icon: FilePenLine, cas: "CU2" }],
};

const ENSEIGNANT: NavGroup[] = [
  {
    label: "Enseignement",
    items: [
      { label: "Mes séances", href: "/enseignant/seances", icon: CalendarClock, cas: "CU4 · CU8 · CU12" },
      { label: "Emploi du temps", href: "/enseignant/emploi-du-temps", icon: CalendarDays, cas: "CU5" },
      { label: "Fiches à signer", href: "/enseignant/fiches", icon: PenLine, cas: "CU3" },
    ],
  },
  {
    label: "Suivi",
    items: [
      { label: "Progression des UE", href: "/enseignant/progression", icon: TrendingUp, cas: "CU20 · CU24" },
      { label: "Assiduité de mes cours", href: "/enseignant/assiduite", icon: ClipboardCheck, cas: "CU14" },
    ],
  },
];

const SCOLARITE: NavGroup[] = [
  {
    label: "Pilotage",
    items: [{ label: "Tableau de bord", href: "/scolarite/tableau-de-bord", icon: LayoutGrid, cas: "CU21" }],
  },
  {
    label: "Dossier étudiant",
    items: [
      { label: "Inscriptions", href: "/scolarite/etudiants", icon: GraduationCap, cas: "CU15" },
      { label: "Justificatifs", href: "/scolarite/justificatifs", icon: FileCheck2, cas: "CU17" },
      { label: "Bureaux de classe", href: "/scolarite/bureaux", icon: Users, cas: "CU7" },
      { label: "Comptes étudiants", href: "/scolarite/comptes", icon: KeyRound, cas: "" },
    ],
  },
  {
    label: "Établissement",
    items: [{ label: "Classes et salles", href: "/scolarite/classes-salles", icon: School, cas: "" }],
  },
];

const DIRECTION: NavGroup[] = [
  {
    label: "Pilotage",
    items: [
      // CU21 (tableau de bord des présences) appartient à la scolarité : la division des affaires pédagogiques le
      // consulte en lecture seule, depuis le lien « Voir les présences » de la page d'avancement.
      { label: "Avancement des programmes", href: "/direction/avancement", icon: BarChart3, cas: "CU22 · CU24" },
    ],
  },
  {
    label: "Organisation de l'enseignement",
    items: [
      { label: "Structure académique", href: "/direction/structure", icon: Building2, cas: "" },
      { label: "UE et ECUE", href: "/direction/ues", icon: BookOpenCheck, cas: "" },
      { label: "Calendrier académique", href: "/direction/calendrier-academique", icon: CalendarRange, cas: "" },
      { label: "Emploi du temps", href: "/direction/emploi-du-temps", icon: CalendarDays, cas: "" },
      { label: "Séances", href: "/direction/seances", icon: CalendarClock, cas: "" },
      { label: "Enseignants", href: "/direction/enseignants", icon: UserCog, cas: "" },
    ],
  },
];

const ADMINISTRATION: NavGroup[] = [
  {
    label: "Administration",
    items: [
      { label: "Comptes et rôles", href: "/administration/comptes", icon: ShieldCheck, cas: "" },
      { label: "Journal des actions", href: "/administration/journal", icon: ScrollText, cas: "" },
      { label: "Paramètres", href: "/administration/parametres", icon: SlidersHorizontal, cas: "" },
      { label: "Surveillance", href: "/administration/surveillance", icon: Activity, cas: "" },
      { label: "Sauvegarde", href: "/administration/sauvegarde", icon: DatabaseBackup, cas: "" },
    ],
  },
];

export function navigationPour(role: Role, profil: Pick<ProfilSession, "estDelegue">): NavGroup[] {
  switch (role) {
    case "etudiant":
      return profil.estDelegue ? [...ETUDIANT, DELEGUE] : ETUDIANT;
    case "enseignant":
      return ENSEIGNANT;
    case "scolarite":
      return SCOLARITE;
    case "direction":
      return DIRECTION;
    case "administrateur":
      return ADMINISTRATION;
  }
}
