import { redirect } from "next/navigation";
import { CadreAuth } from "@/components/auth/CadreAuth";
import { ROLE_ESPACE } from "@/lib/domain";
import { sessionCourante } from "@/lib/server/session-web";
import { FormulaireConnexion } from "./FormulaireConnexion";

export default async function PageConnexion() {
  const session = await sessionCourante();
  if (session) redirect(session.profil.motDePasseAChanger ? "/changer-mot-de-passe" : ROLE_ESPACE[session.profil.role]);
  return (
    <CadreAuth titre="Connexion" sousTitre="Accédez à votre espace avec votre identifiant." cas="CU1">
      <FormulaireConnexion demonstration={process.env.NODE_ENV !== "production"} />
    </CadreAuth>
  );
}
