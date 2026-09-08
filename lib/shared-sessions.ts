"use client";

import { useEffect, useState } from "react";

// Modélise UC2.1 : une SeanceCours ne porte qu'une seule FicheCours,
// remplie normalement par le Bureau de Classe, ou par l'Enseignant
// à titre de remplacement si aucun membre du bureau n'est disponible (R3 bis).
// Partagé entre /bureau-classe/confirmer-seance et /enseignant/mes-seances
// via localStorage : il n'y a pas de backend, mais les deux rôles doivent
// observer le même état de séance quand on navigue de l'un à l'autre.

// Un chapitre d'un cours se divise en sous-sections : une séance ne couvre
// souvent qu'une partie d'un chapitre, la suite étant traitée à la séance
// suivante. Le cahier de texte doit donc pouvoir cocher chaque sous-section
// individuellement plutôt qu'un chapitre entier d'un bloc.
export type FicheSubsection = { title: string; done: boolean };
export type FicheChapter = {
  title: string;
  detail: string;
  subsections: FicheSubsection[];
  /** Volume horaire prévu pour ce chapitre — réparti à parts égales entre ses
   * sous-sections pour calculer les heures réalisées à partir des fiches
   * réellement soumises (voir computeEcueProgress). */
  plannedHours?: number;
};

export type FicheApproval = {
  status: "en-attente" | "validee";
  by?: string;
  at?: string;
};

export type FicheCours = {
  courseType: "CM" | "TD" | "TP" | "TPE";
  studentsPresent: number;
  studentsTotal: number;
  actualEnd: string;
  chapters: FicheChapter[];
  remarks: string;
  resource: string;
  approval: FicheApproval;
};

export type FilledBy = { role: "Bureau de Classe" | "Enseignant"; name: string; at: string };

/** Présence nominative d'un étudiant réellement inscrit pour cette séance
 * précise — indépendante du cahier de texte (FicheCours) : la présence se
 * prend souvent en début de séance, avant que le contenu couvert (chapitres)
 * ne soit connu, donc les deux ne partagent pas le même moment de saisie. */
export type Attendee = { matricule: string; name: string; present: boolean };

export type SharedSession = {
  id: string;
  date: string;
  time: string;
  endTime: string;
  title: string;
  defaultType: "CM" | "TD" | "TP" | "TPE";
  group: string;
  room: string;
  teacher: string;
  /** Effectif réel du groupe — plafonne la saisie de présence, remplace un
   * "35" générique qui s'appliquait auparavant à toutes les séances. */
  groupSize: number;
  /** Code ECUE réel (cf. lib/mock-data.ts ecuePrograms) quand la séance
   * correspond à un ECUE suivi ailleurs dans l'app — permet à computeEcueProgress
   * de relier le cahier de texte à l'avancement pédagogique de cet ECUE. */
  ecueCode?: string;
  ficheStatus: "non-effectuee" | "effectuee";
  filledBy: FilledBy | null;
  fiche: FicheCours | null;
  defaultChapters: FicheChapter[];
  /** Feuille de présence nominative de cette séance, une fois prise — absente
   * tant qu'elle n'a pas été saisie (pas de liste vide par défaut à distinguer
   * d'un "personne n'est venu"). */
  attendees?: Attendee[];
};

/** Modèle canonique des chapitres de GL-301 (Algorithmique Avancée) — utilisé
 * à la fois comme plan de séance par défaut dans le cahier de texte et comme
 * base d'agrégation pour computeEcueProgress. Les sous-sections démarrent
 * toutes à "non fait" : ce que chaque fiche réellement soumise a couvert
 * détermine seul la progression, jamais ce fichier. */
export const GL301_CHAPTERS: FicheChapter[] = [
  {
    title: "1. Complexité Algorithmique",
    detail: "Notations O, Omega, Theta",
    plannedHours: 4.5,
    subsections: [
      { title: "Notation Grand O", done: false },
      { title: "Oméga et Theta", done: false },
    ],
  },
  {
    title: "2. Structures de Données Avancées",
    detail: "Arbres AVL, Graphes, Tas",
    plannedHours: 9,
    subsections: [
      { title: "Arbres AVL", done: false },
      { title: "Graphes", done: false },
      { title: "Tas", done: false },
    ],
  },
  {
    title: "3. Algorithmes sur les Graphes",
    detail: "Dijkstra, Bellman-Ford, A*",
    plannedHours: 6,
    subsections: [
      { title: "Dijkstra", done: false },
      { title: "Bellman-Ford", done: false },
      { title: "A*", done: false },
    ],
  },
];

/** Agrège toutes les fiches réellement soumises (effectuee) pour un ECUE
 * donné, et calcule les heures réalisées / statut de chaque chapitre du plan
 * canonique à partir de ce qui a vraiment été coché — la seule source de
 * vérité, plutôt qu'un pourcentage saisi à la main. */
