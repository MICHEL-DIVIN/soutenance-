"use client";

import { useEffect, useState } from "react";

export type Incident = {
  id: string;
  date: string;
  type: string;
  room: string;
  status: "ouvert" | "traite";
  source: "Enseignant" | "Bureau de Classe";
  reportedBy: string;
};

const STORAGE_KEY = "edutrack:incidents";

const SEED: Incident[] = [
  { id: "inc-1", date: "Aujourd'hui, 09:45", type: "Vidéoprojecteur HS", room: "Amphi B", status: "ouvert", source: "Enseignant", reportedBy: "Dr. M. Ndiaye" },
  { id: "inc-2", date: "12 Nov 2023", type: "Panne de climatisation", room: "Salle 302", status: "traite", source: "Enseignant", reportedBy: "Dr. M. Ndiaye" },
  { id: "inc-3", date: "12 Nov, 09:15", type: "Absence non justifiée", room: "Amphi A", status: "traite", source: "Bureau de Classe", reportedBy: "Amadou Fall" },
  { id: "inc-4", date: "14 Nov, 14:30", type: "Matériel défaillant", room: "Salle 104", status: "ouvert", source: "Bureau de Classe", reportedBy: "Amadou Fall" },
  { id: "inc-5", date: "02 Nov, 10:00", type: "Conflit horaire", room: "Labo C", status: "traite", source: "Bureau de Classe", reportedBy: "Amadou Fall" },
];

function load(): Incident[] {
  if (typeof window === "undefined") return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Incident[]) : SEED;
  } catch {
    return SEED;
  }
}

function persist(incidents: Incident[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(incidents));
  } catch {
    // localStorage indisponible (mode privé, etc.) — l'état reste local à l'onglet.
  }
}

/** Journal d'incidents unique, partagé entre les deux rôles qui en signalent
 * (Enseignant, Bureau de Classe) — remplace deux `useState` locaux
 * indépendants (`incidentHistory`, `bureauIncidentHistory`) qui rendaient
 * chaque rapport invisible à la Direction, seule à ne jamais rien voir des
 * deux. Même schéma que useSharedEcuePrograms. */
export function useSharedIncidents() {
  const [incidents, setIncidents] = useState<Incident[]>(SEED);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIncidents(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setIncidents(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: Incident[]) => Incident[]) => {
    setIncidents((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  return { incidents, update };
}
