import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { timingSafeEqual } from "node:crypto";
import { Repository } from "typeorm";
import { CodeVerificationEntity } from "../entities/code-verification.entity.js";
import type { ObjetCode } from "../entities/enums.js";
import { codeUsageUnique, hacherCode } from "../securite.js";
import { genererId } from "../../common/util/id-generator.js";

const DUREE_CODE_MS = 10 * 60 * 1000; // 10 minutes, identique à lib/server/modules/comptes.ts
const TENTATIVES_MAX = 5;
/** Un code d'activation est remis en main propre par la scolarité : il reste valable 7 jours. */
export const DUREE_CODE_ACTIVATION_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class OtpService {
  constructor(@InjectRepository(CodeVerificationEntity) private readonly codes: Repository<CodeVerificationEntity>) {}

  /** Retourne le code EN CLAIR (à envoyer par SMS) - seul son hash est persisté. */
  async creer(utilisateurId: string, objet: ObjetCode, nouveauContact: string | null = null, dureeMs = DUREE_CODE_MS): Promise<string> {
    const code = codeUsageUnique();
    await this.codes.save(
      this.codes.create({
        id: genererId("cod"),
        objet,
        utilisateurId,
        codeHash: hacherCode(code),
        nouveauContact,
        expireA: new Date(Date.now() + dureeMs),
      }),
    );
    return code;
  }

  /**
   * Porte `consommerCode` de `lib/server/modules/comptes.ts` : valide (expiration, tentatives, usage unique)
   * puis marque le code consommé de façon atomique (`UPDATE ... WHERE utilise=false RETURNING *`), pour
   * empêcher qu'une même tentative valide serve deux fois en cas de requêtes concurrentes.
   */
  async consommer(utilisateurId: string, objet: ObjetCode, codeSaisi: string): Promise<CodeVerificationEntity | null> {
    const ligne = await this.codes.findOne({
      where: { utilisateurId, objet, utilise: false },
      order: { creeLe: "DESC" },
    });
    if (!ligne) return null;
    if (ligne.expireA.getTime() < Date.now()) return null;
    if (ligne.tentatives >= TENTATIVES_MAX) return null;

    const empreinteAttendue = Buffer.from(ligne.codeHash, "hex");
    const empreinteRecue = Buffer.from(hacherCode(codeSaisi), "hex");
    if (empreinteAttendue.length !== empreinteRecue.length || !timingSafeEqual(empreinteAttendue, empreinteRecue)) {
      await this.codes.increment({ id: ligne.id }, "tentatives", 1);
      return null;
    }

    const resultat = await this.codes
      .createQueryBuilder()
      .update(CodeVerificationEntity)
      .set({ utilise: true })
      .where("id = :id AND utilise = false", { id: ligne.id })
      .execute();
    if (resultat.affected !== 1) return null; // consommé entre-temps par une autre requête

    ligne.utilise = true;
    return ligne;
  }
}
