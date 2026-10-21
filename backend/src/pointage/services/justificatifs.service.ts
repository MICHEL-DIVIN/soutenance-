import { AvisPushService } from "../../push/avis-push.service.js";
import { Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Not, Repository } from "typeorm";
import { PresenceEntity } from "../entities/presence.entity.js";
import { STORAGE_PROVIDER, type StorageProvider } from "../../storage/storage-provider.interface.js";
import { detecterTypeReel, EXTENSIONS_PAR_TYPE, TAILLE_MAX_JUSTIFICATIF } from "../mime.js";
import { InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";

export type FichierEntrant = { buffer: Buffer; mimetype: string; size: number };

@Injectable()
export class JustificatifsService {
  constructor(
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @Inject(STORAGE_PROVIDER) private readonly stockage: StorageProvider,
    private readonly avis: AvisPushService,
  ) {}

  /** CU4 : un étudiant ne peut justifier que SA propre absence, non encore décidée. */
  async justifier(presenceId: string, etudiantId: string, motif: string | undefined, fichier: FichierEntrant): Promise<PresenceEntity> {
    const presence = await this.presences.findOne({ where: { id: presenceId } });
    if (!presence) throw new IntrouvableException("Présence introuvable.");
    if (presence.etudiantId !== etudiantId) throw new InterditException();
    if (presence.statut !== "absent") throw new InvalideException("Seule une absence non justifiée peut faire l'objet d'un justificatif.");
    if (presence.statutValidationJustificatif) throw new InvalideException("Cette absence a déjà un justificatif en cours de traitement.");

    if (fichier.size > TAILLE_MAX_JUSTIFICATIF) throw new InvalideException("Le fichier dépasse la taille maximale autorisée (5 Mo).");
    const typeReel = detecterTypeReel(fichier.buffer);
    if (!typeReel || typeReel !== fichier.mimetype) {
      throw new InvalideException("Type de fichier non autorisé ou contenu incohérent avec l'extension déclarée.");
    }

    const chemin = `justificatifs/${presenceId}-${Date.now()}.${EXTENSIONS_PAR_TYPE[typeReel]}`;
    await this.stockage.enregistrer(chemin, fichier.buffer, typeReel);

    presence.motifJustificatif = motif ?? null;
    presence.fichierJustificatif = chemin;
    presence.statutValidationJustificatif = "en_attente";
    presence.dateValidationJustificatif = null;
    return this.presences.save(presence);
  }

  /** CU4 (retrait avant décision) : symétrique de `justifier` — l'étudiant s'est trompé de fichier/motif et
   * veut le retirer avant que la scolarité ne tranche. Une fois décidé, plus de retour en arrière (même
   * verrou que `decider`) : la pièce jointe est supprimée du stockage, l'absence redevient une absence simple
   * non justifiée (comme si le justificatif n'avait jamais été déposé). */
  async retirer(presenceId: string, etudiantId: string): Promise<void> {
    const presence = await this.presences.findOne({ where: { id: presenceId } });
    if (!presence) throw new IntrouvableException("Présence introuvable.");
    if (presence.etudiantId !== etudiantId) throw new InterditException();
    if (!presence.statutValidationJustificatif) throw new InvalideException("Aucun justificatif à retirer pour cette absence.");
    if (presence.statutValidationJustificatif !== "en_attente") throw new InvalideException("Ce justificatif a déjà été traité, il ne peut plus être retiré.");

    const chemin = presence.fichierJustificatif;
    presence.motifJustificatif = null;
    presence.fichierJustificatif = null;
    presence.statutValidationJustificatif = null;
    presence.dateValidationJustificatif = null;
    await this.presences.save(presence);
    if (chemin) await this.stockage.supprimer(chemin);
  }

  /** CU14, lecture — par défaut les justificatifs encore en attente ; scolarité uniquement (voir le guard). */
  async lister(statut: "en_attente" | "valide" | "refuse" | "tous" = "en_attente") {
    const presences = await this.presences.find({
      where: { statutValidationJustificatif: statut === "tous" ? Not(IsNull()) : statut, fichierJustificatif: Not(IsNull()) },
      relations: { etudiant: true, seance: { emploiDuTemps: { ue: true, classe: true } } },
    });
    return presences
      .map((p) => ({
        presenceId: p.id,
        etudiant: { id: p.etudiant.id, nom: p.etudiant.nom, prenom: p.etudiant.prenom, matricule: p.etudiant.matricule },
        classe: p.seance.emploiDuTemps.classe.nom,
        seance: { id: p.seance.id, date: p.seance.date, heureDebut: p.seance.heureDebut, heureFin: p.seance.heureFin, ue: `${p.seance.emploiDuTemps.ue.code} ${p.seance.emploiDuTemps.ue.nom}`.trim() },
        motif: p.motifJustificatif ?? "",
        fichier: p.fichierJustificatif ? `fichiers/justificatifs/${p.id}` : null,
        statut: p.statutValidationJustificatif as NonNullable<typeof p.statutValidationJustificatif>,
        dateValidation: p.dateValidationJustificatif ? p.dateValidationJustificatif.toISOString() : null,
      }))
      .sort((a, b) => (a.statut === "en_attente" ? -1 : 0) - (b.statut === "en_attente" ? -1 : 0) || b.seance.date.localeCompare(a.seance.date));
  }

  /** CU14 : verrouillé une fois décidé — voir la note de sécurité du plan (jamais de re-décision silencieuse).
   * Une validation/refus se répercute uniquement via la notification in-app de l'étudiant (dérivée de
   * `statutValidationJustificatif`/`dateValidationJustificatif`, voir `NotificationsService`) — pas de SMS :
   * les parents ont déjà été alertés au moment de l'absence elle-même. */
  async decider(presenceId: string, decision: "valide" | "refuse"): Promise<{ ok: true }> {
    const presence = await this.presences.findOne({ where: { id: presenceId } });
    if (!presence) throw new IntrouvableException("Présence introuvable.");
    if (presence.statutValidationJustificatif !== "en_attente") throw new InvalideException("Ce justificatif a déjà été traité.");

    presence.statutValidationJustificatif = decision;
    presence.dateValidationJustificatif = new Date();
    if (decision === "valide") presence.statut = "absent_justifie";

    await this.presences.save(presence);
    void this.avis.justificatifDecide(presenceId);
    return { ok: true };
  }

  /** Contrôle d'accès : la scolarité, ou l'étudiant propriétaire de sa propre pièce — jamais un tiers. */
  async lireFichier(presenceId: string, demandeur: { id: string; estScolarite: boolean }) {
    const presence = await this.presences.findOne({ where: { id: presenceId } });
    if (!presence?.fichierJustificatif) throw new IntrouvableException("Justificatif introuvable.");
    if (!demandeur.estScolarite && presence.etudiantId !== demandeur.id) throw new InterditException();

    const fichier = await this.stockage.lire(presence.fichierJustificatif);
    if (!fichier) throw new IntrouvableException("Justificatif introuvable.");
    return fichier;
  }
}
