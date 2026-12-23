import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import { STORAGE_PROVIDER, type StorageProvider } from "../storage/storage-provider.interface.js";
import { aujourdhui } from "../common/util/dates.js";
import { JournalService } from "./journal.service.js";

/**
 * Loi n° 29-2019 (mémoire, 1.1.6) : les données personnelles sont conservées un an, puis purgées automatiquement.
 * Le délai est une règle du mémoire, pas un réglage : il n'est donc pas modifiable depuis les paramètres.
 */
export const DUREE_CONSERVATION_JOURS = 365;
/** La purge passe une fois par jour, à partir de cette heure locale (après la sauvegarde de 2 h). */
export const HEURE_CONSERVATION = 3;
/** Pièces justificatives traitées par lot : la première purge en production peut en compter beaucoup. */
const LOT_PIECES = 200;

/** Ce que chaque purge efface, avec le libellé inscrit au journal. */
export const PURGES = {
  pieces: "Pièces justificatives et leurs fichiers",
  presences: "Positions, appareil et motifs des présences",
  sms: "SMS envoyés (destinataire et texte)",
  avis: "Notifications",
  appareils: "Appareils connus des comptes",
} as const;
export type Purge = keyof typeof PURGES;

export type BilanConservation = {
  limite: Date;
  lignes: Partial<Record<Purge, number>>;
  /** Purges en échec : les autres ont quand même eu lieu, celle-ci sera retentée au prochain passage. */
  echecs: Partial<Record<Purge, string>>;
};

/**
 * Purge quotidienne des données personnelles de plus d'un an. Ce qui est gardé, et pourquoi :
 *   - la présence elle-même (statut, heure, mode, justificatif accepté ou refusé) : c'est le dossier d'assiduité
 *     de l'étudiant, que les statistiques et les exports relisent. Seuls la position, l'identifiant du téléphone,
 *     l'heure relevée par le téléphone et les motifs (qui peuvent évoquer la santé) en sont effacés ;
 *   - le journal des actions : il ne peut être ni modifié ni supprimé (déclencheur PostgreSQL, RG41). La purge n'y
 *     touche pas et y inscrit au contraire ce qu'elle a effacé. Il ne contient ni position ni pièce justificative ;
 *   - les sessions et codes de vérification : déjà supprimés dès leur expiration par la purge horaire.
 * Chaque purge est indépendante : une erreur sur l'une n'empêche pas les autres.
 */
