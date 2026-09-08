"use client";

import { useEffect, useState } from "react";
import { alertThresholds as SEED } from "./mock-data";

export type AlertThresholds = typeof SEED;

const STORAGE_KEY = "edutrack:alert-thresholds";

function load(): AlertThresholds {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AlertThresholds) : SEED;
  } catch {
    return SEED;
  }
}

function persist(thresholds: AlertThresholds) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(thresholds));
  } catch {
    // localStorage indisponible (mode privé, etc.) — l'état reste local à l'onglet.
  }
}

/** Politique d'alerte unique de l'établissement, partagée entre Direction et
 * Scolarité (qui montent toutes deux AlertThresholdsForm sur leur propre
 * route) — auparavant deux brouillons locaux indépendants, perdus au
 * changement de page, sans lien entre les deux. Même schéma que
 * useSharedEcuePrograms. */
export function useSharedAlertThresholds() {
  const [thresholds, setThresholds] = useState<AlertThresholds>(SEED);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThresholds(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setThresholds(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const save = (next: AlertThresholds) => {
    setThresholds(next);
    persist(next);
  };

  return { thresholds, save };
}
