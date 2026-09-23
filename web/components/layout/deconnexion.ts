"use client";

import { api } from "@/lib/client/api";

export async function deconnecter() {
  await api("auth/deconnexion", { methode: "POST" }).catch(() => null);
  window.location.href = "/connexion";
}
