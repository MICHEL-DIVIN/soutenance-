import { Column, Entity, Index, ManyToMany, PrimaryColumn } from "typeorm";
import { transformerChiffre, transformerChiffreDeterministe } from "../../common/util/transformer-chiffre.js";
import type { LienFiliation } from "../../dossier/entities/enums.js";
import { EtudiantEntity } from "./etudiant.entity.js";

/** Un parent est identifié par son numéro : frères et sœurs partagent la même fiche, jamais dupliquée. */
@Entity({ name: "parents" })
@Index("UQ_parents_contact", ["contact"], { unique: true })
export class ParentEntity {
  @PrimaryColumn("text")
  id!: string;

  @Column("text", { transformer: transformerChiffre })
  nom!: string;

  @Column("text", { transformer: transformerChiffre })
  prenom!: string;

  /** Déterministe : recherché par égalité (dédoublonnage d'un parent déjà connu par son numéro, voir
   * `EtudiantsService`) - voir le commentaire équivalent sur `UtilisateurEntity.contact`. */
  @Column("text", { transformer: transformerChiffreDeterministe })
  contact!: string;

  /** Colonne texte libre (pas d'enum Postgres) - les valeurs admises sont contrôlées côté DTO, voir
   * `dossier/entities/enums.ts`. « Mère »/« Père » sont uniques par étudiant, jamais « Tuteur ». */
  @Column("text")
  lienFiliation!: LienFiliation;

  @ManyToMany(() => EtudiantEntity, (etudiant) => etudiant.parents)
  etudiants!: EtudiantEntity[];
}
