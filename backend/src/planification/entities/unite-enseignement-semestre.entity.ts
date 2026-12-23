import { Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, type Relation } from "typeorm";
import { UniteEnseignementEntity } from "./unite-enseignement.entity.js";
import { SemestreEntity } from "./semestre.entity.js";

/**
 * Association UE-Semestre (`ue_semestre` du schéma relationnel) : une UE se déroule au cours d'un ou de plusieurs
 * semestres de son parcours. Clé composée de ses deux clés étrangères ; supprimer l'UE supprime ses rattachements,
 * un semestre encore utilisé par une UE ne se supprime pas.
 */
@Entity({ name: "unites_enseignement_semestres" })
export class UniteEnseignementSemestreEntity {
  @Index()
  @PrimaryColumn("text")
  uniteId!: string;

  @Index()
  @PrimaryColumn("text")
  semestreId!: string;

  @ManyToOne(() => UniteEnseignementEntity, (u) => u.semestres, { onDelete: "CASCADE", nullable: false })
  @JoinColumn({ name: "uniteId" })
  unite!: Relation<UniteEnseignementEntity>;

  @ManyToOne(() => SemestreEntity, { onDelete: "RESTRICT", nullable: false })
  @JoinColumn({ name: "semestreId" })
  semestre!: SemestreEntity;
}
