"use client";

import { useEffect } from "react";
import { EcranErreur } from "@/components/ui/EcranErreur";

/**
 * Filet de sécurité : une erreur inattendue dans une page ne montre jamais la page technique de Next.js ni le
 * détail de l'erreur, mais un écran complet qui explique, propose de réessayer et donne une référence au support.
 * Le détail reste dans la console du navigateur.
 */
export default function ErreurPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return <EcranErreur nature="inattendue" pleinEcran onReessayer={() => retry()} digest={error.digest} />;
}
