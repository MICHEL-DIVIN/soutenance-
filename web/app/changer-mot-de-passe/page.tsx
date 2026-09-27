import { redirect } from "next/navigation";
import { CadreAuth, CarteAuth } from "@/components/auth/CadreAuth";
import { FormulaireMotDePasse } from "@/components/auth/FormulaireMotDePasse";
import { sessionCourante } from "@/lib/server/session-web";

export default async function PageChangerMotDePasse() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <CadreAuth titre="Nouveau mot de passe" sousTitre={`Compte ${session.profil.identifiant} — ${session.profil.prenom} ${session.profil.nom}`}>
      <CarteAuth>
        <FormulaireMotDePasse impose={session.profil.motDePasseAChanger} cadreAuth />
      </CarteAuth>
    </CadreAuth>
  );
}
