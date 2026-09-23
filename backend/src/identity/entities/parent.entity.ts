import { Column, Entity, ManyToMany, PrimaryColumn } from "typeorm";
import { transformerChiffre, transformerChiffreDeterministe } from "../../common/util/transformer-chiffre.js";
import { EtudiantEntity } from "./etudiant.entity.js";

@Entity({ name: "parents" })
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