export function computeEcueProgress(template: FicheChapter[], sessions: SharedSession[], ecueCode: string) {
  const relevant = sessions.filter((s) => s.ecueCode === ecueCode && s.ficheStatus === "effectuee" && s.fiche);
  const doneKeys = new Set<string>();
  for (const s of relevant) {
    for (const c of s.fiche!.chapters) {
      for (const sub of c.subsections) {
        if (sub.done) doneKeys.add(`${c.title}||${sub.title}`);
      }
    }
  }

  let totalPlanned = 0;
  let totalDone = 0;
  const chapters = template.map((c) => {
    const planned = c.plannedHours ?? 0;
    const perSub = c.subsections.length ? planned / c.subsections.length : 0;
    const doneCount = c.subsections.filter((s) => doneKeys.has(`${c.title}||${s.title}`)).length;
    const done = Math.round(doneCount * perSub * 10) / 10;
    totalPlanned += planned;
    totalDone += done;
    const status: "done" | "current" | "upcoming" =
      doneCount === c.subsections.length && c.subsections.length > 0 ? "done" : doneCount > 0 ? "current" : "upcoming";
    return { status, title: c.title, detail: c.detail, planned, done, doneCount, subsectionCount: c.subsections.length };
  });

  const globalProgress = totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0;
  return { chapters, globalProgress, totalPlanned, totalDone };
}

export function parseAttendance(value: string, total: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const present = Number(value);
  return present >= 0 && present <= total ? present : null;
}

const STORAGE_KEY = "edutrack:seances-du-jour";

/** "Aujourd'hui" pour les 3 séances du jour — recalculé à chaque chargement
 * du module plutôt que figé, pour que la démo reste datée du jour réel. */
export const TODAY_ISO = new Date().toISOString().slice(0, 10);

function daysAgoISO(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

/** Historique du cahier de texte — séances passées déjà tenues, remplies et
 * signées, pas synchronisées via localStorage (contrairement à SEED) puisque
 * l'historique ne se modifie pas depuis l'UI de confirmation du jour même.
 * Fournit à computeEcueProgress la matière déjà couverte avant aujourd'hui. */
export const sessionArchive: SharedSession[] = [
  {
    id: "archive-algo-s1",
    date: daysAgoISO(14),
    time: "08:30",
    endTime: "10:30",
    title: "Algorithmique Avancée",
    defaultType: "CM",
    group: "L3 GL",
    room: "Amphi B",
    teacher: "Dr. M. Ndiaye",
    groupSize: 60,
    ecueCode: "GL-301",
    ficheStatus: "effectuee",
    filledBy: { role: "Bureau de Classe", name: "Amadou Fall", at: "10:31" },
    fiche: {
      courseType: "CM",
      studentsPresent: 58,
      studentsTotal: 60,
      actualEnd: "10:30",
      chapters: [
        {
          title: "1. Complexité Algorithmique",
          detail: "Notations O, Omega, Theta",
          plannedHours: 4.5,
          subsections: [
            { title: "Notation Grand O", done: true },
            { title: "Oméga et Theta", done: true },
          ],
        },
      ],
      remarks: "",
      resource: "",
      approval: { status: "validee", by: "Dr. M. Ndiaye", at: "16:02" },
    },
    defaultChapters: [],
  },
  {
    id: "archive-algo-s2",
    date: daysAgoISO(7),
    time: "08:30",
    endTime: "10:30",
    title: "Algorithmique Avancée",
    defaultType: "CM",
    group: "L3 GL",
    room: "Amphi B",
    teacher: "Dr. M. Ndiaye",
    groupSize: 60,
    ecueCode: "GL-301",
    ficheStatus: "effectuee",
    filledBy: { role: "Enseignant", name: "Dr. M. Ndiaye", at: "10:33" },
    fiche: {
      courseType: "CM",
      studentsPresent: 55,
      studentsTotal: 60,
      actualEnd: "10:30",
      chapters: [
        {
          title: "2. Structures de Données Avancées",
          detail: "Arbres AVL, Graphes, Tas",
          plannedHours: 9,
          subsections: [
            { title: "Arbres AVL", done: true },
            { title: "Graphes", done: false },
            { title: "Tas", done: false },
          ],
        },
      ],
      remarks: "",
      resource: "",
      approval: { status: "validee", by: "Dr. M. Ndiaye", at: "10:33" },
    },
    defaultChapters: [],
  },
];

const SEED: SharedSession[] = [
  {
    id: "seance-algo",
    date: TODAY_ISO,
    time: "08:30",
    endTime: "10:30",
    title: "Algorithmique Avancée",
    defaultType: "CM",
    group: "L3 GL",
    room: "Amphi B",
    teacher: "Dr. M. Ndiaye",
    groupSize: 60,
    ecueCode: "GL-301",
    ficheStatus: "effectuee",
    filledBy: { role: "Bureau de Classe", name: "Amadou Fall", at: "10:32" },
    fiche: {
      courseType: "CM",
      studentsPresent: 56,
      studentsTotal: 60,
      actualEnd: "10:30",
      chapters: [
        {
          title: "2. Structures de Données Avancées",
          detail: "Arbres AVL, Graphes, Tas",
          plannedHours: 9,
          subsections: [
            { title: "Arbres AVL", done: true },
            { title: "Graphes", done: true },
            { title: "Tas", done: false },
          ],
        },
      ],
      remarks: "",
      resource: "",
      approval: { status: "en-attente" },
    },
    defaultChapters: [
      {
        title: "2. Structures de Données Avancées",
        detail: "Arbres AVL, Graphes, Tas",
        plannedHours: 9,
        subsections: [
          { title: "Arbres AVL", done: false },
          { title: "Graphes", done: false },
          { title: "Tas", done: false },
        ],
      },
    ],
  },
  {
    id: "seance-tp",
    date: TODAY_ISO,
    time: "10:45",
    endTime: "12:45",
    title: "Développement Web Avancé",
    defaultType: "TP",
    group: "L2 RT - Grp 1",
    room: "Labo 4",
    teacher: "Dr. M. Ndiaye",
    groupSize: 18,
    ficheStatus: "non-effectuee",
    filledBy: null,
    fiche: null,
    defaultChapters: [
      {
        title: "Ch 3 : React Hooks (Rappels)",
        detail: "useState, useEffect",
        subsections: [
          { title: "useState", done: false },
          { title: "useEffect", done: false },
        ],
      },
      {
        title: "Ch 4 : Gestion d'état complexe",
        detail: "useReducer & Context API",
        subsections: [
          { title: "useReducer", done: false },
          { title: "Context API", done: false },
        ],
      },
      {
        title: "Mini-projet pratique",
        detail: "",
        subsections: [{ title: "Mini-projet pratique", done: false }],
      },
    ],
  },
  {
    id: "seance-td",
    date: TODAY_ISO,
    time: "14:00",
    endTime: "17:00",
    title: "Sécurité des Systèmes",
    defaultType: "TD",
    group: "M1 SSI",
    room: "Salle 204",
    teacher: "Dr. M. Ndiaye",
    groupSize: 22,
    ficheStatus: "non-effectuee",
    filledBy: null,
    fiche: null,
    defaultChapters: [
      {
        title: "Ch 1 : Contrôle d'accès",
        detail: "",
        subsections: [
          { title: "Modèles DAC / MAC", done: false },
          { title: "RBAC", done: false },
        ],
      },
    ],
  },
];

function load(): SharedSession[] {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SharedSession[]) : SEED;
  } catch {
    return SEED;
  }
}

