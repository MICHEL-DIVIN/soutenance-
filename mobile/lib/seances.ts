import { useState } from "react";
import { router } from "expo-router";
import { api, messageErreur } from "./api";
import type { SeanceVue } from "./types";

/** CU23 — Démarrer une séance depuis une liste (Accueil, Mes séances), puis ouvrir le QR et l'appel. */
export function useDemarrerSeance() {
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const demarrer = async (s: SeanceVue) => {
    setErreur(null);
    setEnCours(s.id);
    try {
      await api(`seances/${s.id}/demarrage`, { methode: "POST" });
      router.push(`/seance/${s.id}`);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(null);
    }
  };

  return { demarrer, enCours, erreur };
}
