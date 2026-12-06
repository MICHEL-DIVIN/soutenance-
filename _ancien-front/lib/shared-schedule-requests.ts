"use client";

import { useEffect, useState } from "react";

export type ScheduleRequest = {
  id: string;
  session: string;
  newRoom: string;
  newTime: string;
  motif: string;
  requestedAt: string;
};

const STORAGE_KEY = "edutrack:schedule-requests";

function load(): ScheduleRequest[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ScheduleRequest[]) : [];
  } catch {
    return [];
  }
}

function persist(requests: ScheduleRequest[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
  } catch {
    // localStorage indisponible (mode privé, etc.) - l'état reste local à l'onglet.
  }
}

/** Demandes d'exception de planification (changement de salle/heure) soumises
 * par le Bureau de Classe - auparavant un bouton "Soumettre" qui affichait un
 * message de succès sans rien enregistrer nulle part ; la Direction n'avait
 * donc aucun moyen réel de les voir. Vide par défaut (pas de fausse demande
 * pré-remplie) : la liste ne contient que ce qu'un Bureau de Classe a
 * réellement soumis depuis /bureau-classe/incidents. */
export function useSharedScheduleRequests() {
  const [requests, setRequests] = useState<ScheduleRequest[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRequests(load());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setRequests(load());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const update = (updater: (prev: ScheduleRequest[]) => ScheduleRequest[]) => {
    setRequests((prev) => {
      const next = updater(prev);
      persist(next);
      return next;
    });
  };

  return { requests, update };
}
