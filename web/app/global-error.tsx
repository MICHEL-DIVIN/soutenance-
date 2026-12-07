"use client";

import { useEffect } from "react";
import { EcranErreur } from "@/components/ui/EcranErreur";
import "./globals.css";

/**
 * Erreur dans la mise en page racine elle-même : `error.tsx` ne peut plus s'afficher, Next.js rend ce fichier à la
 * place de tout le document. Il doit donc fournir ses propres balises `<html>` et `<body>`.
 */
export default function ErreurGlobale({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="fr">
      <body className="min-h-full bg-paper text-ink antialiased">
        <title>Erreur - eduKa</title>
        <EcranErreur nature="inattendue" pleinEcran onReessayer={() => retry()} digest={error.digest} />
      </body>
    </html>
  );
}
