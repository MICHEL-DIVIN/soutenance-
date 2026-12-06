"use client";

import { useEffect, useState } from "react";
import { ecuePrograms as SEED } from "./mock-data";

export type Ecue = (typeof SEED)[number];

const STORAGE_KEY = "edutrack:ecue-programs";

function load(): Ecue[] {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Ecue[]) : SEED;
  } catch {
    return SEED;
  }
}

function persist(programs: Ecue[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(programs));
  } catch {
    // localStorage indisponible (mode privé, etc.) - l'état reste local à l'onglet.
  }
}

/**
 * Source unique des ECUE, partagée entre `direction/ecue-programmes` (catalogue,
 * syllabus, validation) et `direction/affectations` (groupes, enseignants,
 * semestre). Avant cette source commune, chaque page tenait sa propre copie
 * locale (`useState(initialEcuePrograms)`) et ne voyait jamais les
 * modifications faites sur l'autre page - réaffecter un enseignant sur
 * Affectations, par exemple, restait invisible sur ECUE Programmes. Même
 * technique que useSharedSessions (localStorage + événement storage) : ces
 * deux pages sont des routes distinctes, jamais montées en même temps, donc
 * la resynchronisation au montage (pas un live-sync multi-onglet) suffit.
 */
export function useSharedEcuePrograms() {
  // Initialisé à SEED (jamais à load()) : le rendu serveur n'a pas accès à
  // localStorage et produit toujours SEED, donc le premier rendu client doit
  // matcher SEED lui aussi pour éviter un mismatch d'hydratation React - la
  // vraie valeur de localStorage n'est lue qu'après coup, dans l'effet ci-dessous.
  const [ecuePrograms, setEcuePrograms] = useState<Ecue[]>(SEED);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEcuePrograms(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setEcuePrograms(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: Ecue[]) => Ecue[]) => {
    setEcuePrograms((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  return { ecuePrograms, update };
}

/** Heures réalisées d'un ECUE, moyennées entre ses classes - une ECUE
 * mutualisée entre deux promotions ne doit pas voir une classe en avance
 * masquer une classe en retard. Base de vérité unique pour tout affichage
 * Direction (Avancement Pédagogique, Matrices & Rapports) au lieu de
 * datasets indépendants qui pouvaient afficher des chiffres différents pour
 * la même ECUE. */
export function ecueDoneHours(ecue: Ecue): number {
  if (ecue.progress.length === 0) return 0;
  const totals = ecue.progress.map((p) => Object.values(p.doneHours).reduce((s, h) => s + h, 0));
  return Math.round((totals.reduce((s, h) => s + h, 0) / totals.length) * 10) / 10;
}

export function ecueStatus(ecue: Ecue): "complete" | "en-cours" {
  return ecue.progress.every((p) => p.validated) ? "complete" : "en-cours";
}
