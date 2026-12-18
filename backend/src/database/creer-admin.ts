import "dotenv/config";
import "../config/fuseau.js";
import { DataSource } from "typeorm";
import { sslPourUrl } from "./ssl.js";
import { genererId } from "../common/util/id-generator.js";
import { erreurFormatTelephone, hacherMotDePasse, normaliserTelephone } from "../auth/securite.js";
import { genererMotDePasseTemporaire } from "../auth/services/comptes.service.js";
import { UtilisateurEntity } from "../identity/entities/utilisateur.entity.js";
import { EnseignantEntity } from "../identity/entities/enseignant.entity.js";
import { EtudiantEntity } from "../identity/entities/etudiant.entity.js";
import { PersonnelAdministratifEntity } from "../identity/entities/personnel-administratif.entity.js";
import { AdministrateurEntity } from "../identity/entities/administrateur.entity.js";
import { ParentEntity } from "../identity/entities/parent.entity.js";
import { DepartementEntity } from "../planification/entities/departement.entity.js";

/**
 * Crée un compte administrateur. C'est la seule façon d'en créer un : l'application n'a aucun écran pour
 * cela, pour que personne ne puisse se donner ce droit depuis le web. À lancer une fois au déploiement, par la
 * personne qui installe le serveur.
 *
 * Usage (depuis backend/, lit backend/.env - DIRECT_URL) :
 *   npm run build
 *   node dist/database/creer-admin.js --nom Mabiala --prenom Paul --contact +242060000000
 *   (option --identifiant, par défaut ADMIN)
 * Ne pas passer par ts-node : son chargeur ESM échoue sur @nestjs/config (Node 24 et suivants).
 *
 * Le mot de passe temporaire est affiché UNE fois dans le terminal (pas de SMS : le serveur peut ne pas avoir
 * encore de passerelle configurée) ; il doit être changé à la première connexion.
 */
function argument(nom: string): string | undefined {
  const i = process.argv.indexOf(`--${nom}`);
  return i > 0 ? process.argv[i + 1]?.trim() : undefined;
}

async function main(): Promise<void> {
  const nom = argument("nom");
  const prenom = argument("prenom");
  const contact = normaliserTelephone(argument("contact") ?? "");
  const identifiant = (argument("identifiant") ?? "ADMIN").toUpperCase();
  if (!nom || !prenom || !contact) throw new Error("Usage : creer-admin.ts --nom <nom> --prenom <prénom> --contact <téléphone> [--identifiant ADMIN]");
  const erreur = erreurFormatTelephone(contact);
  if (erreur) throw new Error(erreur);

  const dataSource = new DataSource({
    type: "postgres",
    url: process.env.DIRECT_URL,
    ssl: sslPourUrl(process.env.DIRECT_URL as string),
    synchronize: false,
    entities: [UtilisateurEntity, EnseignantEntity, EtudiantEntity, PersonnelAdministratifEntity, AdministrateurEntity, ParentEntity, DepartementEntity],
  });
  await dataSource.initialize();
  try {
    const utilisateurs = dataSource.getRepository(UtilisateurEntity);
    if (await utilisateurs.exists({ where: { identifiant } })) throw new Error(`L'identifiant ${identifiant} est déjà pris.`);
    if (await utilisateurs.exists({ where: { contact } })) throw new Error("Ce numéro de téléphone est déjà associé à un compte.");
    const motDePasse = genererMotDePasseTemporaire();
    const repo = dataSource.getRepository(AdministrateurEntity);
    await repo.save(
      repo.create({ id: genererId("usr"), identifiant, nom, prenom, contact, statutCompte: "actif", motDePasseHash: await hacherMotDePasse(motDePasse), motDePasseAChanger: true }),
    );
    console.log(`✓ Administrateur ${identifiant} créé.`);
    console.log(`  Mot de passe temporaire (à changer à la première connexion) : ${motDePasse}`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((erreur) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exit(1);
});
