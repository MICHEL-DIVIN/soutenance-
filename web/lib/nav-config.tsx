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
      { label: "Emploi du temps", href: "/etudiant/emploi-du-temps", icon: CalendarDays, cas: "CU2" },
      { label: "Mes présences", href: "/etudiant/presences", icon: ListChecks, cas: "CU3 · CU4" },
      { label: "Cahier de texte", href: "/etudiant/cahier-de-texte", icon: NotebookText, cas: "CU30" },
    ],
  },
];

const DELEGUE: NavGroup = {
  label: "Délégué",
  items: [{ label: "Fiches de cours", href: "/etudiant/fiches-de-cours", icon: FilePenLine, cas: "CU5" }],
};

const ENSEIGNANT: NavGroup[] = [
  {
    label: "Enseignement",
    items: [
      { label: "Mes séances", href: "/enseignant/seances", icon: CalendarClock, cas: "CU20 · CU23 · CU19" },
      { label: "Emploi du temps", href: "/enseignant/emploi-du-temps", icon: CalendarDays, cas: "CU2" },
      { label: "Fiches à signer", href: "/enseignant/fiches", icon: PenLine, cas: "CU7" },
    ],
  },
  {
    label: "Suivi",
    items: [
      { label: "Progression des UE", href: "/enseignant/progression", icon: TrendingUp, cas: "CU8" },
      { label: "Assiduité de mes cours", href: "/enseignant/assiduite", icon: ClipboardCheck, cas: "CU27" },
    ],
  },
];

const SCOLARITE: NavGroup[] = [
  {
    label: "Pilotage",
    items: [{ label: "Tableau de bord", href: "/scolarite/tableau-de-bord", icon: LayoutGrid, cas: "CU22" }],
  },
  {
    label: "Dossier étudiant",
    items: [
      { label: "Inscriptions", href: "/scolarite/etudiants", icon: GraduationCap, cas: "CU9 · CU31" },
      { label: "Justificatifs", href: "/scolarite/justificatifs", icon: FileCheck2, cas: "CU14" },
      { label: "Bureaux de classe", href: "/scolarite/bureaux", icon: Users, cas: "CU15" },
      { label: "Comptes étudiants", href: "/scolarite/comptes", icon: KeyRound, cas: "CU35" },
    ],
  },
];

const DIRECTION: NavGroup[] = [
  {
    label: "Pilotage",
    items: [
      { label: "Tableau de bord", href: "/direction/tableau-de-bord", icon: LayoutGrid, cas: "CU22" },
      { label: "Avancement des programmes", href: "/direction/avancement", icon: BarChart3, cas: "CU33" },
    ],
  },
  {
    label: "Organisation de l'enseignement",
    items: [
      { label: "Structure académique", href: "/direction/structure", icon: Building2, cas: "CU10" },
      { label: "UE et affectations", href: "/direction/ues", icon: BookOpenCheck, cas: "CU10" },
      { label: "Calendrier académique", href: "/direction/calendrier-academique", icon: CalendarRange, cas: "CU37" },
      { label: "Emploi du temps", href: "/direction/emploi-du-temps", icon: CalendarDays, cas: "CU11" },
      { label: "Séances", href: "/direction/seances", icon: CalendarClock, cas: "CU12 · CU13" },
      { label: "Enseignants", href: "/direction/enseignants", icon: UserCog, cas: "CU32 · CU21" },
    ],
  },
];

const ADMINISTRATION: NavGroup[] = [
  {
    label: "Administration",
    items: [
      { label: "Comptes et rôles", href: "/administration/comptes", icon: ShieldCheck, cas: "CU40 à CU43, CU46" },
      { label: "Journal des actions", href: "/administration/journal", icon: ScrollText, cas: "CU44" },
      { label: "Paramètres", href: "/administration/parametres", icon: SlidersHorizontal, cas: "CU45" },
      { label: "Surveillance", href: "/administration/surveillance", icon: Activity, cas: "CU47" },
      { label: "Sauvegarde", href: "/administration/sauvegarde", icon: DatabaseBackup, cas: "CU48" },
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
