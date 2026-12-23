import { AvisPushService } from "../../push/avis-push.service.js";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { PresenceEntity } from "../entities/presence.entity.js";
import { PieceJustificatifEntity } from "../entities/piece-justificatif.entity.js";
import { STORAGE_PROVIDER, type StorageProvider } from "../../storage/storage-provider.interface.js";
import { detecterTypeReel, EXTENSIONS_PAR_TYPE, NB_MAX_PIECES, TAILLE_MAX_JUSTIFICATIF } from "../mime.js";
import { vuePieces } from "../pieces-vue.js";
import { limiteJustificatif, NB_MAX_DEPOTS_JUSTIFICATIF } from "../regles.js";
import { genererId } from "../../common/util/id-generator.js";
import { InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";

export type FichierEntrant = { buffer: Buffer; mimetype: string; size: number };

@Injectable()
export class JustificatifsService {
  private readonly logger = new Logger(JustificatifsService.name);

  constructor(
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(PieceJustificatifEntity) private readonly pieces: Repository<PieceJustificatifEntity>,
    @Inject(STORAGE_PROVIDER) private readonly stockage: StorageProvider,
    private readonly dataSource: DataSource,
    private readonly avis: AvisPushService,
  ) {}

  /**
   * CU17 : un étudiant ne peut justifier que SA propre absence, non encore décidée - ou refusée : il peut alors
   * déposer un nouveau justificatif, qui remplace l'ancien (le site l'annonce déjà). Un justificatif compte
   * de 1 à `NB_MAX_PIECES` pièces (photos ou PDF), toutes contrôlées avant le moindre envoi.
   */
  async justifier(presenceId: string, etudiantId: string, motif: string | undefined, fichiers: FichierEntrant[]) {
    const presence = await this.presences.findOne({ where: { id: presenceId }, relations: { pieces: true } });
    if (!presence) throw new IntrouvableException("Présence introuvable.");
    if (presence.etudiantId !== etudiantId) throw new InterditException();
    if (presence.statut !== "absent") throw new InvalideException("Seule une absence non justifiée peut faire l'objet d'un justificatif.");
    if (presence.statutValidationJustificatif && presence.statutValidationJustificatif !== "refuse") {
      throw new InvalideException("Cette absence a déjà un justificatif en cours de traitement.");
    }
    if (presence.nbDepotsJustificatif >= NB_MAX_DEPOTS_JUSTIFICATIF) {
      throw new InvalideException(`Vous avez déjà déposé ${NB_MAX_DEPOTS_JUSTIFICATIF} justificatifs pour cette absence : la limite est atteinte.`);
    }
    if (Date.now() > limiteJustificatif(presence).getTime()) {
      throw new InvalideException("Le délai de 7 jours pour justifier cette absence est dépassé.");
    }

    if (fichiers.length === 0) throw new InvalideException("Fichier justificatif manquant.");
    if (fichiers.length > NB_MAX_PIECES) throw new InvalideException(`Un justificatif accepte au plus ${NB_MAX_PIECES} pièces.`);
    const types = fichiers.map((fichier) => {
      if (fichier.size > TAILLE_MAX_JUSTIFICATIF) throw new InvalideException("Un fichier dépasse la taille maximale autorisée (5 Mo).");
      const typeReel = detecterTypeReel(fichier.buffer);
      // Un type annoncé générique (fichier joint sans type par le téléphone) n'est pas une incohérence : seul le
      // contenu réel décide alors. Un type précis qui contredit le contenu reste refusé.
      const typeGenerique = !fichier.mimetype || fichier.mimetype === "application/octet-stream";
      if (!typeReel || (!typeGenerique && typeReel !== fichier.mimetype)) {
        throw new InvalideException("Type de fichier non autorisé ou contenu incohérent avec l'extension déclarée.");
      }
      return typeReel;
    });

    // 1) tout est envoyé d'abord ; au moindre échec, ce qui est déjà parti est retiré - pas de pièce orpheline.
    const horodatage = Date.now();
    const chemins = fichiers.map((_, i) => `justificatifs/${presenceId}-${horodatage}-${i}.${EXTENSIONS_PAR_TYPE[types[i]]}`);
    const envois = await Promise.allSettled(fichiers.map((fichier, i) => this.stockage.enregistrer(chemins[i], fichier.buffer, types[i])));
    const echec = envois.find((e): e is PromiseRejectedResult => e.status === "rejected");
    if (echec) {
      await this.supprimerChemins(chemins);
      throw echec.reason;
    }

    // 2) puis la base, en une seule transaction ; en cas d'échec, les nouveaux fichiers sont retirés.
    const anciens = presence.pieces.map((p) => p.chemin);
    try {
      await this.dataSource.transaction(async (gestionnaire) => {
        await gestionnaire.delete(PieceJustificatifEntity, { presenceId });
        await gestionnaire.insert(
          PieceJustificatifEntity,
          chemins.map((chemin, ordre) => ({ id: genererId("pie"), presenceId, chemin, ordre })),
        );
        await gestionnaire.update(PresenceEntity, { id: presenceId }, {
          motifJustificatif: motif ?? null,
          statutValidationJustificatif: "en_attente",
          dateValidationJustificatif: null,
          nbDepotsJustificatif: presence.nbDepotsJustificatif + 1,
          motifRefusJustificatif: null, // nouveau dépôt après un refus : l'ancien motif de refus n'a plus d'objet
        });
      });
    } catch (erreur) {
      await this.supprimerChemins(chemins);
      throw erreur;
    }
    await this.supprimerChemins(anciens); // justificatif refusé remplacé : ses anciennes pièces n'ont plus d'objet

    const relue = await this.presences.findOneOrFail({ where: { id: presenceId }, relations: { pieces: true } });
    return Object.assign(relue, vuePieces(presenceId, relue.pieces));
  }

  /** CU17 (retrait avant décision) : symétrique de `justifier` - l'étudiant s'est trompé de fichier/motif et
   * veut le retirer avant que la scolarité ne tranche. Une fois décidé, plus de retour en arrière (même
   * verrou que `decider`) : toutes les pièces sont supprimées du stockage, l'absence redevient une absence
   * simple non justifiée (comme si le justificatif n'avait jamais été déposé). */
  async retirer(presenceId: string, etudiantId: string): Promise<void> {
    const presence = await this.presences.findOne({ where: { id: presenceId }, relations: { pieces: true } });
    if (!presence) throw new IntrouvableException("Présence introuvable.");
    if (presence.etudiantId !== etudiantId) throw new InterditException();
    if (!presence.statutValidationJustificatif) throw new InvalideException("Aucun justificatif à retirer pour cette absence.");
    if (presence.statutValidationJustificatif !== "en_attente") throw new InvalideException("Ce justificatif a déjà été traité, il ne peut plus être retiré.");

    const chemins = presence.pieces.map((p) => p.chemin);
    await this.dataSource.transaction(async (gestionnaire) => {
      await gestionnaire.delete(PieceJustificatifEntity, { presenceId });
      await gestionnaire.update(PresenceEntity, { id: presenceId }, {
        motifJustificatif: null,
        statutValidationJustificatif: null,
        dateValidationJustificatif: null,
      });
    });
    await this.supprimerChemins(chemins);
  }

  /** Suppression au mieux : un fichier qui résiste ne doit ni faire échouer la requête ni masquer la vraie erreur. */
  private async supprimerChemins(chemins: string[]): Promise<void> {
    const resultats = await Promise.allSettled(chemins.map((chemin) => this.stockage.supprimer(chemin)));
    resultats.forEach((r, i) => r.status === "rejected" && this.logger.warn(`Suppression impossible de ${chemins[i]} : ${String(r.reason)}`));
  }

  /** CU18, lecture - par défaut les justificatifs encore en attente ; scolarité uniquement (voir le guard). */
  async lister(statut: "en_attente" | "valide" | "refuse" | "tous" = "en_attente") {
    const presences = await this.presences.find({
      where: statut === "tous" ? undefined : { statutValidationJustificatif: statut },
      relations: { etudiant: true, pieces: true, seance: { emploiDuTemps: { ue: true, classeAnnee: true } } },
    });
    return presences
      .filter((p) => p.statutValidationJustificatif !== null && p.pieces.length > 0)
      .map((p) => ({
        presenceId: p.id,
        etudiant: { id: p.etudiant.id, nom: p.etudiant.nom, prenom: p.etudiant.prenom, matricule: p.etudiant.matricule },
        classe: p.seance.emploiDuTemps.classeAnnee.libelle,
        seance: { id: p.seance.id, date: p.seance.date, heureDebut: p.seance.heureDebut, heureFin: p.seance.heureFin, ue: `${p.seance.emploiDuTemps.ue.code} ${p.seance.emploiDuTemps.ue.nom}`.trim() },
        motif: p.motifJustificatif ?? "",
        motifRefus: p.motifRefusJustificatif,
        fichier: vuePieces(p.id, p.pieces).fichierJustificatif,
        fichiers: vuePieces(p.id, p.pieces).fichiers,
        statut: p.statutValidationJustificatif as NonNullable<typeof p.statutValidationJustificatif>,
        dateValidation: p.dateValidationJustificatif ? p.dateValidationJustificatif.toISOString() : null,
      }))
      .sort((a, b) => (a.statut === "en_attente" ? -1 : 0) - (b.statut === "en_attente" ? -1 : 0) || b.seance.date.localeCompare(a.seance.date));
  }

  /** CU18 : verrouillé une fois décidé - voir la note de sécurité du plan (jamais de re-décision silencieuse).
   * Une validation/refus se répercute uniquement via la notification in-app de l'étudiant (dérivée de
   * `statutValidationJustificatif`/`dateValidationJustificatif`, voir `NotificationsService`) - pas de SMS :
   * les parents ont déjà été alertés au moment de l'absence elle-même. */
  async decider(presenceId: string, decision: "valide" | "refuse", motif?: string): Promise<{ ok: true }> {
    const presence = await this.presences.findOne({ where: { id: presenceId } });
    if (!presence) throw new IntrouvableException("Présence introuvable.");
    if (presence.statutValidationJustificatif !== "en_attente") throw new InvalideException("Ce justificatif a déjà été traité.");
    // Un refus s'explique : l'étudiant doit savoir quoi corriger avant de déposer un nouveau justificatif.
    if (decision === "refuse" && !motif) throw new InvalideException("Indiquez le motif du refus : l'étudiant le verra.");

    presence.statutValidationJustificatif = decision;
    presence.dateValidationJustificatif = new Date();
    presence.motifRefusJustificatif = decision === "refuse" ? (motif ?? null) : null;
    if (decision === "valide") presence.statut = "absent_justifie";

    await this.presences.save(presence);
    void this.avis.justificatifDecide(presenceId);
    return { ok: true };
  }

  /** Contrôle d'accès : la scolarité, ou l'étudiant propriétaire de sa propre pièce - jamais un tiers.
   * Sans `pieceId`, la pièce principale (celle de l'ancienne route à pièce unique). */
  async lireFichier(presenceId: string, demandeur: { id: string; estScolarite: boolean }, pieceId?: string) {
    const presence = await this.presences.findOne({ where: { id: presenceId }, relations: { pieces: true } });
    const triees = [...(presence?.pieces ?? [])].sort((a, b) => a.ordre - b.ordre);
    const piece = pieceId ? triees.find((p) => p.id === pieceId) : triees[0];
    if (!presence || !piece) throw new IntrouvableException("Justificatif introuvable.");
    if (!demandeur.estScolarite && presence.etudiantId !== demandeur.id) throw new InterditException();

    const fichier = await this.stockage.lire(piece.chemin);
    if (!fichier) throw new IntrouvableException("Justificatif introuvable.");
    return fichier;
  }
}
