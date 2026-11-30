"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ProfilSession, Role } from "@/lib/domain";

type SessionEspace = { role: Role; profil: ProfilSession };

const Contexte = createContext<SessionEspace | null>(null);

/** Profil et espace courants, posés une fois par `AppShell` : les composants d'une page (bandeau d'accueil…) les
 * lisent sans qu'on les passe de page en page. */
export function SessionEspaceProvider({ role, profil, children }: SessionEspace & { children: ReactNode }) {
  return <Contexte.Provider value={{ role, profil }}>{children}</Contexte.Provider>;
}

export function useSessionEspace(): SessionEspace {
  const valeur = useContext(Contexte);
  if (!valeur) throw new Error("useSessionEspace doit être utilisé sous AppShell.");
  return valeur;
}
