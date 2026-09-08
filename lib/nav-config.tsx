import {
  LayoutGrid,
  Users,
  KeyRound,
  Fingerprint,
  FileCheck2,
  Bell,
  CalendarDays,
  BellRing,
  BookOpen,
  AlertTriangle,
  TrendingUp,
  BarChart3,
  CalendarCheck,
  ClipboardCheck,
  IdCard,
  Building2,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href?: string;
  icon: LucideIcon;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

export type CurrentUser = {
  name: string;
  role: string;
};

// --- Scolarité ---

export const SCOLARITE_NAV_GROUPS: NavGroup[] = [
  {
    label: "Principal",
    items: [{ label: "Dashboard", href: "/scolarite/dashboard", icon: LayoutGrid }],
  },
  {
    label: "Personnes",
    items: [
      { label: "Étudiants & Classes", href: "/scolarite/etudiants-classes", icon: Users },
      { label: "Comptes & Accès", href: "/scolarite/comptes-acces", icon: KeyRound },
      { label: "Empreintes Biométriques", href: "/scolarite/empreintes-biometriques", icon: Fingerprint },
    ],
  },
  {
    label: "Suivi",
    items: [
      { label: "Justifications", href: "/scolarite/justifications", icon: FileCheck2 },
      { label: "Historique Notifications", href: "/scolarite/historique-notifications", icon: Bell },
      { label: "Calendrier Académique", href: "/scolarite/calendrier-academique", icon: CalendarDays },
    ],
  },
  {
    label: "Paramètres",
    items: [{ label: "Paramètres d'Alerte", href: "/scolarite/parametres-alerte", icon: BellRing }],
  },
];

export const SCOLARITE_USER: CurrentUser = {
  name: "Camille Ndong",
  role: "Scolarité",
};

// --- Direction Pédagogique ---

export const DIRECTION_NAV_GROUPS: NavGroup[] = [
  {
    label: "Principal",
    items: [{ label: "Dashboard", href: "/direction/dashboard", icon: LayoutGrid }],
  },
  {
    label: "Organisation",
    items: [
      { label: "Départements", href: "/direction/departements", icon: Building2 },
      { label: "Affectations", href: "/direction/affectations", icon: Users },
    ],
  },
  {
    label: "Pédagogie",
    items: [
      { label: "ECUE & Programmes", href: "/direction/ecue-programmes", icon: BookOpen },
      { label: "Emploi du Temps", href: "/direction/emploi-du-temps", icon: CalendarDays },
      { label: "Conflits & Exceptions", href: "/direction/conflits-exceptions", icon: AlertTriangle },
    ],
  },
  {
    label: "Suivi",
    items: [
      { label: "Avancement Pédagogique", href: "/direction/avancement-pedagogique", icon: TrendingUp },
      { label: "Matrices & Rapports", href: "/direction/matrices-rapports", icon: BarChart3 },
    ],
  },
  {
    label: "Paramètres",
    items: [{ label: "Paramètres d'Alerte", href: "/direction/parametres-alerte", icon: BellRing }],
  },
];

export const DIRECTION_USER: CurrentUser = {
  name: "Jean-Pierre Bakala",
  role: "Direction Pédagogique",
};

// --- Enseignant ---

export const ENSEIGNANT_NAV_GROUPS: NavGroup[] = [
  {
    label: "Principal",
    items: [{ label: "Dashboard", href: "/enseignant/dashboard", icon: LayoutGrid }],
  },
  {
    label: "Enseignement",
    items: [
      { label: "Mes Séances", href: "/enseignant/mes-seances", icon: CalendarCheck },
      { label: "Avancement Pédagogique", href: "/enseignant/avancement-pedagogique", icon: TrendingUp },
      { label: "Validation des Présences", href: "/enseignant/validation-presences", icon: ClipboardCheck },
      { label: "Incidents", href: "/enseignant/incidents", icon: AlertTriangle },
    ],
  },
];

// Le nom doit correspondre à un enseignant réellement affecté dans
// teacherRoster/ecuePrograms (Direction > Affectations / ECUE & Programmes) —
// "Dr. El Amrani" n'existait dans aucun des deux, ce qui faisait que
// l'avancement pédagogique vu côté Enseignant et les données vues côté
// Direction pour le même ECUE (GL-301) ne parlaient pas de la même personne.
export const ENSEIGNANT_USER: CurrentUser = {
  name: "Dr. M. Ndiaye",
  role: "Enseignant",
};

// --- Bureau de Classe ---

export const BUREAU_CLASSE_NAV_GROUPS: NavGroup[] = [
  {
    label: "Principal",
    items: [{ label: "Dashboard", href: "/bureau-classe/dashboard", icon: LayoutGrid }],
  },
  {
    label: "Suivi",
    items: [
      { label: "Confirmer la Séance", href: "/bureau-classe/confirmer-seance", icon: CalendarCheck },
      { label: "Présence Manuelle", href: "/bureau-classe/presence-manuelle", icon: Fingerprint },
      { label: "Incidents", href: "/bureau-classe/incidents", icon: AlertTriangle },
      { label: "Mon Mandat", href: "/bureau-classe/mon-mandat", icon: IdCard },
    ],
  },
];

export const BUREAU_CLASSE_USER: CurrentUser = {
  name: "Amadou Fall",
  role: "Bureau de Classe",
};