@Injectable()
export class ConservationService {
  private readonly logger = new Logger(ConservationService.name);
  /** Jour du dernier passage complet, tenu en mémoire : un redémarrage refait un passage, sans effet de plus. */
  private dernierPassage: string | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly journal: JournalService,
    @Inject(STORAGE_PROVIDER) private readonly stockage: StorageProvider,
  ) {}

  /** Appelé chaque heure par l'ordonnanceur : ne purge qu'une fois par jour, à partir de 3 h. */
  async purgerSiNecessaire(maintenant = new Date()): Promise<BilanConservation | null> {
    if (maintenant.getHours() < HEURE_CONSERVATION) return null;
    const jour = aujourdhui();
    if (this.dernierPassage === jour) return null;
    const bilan = await this.purger(maintenant);
    // Un passage en échec est retenté à l'heure suivante ; réussi, il ne revient que le lendemain.
    if (Object.keys(bilan.echecs).length === 0) this.dernierPassage = jour;
    return bilan;
  }

  async purger(maintenant = new Date()): Promise<BilanConservation> {
    const limite = new Date(maintenant.getTime() - DUREE_CONSERVATION_JOURS * 86_400_000);
    const bilan: BilanConservation = { limite, lignes: {}, echecs: {} };
    const etapes: [Purge, () => Promise<{ lignes: number; details?: string }>][] = [
      ["pieces", () => this.purgerPieces(limite)],
      ["presences", () => this.compter(this.dataSource.query(SQL_PRESENCES, [limite]))],
      ["sms", () => this.compter(this.dataSource.query(`DELETE FROM "envois_sms" WHERE "date" < $1`, [limite]))],
      ["avis", () => this.compter(this.dataSource.query(`DELETE FROM "avis" WHERE "creeLe" < $1`, [limite]))],
      ["appareils", () => this.compter(this.dataSource.query(`DELETE FROM "appareils_connus" WHERE "derniereConnexion" < $1`, [limite]))],
    ];
    for (const [purge, executer] of etapes) {
      try {
        const { lignes, details } = await executer();
        bilan.lignes[purge] = lignes;
        if (lignes > 0 || details) {
          await this.journal.noter(null, "donnees_purgees", PURGES[purge], details ?? `${lignes} ligne(s) de plus de ${DUREE_CONSERVATION_JOURS} jours`);
        }
        if (details) bilan.echecs[purge] = details;
      } catch (erreur) {
        const message = erreur instanceof Error ? erreur.message : String(erreur);
        bilan.echecs[purge] = message;
        this.logger.error(`Échec de la purge « ${PURGES[purge]} ».`, erreur instanceof Error ? erreur.stack : erreur);
        await this.journal.noter(null, "purge_donnees_echouee", PURGES[purge], message);
      }
    }
    return bilan;
  }

  /** `query` renvoie `[lignes, nombre]` pour un UPDATE ou un DELETE sous PostgreSQL. */
  private async compter(resultat: Promise<unknown>): Promise<{ lignes: number }> {
    const r = (await resultat) as [unknown, number];
    return { lignes: Number(r?.[1] ?? 0) };
  }

  /**
   * Supprime d'abord le fichier stocké, puis la ligne : une pièce dont le fichier n'a pas pu être supprimé garde sa
   * ligne, pour être retentée le lendemain (sans elle, le fichier resterait stocké sans que rien ne le désigne).
   */
  private async purgerPieces(limite: Date): Promise<{ lignes: number; details?: string }> {
    let supprimees = 0;
    let echecs = 0;
    for (;;) {
      // Tri par identifiant : les pièces en échec restent en tête des suivantes, d'où le décalage `echecs`.
      const lot = (await this.dataSource.query(
        `SELECT p."id", p."chemin" FROM "pieces_justificatif" p JOIN "presences" pr ON pr."id" = p."presenceId"
         WHERE pr."heureValidation" < $1 ORDER BY p."id" LIMIT $2 OFFSET $3`,
        [limite, LOT_PIECES, echecs],
      )) as { id: string; chemin: string }[];
      if (lot.length === 0) break;
      const resultats = await Promise.allSettled(lot.map((p) => this.stockage.supprimer(p.chemin)));
      const ids = lot.filter((_, i) => resultats[i].status === "fulfilled").map((p) => p.id);
      echecs += lot.length - ids.length;
      if (ids.length > 0) {
        const [, n] = (await this.dataSource.query(`DELETE FROM "pieces_justificatif" WHERE "id" = ANY($1)`, [ids])) as [unknown, number];
        supprimees += Number(n ?? ids.length);
      }
      if (lot.length < LOT_PIECES) break;
    }
    if (echecs > 0) this.logger.warn(`${echecs} fichier(s) de justificatif non supprimé(s) : nouvel essai au prochain passage.`);
    return {
      lignes: supprimees,
      details: echecs > 0 ? `${supprimees} pièce(s) supprimée(s), ${echecs} fichier(s) non supprimé(s), nouvel essai au prochain passage` : undefined,
    };
  }
}

/** Ne touche que les présences qui ont encore quelque chose à effacer : le nombre tracé est celui des purgées ce jour. */
const SQL_PRESENCES = `UPDATE "presences" SET "latPointage" = NULL, "lngPointage" = NULL, "precisionPointage" = NULL,
  "identifiantAppareilPointage" = NULL, "horodatageScanClient" = NULL, "motifJustificatif" = NULL, "motifRefusJustificatif" = NULL
  WHERE "heureValidation" < $1 AND ("latPointage" IS NOT NULL OR "lngPointage" IS NOT NULL OR "precisionPointage" IS NOT NULL
  OR "identifiantAppareilPointage" IS NOT NULL OR "horodatageScanClient" IS NOT NULL OR "motifJustificatif" IS NOT NULL OR "motifRefusJustificatif" IS NOT NULL)`;
