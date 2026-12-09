import { ChildEntity, Column, JoinTable, ManyToMany } from "typeorm";
import { transformerChiffre } from "../../common/util/transformer-chiffre.js";
import { UtilisateurEntity } from "./utilisateur.entity.js";
import { ParentEntity } from "./parent.entity.js";

@ChildEntity("etudiant")
export class EtudiantEntity extends UtilisateurEntity {
  @Column("text")
  matricule!: string;

  /** Chiffré au repos - colonne `text` (pas `date`) car elle porte un chiffré, jamais comparée/triée en SQL.
   * Toujours au format `AAAA-MM-JJ` une fois déchiffrée (voir `dossier/dto/etudiant.dto.ts`). `null` : inscrit
   * depuis une liste de la Scolarité qui ne la donne pas (à compléter dans le dossier). */
  @Column("text", { nullable: true, transformer: transformerChiffre })
  dateNaissance!: string | null;

  /** Photo d'identité déposée par la Scolarité (fiche étudiant) : chemin dans le stockage des fichiers, où elle est
   * chiffrée comme les justificatifs. `null` tant qu'aucune photo n'a été déposée. */
  @Column("text", { nullable: true })
  photoChemin!: string | null;

  /**
   * Remplace le tableau `Parent.etudiantIds` de lib/domain.ts par une vraie table de jonction
   * (`parents_etudiants`), propriétaire de la relation côté Étudiant.
   */
  @ManyToMany(() => ParentEntity, (parent) => parent.etudiants)
  @JoinTable({
    name: "parents_etudiants",
    joinColumn: { name: "etudiant_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "parent_id", referencedColumnName: "id" },
  })
  parents!: ParentEntity[];
}
