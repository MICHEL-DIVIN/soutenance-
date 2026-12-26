import "dotenv/config";
import "../config/fuseau.js";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { EnseignantEntity } from "../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../identity/entities/administrateur.entity.js";
import { ParentEntity } from "../identity/entities/parent.entity.js";
import { SequenceService } from "../common/services/sequence.service.js";
import { FORMAT_MATRICULE_PERSONNEL, codeDivision, formaterMatriculePersonnel } from "../dossier/matricule.js";

/**
 * Donne un matricule « DAP-MB-01-26 » aux comptes du personnel qui ont encore un ancien identifiant
 * (DIRECTION, SCOLARITE, PERS-0001…). Le mot de passe et les sessions ne changent pas : seul l'identifiant
 * de connexion change.
 *
 * Usage (depuis backend/, lit backend/.env - DIRECT_URL) :
 *   npm run build
 *   node dist/database/matricules-personnel.js              (affiche ce qui serait fait, n'écrit rien)
 *   node dist/database/matricules-personnel.js --appliquer  (écrit)
 */
async function main(): Promise<void> {
  const appliquer = process.argv.includes("--appliquer");
  const dataSource = new DataSource({
    type: "postgres",
    url: process.env.DIRECT_URL,
    ssl: sslPourUrl(process.env.DIRECT_URL as string),
    synchronize: false,
    entities: [UtilisateurEntity, EnseignantEntity, EtudiantEntity, PersonnelAdministratifEntity, AdministrateurEntity, ParentEntity],
  });
  await dataSource.initialize();
  const sequences = new SequenceService();
  try {
    await dataSource.transaction(async (manager) => {
      const personnel = await manager.getRepository(PersonnelAdministratifEntity).find({ order: { creeLe: "ASC" } });
      const aRenommer = personnel.filter((p) => !FORMAT_MATRICULE_PERSONNEL.test(p.identifiant));
      if (aRenommer.length === 0) console.log("Aucun compte à renommer.");
      for (const p of aRenommer) {
        const division = codeDivision(p.fonction);
        const n = await sequences.prochaineValeur(manager, `personnel_${division}`);
        const matricule = formaterMatriculePersonnel(division, p.nom, p.prenom, n, new Date(p.creeLe).getFullYear());
        console.log(`${p.identifiant} → ${matricule}`);
        if (appliquer) await manager.getRepository(UtilisateurEntity).update({ id: p.id }, { identifiant: matricule });
      }
      if (!appliquer) throw new Error("ESSAI");
    });
    console.log("✓ Matricules enregistrés.");
  } catch (erreur) {
    if (erreur instanceof Error && erreur.message === "ESSAI") console.log("(essai : rien n'est écrit ; relancer avec --appliquer)");
    else throw erreur;
  } finally {
    await dataSource.destroy();
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
