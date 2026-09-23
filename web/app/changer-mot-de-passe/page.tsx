import { redirect } from "next/navigation";
import { CadreAuth } from "@/components/auth/CadreAuth";
import { FormulaireMotDePasse } from "@/components/auth/FormulaireMotDePasse";
import { sessionCourante } from "@/lib/server/session-web";

export default async function PageChangerMotDePasse() {
  const session = await sessionCourante();
  if (!session) redirect("/connexion");
  return (
    <CadreAuth titre="Nouveau mot de passe" sousTitre={`Compte ${session.profil.identifiant} — ${session.profil.prenom} ${session.profil.nom}`} cas="CU25">
      <div className="rounded-[20px] bg-surface p-6 card-elevated">
        <FormulaireMotDePasse impose={session.profil.motDePasseAChanger} />
      </div>
    </CadreAuth>
  );
}
