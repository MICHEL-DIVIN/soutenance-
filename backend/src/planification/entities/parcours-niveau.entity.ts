import { Entity, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from "typeorm";
import { ParcoursEntity } from "./parcours.entity.js";
import { NiveauEntity } from "./niveau.entity.js";

/** Association « couvre » : les niveaux qu'un parcours couvre (Licence 1 et 2 pour un tronc commun, Licence 3 pour une
 * spécialité…). Une classe et une UE ne se rattachent à un parcours que sur un niveau qu'il couvre. */
@Entity({ name: "parcours_niveaux" })
export class ParcoursNiveauEntity {
  @PrimaryColumn("text")
  parcoursId!: string;

  @PrimaryColumn("text")
  niveauId!: string;

  @ManyToOne(() => ParcoursEntity, (p) => p.niveaux, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "parcoursId" })
  parcours!: Relation<ParcoursEntity>;

  @ManyToOne(() => NiveauEntity, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "niveauId" })
  niveau!: NiveauEntity;
}
