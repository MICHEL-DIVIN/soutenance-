"use client";

import { useEffect, useState } from "react";
import { teacherRoster as SEED } from "./mock-data";

export type Teacher = (typeof SEED)[number];

const STORAGE_KEY = "edutrack:teacher-roster";

function load(): Teacher[] {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Teacher[]) : SEED;
  } catch {
    return SEED;
  }
}

function persist(teachers: Teacher[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(teachers));
  } catch {
    // localStorage indisponible (mode privé, etc.) - l'état reste local à l'onglet.
  }
}

/** Source unique du corps enseignant, partagée entre Affectations (qui le
 * gère : ajout/retrait) et Emploi du Temps (qui ne fait que le lire pour le
 * sélecteur "Enseignant") - sans quoi un enseignant ajouté sur l'une reste
 * invisible sur l'autre. Même schéma que useSharedEcuePrograms. */
export function useSharedTeachers() {
  const [teachers, setTeachers] = useState<Teacher[]>(SEED);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTeachers(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setTeachers(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: Teacher[]) => Teacher[]) => {
    setTeachers((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  return { teachers, update };
}
