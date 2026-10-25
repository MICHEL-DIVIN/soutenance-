"use client";

import { useEffect } from "react";
import { Bouton } from "@/components/ui/Kit";

/**
 * Filet de sécurité : une erreur inattendue dans une page ne montre jamais la page technique de Next.js ni le
 * détail de l'erreur, seulement ce message. Le détail reste dans la console du navigateur, pour le support.
 */
export default function ErreurPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
      <h1 className="text-xl font-semibold text-ink">Une erreur est survenue</h1>
      <p className="max-w-sm text-sm text-ink-muted">Cette page n&apos;a pas pu s&apos;afficher. Réessayez dans un instant ; si le problème persiste, contactez la Scolarité.</p>
      <Bouton onClick={() => retry()}>Réessayer</Bouton>
    </main>
  );
}