function persist(sessions: SharedSession[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // localStorage indisponible (mode privé, etc.) — l'état reste local à l'onglet.
  }
}

export function useSharedSessions() {
  // Initialisé à SEED (jamais à load()) : le rendu serveur n'a pas accès à
  // localStorage et produit toujours SEED, donc le premier rendu client doit
  // matcher SEED lui aussi pour éviter un mismatch d'hydratation React — la
  // vraie valeur de localStorage n'est lue qu'après coup, dans l'effet ci-dessous.
  const [sessions, setSessions] = useState<SharedSession[]>(SEED);

  useEffect(() => {
    // Un seul setState synchrone ici, volontaire : c'est la synchronisation
    // initiale post-hydratation depuis localStorage (voir le commentaire sur
    // l'état ci-dessus) — pas un cas où l'effet pourrait être évité, puisque
    // localStorage n'est lisible qu'après le montage côté client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSessions(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setSessions(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: SharedSession[]) => SharedSession[]) => {
    setSessions((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  const submitFiche = (
    id: string,
    role: FilledBy["role"],
    name: string,
    fiche: Omit<FicheCours, "approval">
  ) => {
    const now = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const approval: FicheApproval =
      role === "Bureau de Classe"
        ? { status: "en-attente" }
        : { status: "validee", by: name, at: now };
    update((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              ficheStatus: "effectuee",
              filledBy: { role, name, at: now },
              fiche: { ...fiche, approval },
            }
          : s
      )
    );
  };

  /** Enregistre la feuille de présence nominative d'une séance. N'écrit que
   * les champs de présence — si une fiche de cahier de texte existe déjà pour
   * cette séance, ses heures présentes/total sont recalculées depuis cette
   * liste réelle plutôt que de laisser deux décomptes indépendants diverger. */
  const recordAttendance = (id: string, attendees: Attendee[]) => {
    const presentCount = attendees.filter((a) => a.present).length;
    update((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              attendees,
              fiche: s.fiche
                ? { ...s.fiche, studentsPresent: presentCount, studentsTotal: attendees.length || s.fiche.studentsTotal }
                : s.fiche,
            }
          : s
      )
    );
  };

  const approveFiche = (id: string, teacherName: string) => {
    const now = new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    update((prev) =>
      prev.map((s) =>
        s.id === id && s.fiche
          ? {
              ...s,
              fiche: { ...s.fiche, approval: { status: "validee", by: teacherName, at: now } },
            }
          : s
      )
    );
  };

  const resetDemo = () => {
    persist(SEED);
    setSessions(SEED);
  };

  return { sessions, submitFiche, approveFiche, recordAttendance, resetDemo };
}
