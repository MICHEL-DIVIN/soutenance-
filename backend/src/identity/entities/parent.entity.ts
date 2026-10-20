import { Column, Entity, Index, ManyToMany, PrimaryColumn } from "typeorm";
import { transformerChiffre, transformerChiffreDeterministe } from "../../common/util/transformer-chiffre.js";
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
   * `EtudiantsService`) — voir le commentaire équivalent sur `UtilisateurEntity.contact`. */
  @Column("text", { transformer: transformerChiffreDeterministe })
  contact!: string;

  @Column("text")
  lienFiliation!: string;

  @ManyToMany(() => EtudiantEntity, (etudiant) => etudiant.parents)
  etudiants!: EtudiantEntity[];
}
