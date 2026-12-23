import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, TableInheritance } from "typeorm";
import { transformerChiffre, transformerChiffreDeterministe } from "../../common/util/transformer-chiffre.js";
import { STATUT_COMPTE, type StatutCompte } from "./enums.js";

/**
 * Table unique avec héritage mono-table (Single Table Inheritance) pour les trois sous-types d'utilisateur
 * (`EnseignantEntity`, `EtudiantEntity`, `PersonnelAdministratifEntity`), discriminés par la colonne `type`.
 * Remplace la partie « utilisateurs » de `lib/domain.ts` (`Utilisateur`/`Enseignant`/`Etudiant`/
 * `PersonnelAdministratif`) + `UtilisateurStocke` de `lib/server/db.ts` (qui ajoute `motDePasseHash`, jamais
 * exposé dans les DTO renvoyés aux clients - voir `ProfilSession`).
 */
/** Un numéro de téléphone n'appartient qu'à un compte (le chiffrement déterministe du contact rend l'index
 * possible) ; identifiant unique sans tenir compte de la casse, comme la recherche à la connexion. */
@Entity({ name: "utilisateurs" })
@Index("UQ_utilisateurs_contact", ["contact"], { unique: true, where: `"contact" IS NOT NULL` })
@Index("UQ_utilisateurs_identifiant_ci", { synchronize: false })
/** Index partiel anti-fraude « un téléphone, un étudiant » (migration ModeHorsLigne) : déclaré pour que
 * `migration:generate` ne propose jamais de le supprimer. */
@Index("IDX_appareil_unique_etudiant", { synchronize: false })
/** Matricule unique (étudiants et enseignants partagent la colonne ; migration AlignementStructureMemoire). */
@Index("UQ_utilisateurs_matricule", { synchronize: false })
@TableInheritance({ column: { type: "varchar", name: "type" } })
export abstract class UtilisateurEntity {
  @PrimaryColumn("text")
  id!: string;

  @Index({ unique: true })
  @Column("text")
  identifiant!: string;

  /** Chiffré au repos (AES-256-GCM, IV aléatoire) - voir `common/util/chiffrement.ts`. Jamais comparé par
   * égalité SQL ni recherché en base : le filtrage/tri par nom se fait en mémoire après déchiffrement
   * transparent (voir les appelants de `ComptesService.listerComptesEtudiants`/`EtudiantsService.lister`). */
  @Column("text", { transformer: transformerChiffre })
  nom!: string;

  @Column("text", { transformer: transformerChiffre })
  prenom!: string;

  /** Chiffré au repos, mais de façon déterministe (même valeur → même chiffré) pour que `WHERE contact = ...`
   * continue de fonctionner (vérification d'unicité à la création/au changement de numéro) - voir
   * `chiffrerDeterministe` pour le compromis de sécurité que ce choix implique. `null` : étudiant inscrit sans
   * téléphone (liste de la secrétaire), complété plus tard par la Scolarité ou par l'étudiant. */
  @Column("text", { transformer: transformerChiffreDeterministe, nullable: true })
  contact!: string | null;

  @Column("timestamptz", { nullable: true })
  dernierAcces!: Date | null;

  @Column({ type: "enum", enum: STATUT_COMPTE, enumName: "statut_compte", default: "en_attente_activation" })
  statutCompte!: StatutCompte;

  @Column("text", { nullable: true })
  identifiantAppareil!: string | null;

  /** Description lisible du téléphone qui a activé le compte (marque, modèle, système) et date de
   * l'activation - consultées par la Scolarité si un étudiant signale une activation qui n'est pas de lui. */
  @Column("text", { nullable: true })
  appareilDecrit!: string | null;

  @Column("timestamptz", { nullable: true })
  activeLe!: Date | null;

  @Column("boolean", { default: false })
  motDePasseAChanger!: boolean;

  /** Jamais renvoyé dans un DTO client - voir `ProfilSession` dans lib/domain.ts. */
  @Column("text", { nullable: true })
  motDePasseHash!: string | null;

  /** Compteur persistant des échecs, utilisé pour ralentir progressivement les attaques distribuées. */
  @Column("integer", { default: 0 })
  echecsConnexion!: number;

  @Column("timestamptz", { nullable: true })
  derniereTentativeConnexionEchouee!: Date | null;

  @Column("timestamptz", { nullable: true })
  connexionBloqueeJusqua!: Date | null;

  @CreateDateColumn({ type: "timestamptz" })
  creeLe!: Date;
}
