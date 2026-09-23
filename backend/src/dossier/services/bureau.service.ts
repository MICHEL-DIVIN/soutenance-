import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { BureauDeClasseEntity, type RoleBureau } from "../entities/bureau-de-classe.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { filtresDefinis } from "../../common/util/filtres.js";
import type { CreerElectionDto } from "../dto/bureau.dto.js";

@Injectable()
export class BureauService {
  constructor(@InjectRepository(BureauDeClasseEntity) private readonly bureaux: Repository<BureauDeClasseEntity>) {}

  async creerElection(dto: CreerElectionDto) {
    const cree = await this.bureaux.save(this.bureaux.create(Object.assign({ id: genererId("bur") }, dto)));
    const avecEtudiant = await this.bureaux.findOne({ where: { id: cree.id }, relations: { etudiant: true } });
    return this.versVue(avecEtudiant as BureauDeClasseEntity);
  }

  /** Porte `listerBureaux`/`MandatVue` de `lib/server/vues.ts` — « en exercice » = l'élection la plus
   * récente pour ce (classe, année, rôle), voir `detenteurActuel`. */
  async lister(classeId?: string, anneeId?: string) {
    const bureaux = await this.bureaux.find({ where: filtresDefinis({ classeId, anneeId }), relations: { etudiant: true }, order: { dateElection: "DESC" } });
    if (bureaux.length === 0) return [];
    const enExercice = new Set<string>();
    for (const cle of new Set(bureaux.map((b) => `${b.classeId}:${b.anneeId}:${b.role}`))) {
      const [classe, annee, role] = cle.split(":");
      const detenteur = bureaux.find((b) => b.classeId === classe && b.anneeId === annee && b.role === role);
      if (detenteur) enExercice.add(detenteur.id);
    }
    return bureaux.map((b) => this.versVue(b, enExercice.has(b.id)));
  }

  private versVue(b: BureauDeClasseEntity, enExercice = false) {
    return {
      id: b.id,
      classeId: b.classeId,
      anneeId: b.anneeId,
      role: b.role,
      dateElection: b.dateElection,
      etudiant: { id: b.etudiant.id, nom: b.etudiant.nom, prenom: b.etudiant.prenom, matricule: b.etudiant.matricule },
      enExercice,
    };
  }

  /** « En exercice » = l'élection la plus récente pour ce (classe, année, rôle) — jamais une suppression, une
   * nouvelle élection supersède silencieusement la précédente. */
  async detenteurActuel(classeId: string, anneeId: string, role: RoleBureau): Promise<string | null> {
    const election = await this.bureaux.findOne({ where: { classeId, anneeId, role }, order: { dateElection: "DESC" } });
    return election?.etudiantId ?? null;
  }

  /** CU5 : un délégué OU un sous-délégué de sa classe actuelle peut soumettre la fiche de cours. */
  async detientUnMandat(etudiantId: string, classeId: string, anneeId: string): Promise<boolean> {
    const [delegue, sousDelegue] = await Promise.all([
      this.detenteurActuel(classeId, anneeId, "delegue"),
      this.detenteurActuel(classeId, anneeId, "sous_delegue"),
    ]);
    return delegue === etudiantId || sousDelegue === etudiantId;
  }
}
