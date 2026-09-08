"use client";

import { useEffect, useState } from "react";
import { enrollmentList as SEED } from "./mock-data";

export type Enrollment = (typeof SEED)[number];

const STORAGE_KEY = "edutrack:enrollment-list";

function load(): Enrollment[] {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Enrollment[]) : SEED;
  } catch {
    return SEED;
  }
}

function persist(enrollments: Enrollment[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(enrollments));
  } catch {
    // localStorage indisponible (mode privé, etc.) — l'état reste local à l'onglet.
  }
}

/** Source unique des étudiants inscrits, partagée entre Étudiants & Classes
 * (inscription), Empreintes Biométriques (statut d'enrôlement), Historique
 * des Notifications et Présence Manuelle (lecture) — sans quoi un étudiant
 * inscrit sur l'une reste invisible sur les autres. Même schéma que
 * useSharedEcuePrograms. */
export function useSharedEnrollment() {
  const [enrollment, setEnrollment] = useState<Enrollment[]>(SEED);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnrollment(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setEnrollment(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: Enrollment[]) => Enrollment[]) => {
    setEnrollment((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  return { enrollment, update };
}
