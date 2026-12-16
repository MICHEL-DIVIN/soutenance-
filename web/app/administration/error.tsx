"use client";

import { useEffect } from "react";
import { EcranErreur } from "@/components/ui/EcranErreur";

/** Erreur dans une page de l'espace : l'écran s'affiche dans l'espace, menu compris, pour repartir ailleurs. */
export default function ErreurEspace({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <EcranErreur nature="inattendue" accueil="/administration" onReessayer={() => retry()} digest={error.digest} />;
}
