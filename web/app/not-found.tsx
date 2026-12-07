import type { Metadata } from "next";
import { EcranErreur } from "@/components/ui/EcranErreur";

export const metadata: Metadata = { title: "Page introuvable - eduKa" };

/** Adresse qui ne correspond à aucune page, ou `notFound()` appelé par une page : écran 404 complet. */
export default function PageIntrouvable() {
  return <EcranErreur nature="introuvable" pleinEcran />;
}
