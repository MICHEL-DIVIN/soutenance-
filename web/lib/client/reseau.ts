"use client";

import { useEffect, useState } from "react";

/** Détection de connectivité (CU18 hors ligne) côté web — `navigator.onLine` + les évènements `online`/
 * `offline` suffisent ici : contrairement au mobile, le web n'a pas de file de scans à drainer (il ne fait
 * qu'afficher le QR, jamais scanner), donc pas besoin d'une librairie de détection plus fine que NetInfo. */
export function useEnLigne(): boolean {
  const [enLigne, setEnLigne] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));

  useEffect(() => {
    const surLigne = () => setEnLigne(true);
    const horsLigne = () => setEnLigne(false);
    window.addEventListener("online", surLigne);
    window.addEventListener("offline", horsLigne);
    return () => {
      window.removeEventListener("online", surLigne);
      window.removeEventListener("offline", horsLigne);
    };
  }, []);

  return enLigne;
}
