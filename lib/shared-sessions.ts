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
export type FicheChapter = { title: string; detail: string; subsections: FicheSubsection[] };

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

export type SharedSession = {
  id: string;
  time: string;
  endTime: string;
  title: string;
  defaultType: "CM" | "TD" | "TP" | "TPE";
  group: string;
  room: string;
  teacher: string;
  ficheStatus: "non-effectuee" | "effectuee";
  filledBy: FilledBy | null;
  fiche: FicheCours | null;
  defaultChapters: FicheChapter[];
};

export function parseAttendance(value: string, total: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const present = Number(value);
  return present >= 0 && present <= total ? present : null;
}

const STORAGE_KEY = "edutrack:seances-du-jour";

const SEED: SharedSession[] = [
  {
    id: "seance-algo",
    time: "08:30",
    endTime: "10:30",
    title: "Architecture Logicielle",
    defaultType: "CM",
    group: "L3 GL",
    room: "Amphi B",
    teacher: "Dr. El Amrani",
    ficheStatus: "effectuee",
    filledBy: { role: "Bureau de Classe", name: "Amadou Fall", at: "10:32" },
    fiche: {
      courseType: "CM",
      studentsPresent: 32,
      studentsTotal: 35,
      actualEnd: "10:30",
      chapters: [
        {
          title: "Chapitre 1 : Styles Architecturaux",
          detail: "Monolithe, microservices, hexagonale.",
          subsections: [
            { title: "Monolithe", done: true },
            { title: "Microservices", done: true },
            { title: "Architecture hexagonale", done: false },
          ],
        },
      ],
      remarks: "",
      resource: "",
      approval: { status: "en-attente" },
    },
    defaultChapters: [
      {
        title: "Chapitre 1 : Styles Architecturaux",
        detail: "Monolithe, microservices, hexagonale.",
        subsections: [
          { title: "Monolithe", done: false },
          { title: "Microservices", done: false },
          { title: "Architecture hexagonale", done: false },
        ],
      },
    ],
  },
  {
    id: "seance-tp",
    time: "10:45",
    endTime: "12:45",
    title: "Développement Web Avancé",
    defaultType: "TP",
    group: "L2 RT - Grp 1",
    room: "Labo 4",
    teacher: "Dr. El Amrani",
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
    time: "14:00",
    endTime: "17:00",
    title: "Sécurité des Systèmes",
    defaultType: "TD",
    group: "M1 SSI",
    room: "Salle 204",
    teacher: "Dr. El Amrani",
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

  return { sessions, submitFiche, approveFiche, resetDemo };
}
