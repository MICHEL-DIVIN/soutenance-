import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { InscriptionEntity } from "../entities/inscription.entity.js";
import { genererId } from "../../common/util/id-generator.js";
import { IntrouvableException } from "../../common/exceptions/domain-exception.js";
import type { CreerInscriptionDto, ModifierInscriptionDto } from "../dto/inscription.dto.js";

@Injectable()
export class InscriptionsService {
  constructor(@InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>) {}

  creer(dto: CreerInscriptionDto) {
    return this.inscriptions.save(this.inscriptions.create(Object.assign({ id: genererId("ins"), statut: dto.statut ?? "actif" }, dto)));
  }

  async modifier(id: string, dto: ModifierInscriptionDto) {
    const i = await this.inscriptions.findOne({ where: { id } });
    if (!i) throw new IntrouvableException("Inscription introuvable.");
    Object.assign(i, dto);
    return this.inscriptions.save(i);
  }

  /** Étudiants actifs (actif ou redoublant) inscrits dans une classe pour une année donnée — utilisé par le
   * module Pointage (CU17 : l'étudiant qui scanne doit être inscrit ; CU28 : qui matérialiser en absent). */
  async etudiantsInscrits(classeId: string, anneeId: string): Promise<string[]> {
    const lignes = await this.inscriptions.find({ where: { classeId, anneeId }, select: { etudiantId: true, statut: true } });
    return lignes.filter((l) => l.statut === "actif" || l.statut === "redoublant").map((l) => l.etudiantId);
  }

  async estInscrit(etudiantId: string, classeId: string, anneeId: string): Promise<boolean> {
    const inscrits = await this.etudiantsInscrits(classeId, anneeId);
    return inscrits.includes(etudiantId);
  }

  /** Classe où l'étudiant est inscrit (actif ou redoublant) pour une année donnée — `null` si aucune. */
  async classeActuelle(etudiantId: string, anneeId: string): Promise<string | null> {
    const inscription = await this.inscriptions.findOne({ where: { etudiantId, anneeId, statut: In(["actif", "redoublant"]) } });
    return inscription?.classeId ?? null;
  }
}
