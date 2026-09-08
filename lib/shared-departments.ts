"use client";

import { useEffect, useState } from "react";
import { departments as SEED } from "./mock-data";
import type { Department } from "./mock-data";

const STORAGE_KEY = "edutrack:departments";

function load(): Department[] {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Department[]) : SEED;
  } catch {
    return SEED;
  }
}

function persist(departments: Department[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(departments));
  } catch {
    // localStorage indisponible (mode privé, etc.) — l'état reste local à l'onglet.
  }
}

/** Source unique de la structure Département > Parcours > Classe, partagée
 * entre Direction (qui la définit : departements/page.tsx) et Scolarité (qui
 * y inscrit des étudiants : etudiants-classes/page.tsx) — même schéma que
 * useSharedEcuePrograms/useSharedSessions. */
export function useSharedDepartments() {
  const [departments, setDepartments] = useState<Department[]>(SEED);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDepartments(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setDepartments(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: Department[]) => Department[]) => {
    setDepartments((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  return { departments, update };
}
