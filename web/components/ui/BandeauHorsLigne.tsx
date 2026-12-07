"use client";

import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";

/**
 * Bandeau global de connexion : il apparaît dès que le navigateur perd le réseau, puis confirme brièvement le
 * retour de la connexion. L'utilisateur comprend ainsi pourquoi une page ne se charge pas avant même l'erreur.
 */
export function BandeauHorsLigne() {
  const [horsLigne, setHorsLigne] = useState(false);
  const [retour, setRetour] = useState(false);

  useEffect(() => {
    let minuteur: ReturnType<typeof setTimeout> | undefined;
    const surPerte = () => {
      clearTimeout(minuteur);
      setRetour(false);
      setHorsLigne(true);
    };
    const surRetour = () => {
      setHorsLigne(false);
      setRetour(true);
      minuteur = setTimeout(() => setRetour(false), 3000);
    };
    if (!navigator.onLine) surPerte();
    window.addEventListener("offline", surPerte);
    window.addEventListener("online", surRetour);
    return () => {
      clearTimeout(minuteur);
      window.removeEventListener("offline", surPerte);
      window.removeEventListener("online", surRetour);
    };
  }, []);

  if (!horsLigne && !retour) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-x-0 bottom-4 z-[60] mx-auto flex w-fit max-w-[92vw] items-center gap-2.5 rounded-full px-4 py-2.5 text-sm font-medium text-white shadow-xl motion-safe:animate-[apparition_.25s_ease-out] ${
        horsLigne ? "bg-ink" : "bg-success"
      }`}
    >
      {horsLigne ? <WifiOff size={16} /> : <Wifi size={16} />}
      {horsLigne ? "Vous êtes hors ligne. Les pages se rechargeront au retour de la connexion." : "Connexion rétablie."}
    </div>
  );
}
