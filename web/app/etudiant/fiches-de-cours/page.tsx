import { redirect } from "next/navigation";
import { exigerEspace } from "@/lib/server/session-web";
import { FichesDelegue } from "./FichesDelegue";

export default async function PageFichesDeCours() {
  const { profil } = await exigerEspace("etudiant");
  if (!profil.estDelegue) redirect("/etudiant");
  return <FichesDelegue />;
}
