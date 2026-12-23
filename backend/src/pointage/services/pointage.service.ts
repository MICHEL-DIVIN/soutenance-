import { AvisPushService } from "../../push/avis-push.service.js";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { ConfigService } from "@nestjs/config";
import type { EnvVariables } from "../../config/env.validation.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { vuePieces } from "../pieces-vue.js";
import { PresenceEntity } from "../entities/presence.entity.js";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { InscriptionsService } from "../../dossier/services/inscriptions.service.js";
import { SmsGatewayService } from "../../auth/services/sms/sms-gateway.service.js";
import { SessionService } from "../../auth/services/session.service.js";
import type { ClientSession } from "../../auth/entities/enums.js";
import { genererId } from "../../common/util/id-generator.js";
import { ajouterJours, aujourdhui, heureHM } from "../../common/util/dates.js";
import { DomainException, InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import {
  AppareilDejaUtiliseException,
  AppareilNonReconnuException,
  EtudiantNonInscritException,
  HorsPerimetreException,
  PositionRequiseException,
  QrExpireException,
  QrInvalideException,
  SeanceNonEnCoursException,
} from "../exceptions.js";
import {
  analyserQRSigne,
  anneeDeLaSeance,
  combinerDateHeure,
  construireQRSigne,
  DUREE_VALIDITE_QR_MS,
  dansFenetreDemarrage,
  dansFenetreSaisieManuelle,
  decisionGeofence,
  instantDeTranche,
  qrRecentA,
  qrSigneDansLaFenetre,
  trancheTemporelle,
  etatJustificatif,
  seanceEncoreAVenir,
} from "../regles.js";
import { calculerHmacQR, genererSecretSeance, hmacValide } from "../qr-code.js";
import { ParametresService } from "../../systeme/parametres.service.js";
import type { PresenceManuelleDto } from "../dto/presences-manuelles.dto.js";
import type { ScanDiffereItemDto } from "../dto/scanner-differe.dto.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "../../planification/services/seance-vue.service.js";

@Injectable()
export class PointageService {
  constructor(
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    private readonly inscriptions: InscriptionsService,
    private readonly sms: SmsGatewayService,
    private readonly config: ConfigService<EnvVariables, true>,
    private readonly seanceVues: SeanceVueService,
    private readonly avis: AvisPushService,
    private readonly sessionsAuth: SessionService,
    private readonly parametres: ParametresService,
  ) {}

  /** Marge conservée après la fin d'un cours avant que la session web de la tablette de salle ne tombe. */
  private static readonly MARGE_FIN_COURS_MS = 15 * 60 * 1000;

  /**
   * Cale l'expiration de la session WEB courante sur la fin du cours + 15 min. La tablette de salle enchaîne les
   * enseignants : une fois le cours terminé, la session s'éteint seule et le prof suivant retrouve l'écran de
   * connexion. Sans effet pour le mobile (téléphone personnel, session longue) ou hors session identifiée.
   */
  private async calerSessionSurCours(session: { id?: string; client?: ClientSession } | undefined, finCours: Date): Promise<void> {
    if (session?.client !== "web" || !session.id) return;
    await this.sessionsAuth.ajusterExpiration(session.id, new Date(finCours.getTime() + PointageService.MARGE_FIN_COURS_MS));
  }

  private async chargerSeance(id: string): Promise<SeanceEntity> {
    const seance = await this.seances.findOne({ where: { id }, relations: { emploiDuTemps: { ue: { unite: true } } } });
    if (!seance) throw new IntrouvableException("Séance introuvable.");
    return seance;
  }

  private verifierResponsable(seance: SeanceEntity, utilisateurId: string): void {
    if (seance.emploiDuTemps.enseignantId !== utilisateurId && seance.remplacantId !== utilisateurId) throw new InterditException();
  }

  // --- CU8 : démarrage ---
  async demarrer(seanceId: string, utilisateurId: string, session?: { id?: string; client?: ClientSession }) {
    const seance = await this.chargerSeance(seanceId);
    this.verifierResponsable(seance, utilisateurId);
    if (seance.statut !== "prevue") throw new InvalideException("Cette séance ne peut pas être démarrée.");
    if (!dansFenetreDemarrage(seance, new Date())) throw new InvalideException("Trop tôt pour démarrer cette séance.");

    seance.statut = "en_cours";
    seance.horodatageDemarrage = new Date();
    seance.secretSeance = genererSecretSeance();
    await this.seances.save(seance);
    await this.calerSessionSurCours(session, combinerDateHeure(seance.date, seance.heureFin));
    return this.construireReponseQR(seance);
  }

  // --- CU9 : QR courant, calculé (jamais réécrit en base - voir `regles.ts`) ---
  async qrCourant(seanceId: string, utilisateurId: string) {
    const seance = await this.chargerSeance(seanceId);
    this.verifierResponsable(seance, utilisateurId);
    if (seance.statut !== "en_cours") throw new InvalideException("Cette séance n'est pas en cours.");
    return this.construireReponseQR(seance);
  }

  /** Construit la réponse QR (démarrage et lecture courante partagent exactement le même contrat, y compris
   * le secret de séance - c'est le seul mécanisme de distribution du secret au(x) appareil(s) du prof, pour
   * qu'il puisse continuer à générer le QR localement s'il perd le réseau ensuite). */
  private async construireReponseQR(seance: SeanceEntity) {
    const maintenant = new Date();
    const tranche = trancheTemporelle(maintenant);
    const hmac = calculerHmacQR(seance.secretSeance as string, seance.id, tranche);
    const genereA = instantDeTranche(tranche);

    const [nbPresents, nbInscrits] = await Promise.all([
      this.presences.count({ where: { seanceId: seance.id, statut: "present" } }),
      this.inscriptions.etudiantsInscrits(seance.emploiDuTemps.classeId, anneeDeLaSeance(seance)).then((l) => l.length),
    ]);

    return {
      seanceId: seance.id,
      statut: seance.statut,
      secretSeance: seance.secretSeance,
      horodatageDemarrage: seance.horodatageDemarrage,
      contenu: construireQRSigne(seance.id, tranche, hmac),
      genereA,
      expireA: new Date(genereA.getTime() + DUREE_VALIDITE_QR_MS),
      heureFin: seance.heureFin,
      nbPresents,
      nbInscrits,
    };
  }

  // --- CU10 : scan étudiant (en ligne) ---
  async scanner(etudiant: EtudiantEntity, contenu: string, position: { lat?: number; lng?: number; precision?: number }, identifiantAppareil: string) {
    const analyse = analyserQRSigne(contenu);
    if (!analyse) throw new QrInvalideException();

    const seance = await this.seances.findOne({ where: { id: analyse.seanceId }, relations: RELATIONS_SEANCE_VUE });
    if (!seance || seance.statut !== "en_cours") throw new SeanceNonEnCoursException();

    const inscrit = await this.inscriptions.estInscrit(etudiant.id, seance.emploiDuTemps.classeId, anneeDeLaSeance(seance));
    if (!inscrit) throw new EtudiantNonInscritException();

    this.verifierQrSigne(seance, analyse);
    // En ligne, le serveur connaît l'heure : seul le QR affiché en ce moment est accepté (une photo expire).
    if (!qrRecentA(analyse.tranche, new Date())) throw new QrExpireException();

    if (position.lat === undefined || position.lng === undefined) throw new PositionRequiseException();
    const campus = await this.parametres.campus();
    const geo = decisionGeofence({ lat: position.lat, lng: position.lng, precision: position.precision }, campus);
    if (!geo.ok) throw new HorsPerimetreException();

    await this.pinAppareilOuVerifier(etudiant, identifiantAppareil);

    const resultat = await this.enregistrerPresenceScan(seance, etudiant, {
      lat: position.lat,
      lng: position.lng,
      precision: position.precision,
      identifiantAppareil,
      horodatageScanClient: new Date(),
      modeValidation: "automatique",
    });
    return { deja: resultat.deja, seance: await this.seanceVues.une(seance), heureValidation: heureHM(resultat.heureValidation) };
  }

  // --- CU9, CU10 hors ligne : lot de scans mis en file par le mobile pendant une coupure réseau ---
  async scannerDiffere(etudiant: EtudiantEntity, scans: ScanDiffereItemDto[]): Promise<{ idLocal: string; ok: boolean; code?: string; deja?: boolean }[]> {
    // Trié par horodatage réel du scan (pas de réception) : c'est ce qui permet de rejouer les événements
    // dans leur ordre chronologique véritable, notamment pour que le pin d'appareil (premier arrivé, premier
    // servi) se comporte exactement comme s'il avait eu lieu en ligne.
    const tries = [...scans].sort((a, b) => new Date(a.horodatageScan).getTime() - new Date(b.horodatageScan).getTime());

    const resultats: { idLocal: string; ok: boolean; code?: string; deja?: boolean }[] = [];
    for (const item of tries) {
      try {
        const { deja } = await this.scannerUnItemDiffere(etudiant, item);
        resultats.push({ idLocal: item.idLocal, ok: true, deja });
      } catch (erreur) {
        if (!(erreur instanceof DomainException)) throw erreur;
        resultats.push({ idLocal: item.idLocal, ok: false, code: erreur.code });
      }
    }
    return resultats;
  }

  private async scannerUnItemDiffere(etudiant: EtudiantEntity, item: ScanDiffereItemDto): Promise<{ deja: boolean }> {
    const analyse = analyserQRSigne(item.contenu);
    if (!analyse) throw new QrInvalideException();

    const seance = await this.seances.findOne({ where: { id: analyse.seanceId }, relations: RELATIONS_SEANCE_VUE });
    // Contrairement au scan en ligne, la séance a très bien pu être clôturée (par le job planifié) pendant que
    // tout le monde était hors ligne - on l'accepte tant qu'elle a bien été démarrée un jour.
    if (!seance || !seance.horodatageDemarrage || (seance.statut !== "en_cours" && seance.statut !== "effectuee")) {
      throw new SeanceNonEnCoursException();
    }

    const inscrit = await this.inscriptions.estInscrit(etudiant.id, seance.emploiDuTemps.classeId, anneeDeLaSeance(seance));
    if (!inscrit) throw new EtudiantNonInscritException();

    this.verifierQrSigne(seance, analyse);
    // Hors ligne, seule l'heure relevée par le téléphone au moment du scan est disponible : le QR doit être celui
    // affiché à cette heure-là, et cette heure ne peut pas être dans le futur (au-delà d'une tranche de dérive).
    const instantScan = new Date(item.horodatageScan);
    if (instantScan.getTime() > Date.now() + DUREE_VALIDITE_QR_MS || !qrRecentA(analyse.tranche, instantScan)) {
      throw new QrExpireException();
    }

    if (item.lat === undefined || item.lng === undefined) throw new PositionRequiseException();
    const campus = await this.parametres.campus();
    const geo = decisionGeofence({ lat: item.lat, lng: item.lng, precision: item.precision }, campus);
    if (!geo.ok) throw new HorsPerimetreException();

    await this.pinAppareilOuVerifier(etudiant, item.identifiantAppareil);

    const resultat = await this.enregistrerPresenceScan(seance, etudiant, {
      lat: item.lat,
      lng: item.lng,
      precision: item.precision,
      identifiantAppareil: item.identifiantAppareil,
      horodatageScanClient: new Date(item.horodatageScan),
      modeValidation: "automatique_differe",
    });
    return { deja: resultat.deja };
  }

  /** Vérifie la signature HMAC du QR et qu'il tombe dans la fenêtre officielle de la séance - commun aux scans
   * en ligne et différés. L'expiration (QR affiché à l'instant du scan) est contrôlée ensuite par chacun, avec
   * l'heure dont il dispose. */
  private verifierQrSigne(seance: SeanceEntity, analyse: { tranche: number; hmac: string }): void {
    const hmacAttendu = calculerHmacQR(seance.secretSeance as string, seance.id, analyse.tranche);
    const heureFinPrevue = combinerDateHeure(seance.date, seance.heureFin);
    if (!hmacValide(hmacAttendu, analyse.hmac) || !qrSigneDansLaFenetre(analyse.tranche, seance.horodatageDemarrage as Date, heureFinPrevue)) {
      throw new QrExpireException();
    }
  }

  /** Pin l'appareil au premier scan (ou vérifie qu'il correspond déjà), avec une contrainte d'unicité en base
   * (index partiel sur les étudiants uniquement, voir la migration) pour empêcher qu'un même appareil ne
   * finisse par être pinné à deux comptes étudiants différents - y compris quand deux scans jamais vus en
   * ligne (donc jamais confrontés l'un à l'autre avant ce point) sont rejoués en lot au retour du réseau. */
  private async pinAppareilOuVerifier(etudiant: EtudiantEntity, identifiantAppareil: string): Promise<void> {
    // Relu en base : `etudiant` vient de la session, mise en cache quelques secondes ; juste après un premier scan
    // elle ignore encore l'appareil lié, et un second téléphone serait accepté.
    const { identifiantAppareil: lie } = await this.etudiants.findOneOrFail({ where: { id: etudiant.id }, select: { id: true, identifiantAppareil: true } });
    if (lie) {
      if (lie !== identifiantAppareil) throw new AppareilNonReconnuException();
      return;
    }
    try {
      await this.etudiants.update({ id: etudiant.id }, { identifiantAppareil });
      etudiant.identifiantAppareil = identifiantAppareil;
    } catch (erreur) {
      if (estViolationUniciteAppareil(erreur)) throw new AppareilDejaUtiliseException();
      throw erreur;
    }
  }

  /** Crée ou met à jour la ligne de présence d'un scan (en ligne ou différé), avec sa traçabilité. Idempotent :
   * un second scan sur une présence déjà validée ne réécrit rien. */
  private async enregistrerPresenceScan(
    seance: SeanceEntity,
    etudiant: EtudiantEntity,
    donnees: {
      lat: number;
      lng: number;
      precision?: number;
      identifiantAppareil: string;
      horodatageScanClient: Date;
      modeValidation: "automatique" | "automatique_differe";
    },
  ): Promise<{ deja: boolean; heureValidation: Date }> {
    const existante = await this.presences.findOne({ where: { seanceId: seance.id, etudiantId: etudiant.id } });
    if (existante?.statut === "present") return { deja: true, heureValidation: existante.heureValidation };

    const maintenant = new Date();
    const tracabilite = {
      identifiantAppareilPointage: donnees.identifiantAppareil,
      latPointage: donnees.lat,
      lngPointage: donnees.lng,
      precisionPointage: donnees.precision ?? null,
      horodatageScanClient: donnees.horodatageScanClient,
    };

    if (existante) {
      Object.assign(existante, tracabilite, { statut: "present" as const, heureValidation: maintenant, modeValidation: donnees.modeValidation });
      await this.presences.save(existante);
    } else {
      await this.presences.save(
        this.presences.create({
          id: genererId("pre"),
          seanceId: seance.id,
          etudiantId: etudiant.id,
          statut: "present",
          heureValidation: maintenant,
          modeValidation: donnees.modeValidation,
          sansTelephone: false,
          ...tracabilite,
        }),
      );
    }
    return { deja: false, heureValidation: maintenant };
  }

  // --- CU4 : feuille d'appel ---
  async appel(seanceId: string, utilisateurId: string) {
    const seance = await this.chargerSeance(seanceId);
    this.verifierResponsable(seance, utilisateurId);

    const [inscritsIds, lignesPresence, seanceAvecRelations] = await Promise.all([
      this.inscriptions.etudiantsInscrits(seance.emploiDuTemps.classeId, anneeDeLaSeance(seance)),
      this.presences.find({ where: { seanceId } }),
      this.seances.findOneOrFail({ where: { id: seanceId }, relations: RELATIONS_SEANCE_VUE }),
    ]);
    const seanceVue = await this.seanceVues.une(seanceAvecRelations);
    if (inscritsIds.length === 0) return { seance: seanceVue, lignes: [] };

    const etudiants = await this.etudiants.find({ where: inscritsIds.map((id) => ({ id })) });
    const parEtudiant = new Map(lignesPresence.map((p) => [p.etudiantId, p]));

    const lignes = etudiants
      .map((e) => {
        const p = parEtudiant.get(e.id);
        return {
          etudiantId: e.id,
          nom: e.nom,
          prenom: e.prenom,
          matricule: e.matricule,
          presence: p
            ? { statut: p.statut, modeValidation: p.modeValidation, sansTelephone: p.sansTelephone, heureValidation: p.heureValidation.toISOString(), justificatif: p.statutValidationJustificatif }
            : null,
        };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom));

    return { seance: seanceVue, lignes };
  }

  // --- CU11 : saisie manuelle de secours ---
  async presenceManuelle(seanceId: string, utilisateurId: string, ligne: PresenceManuelleDto): Promise<{ ok: true; parentsNotifies: number }> {
    const seance = await this.chargerSeance(seanceId);
    this.verifierResponsable(seance, utilisateurId);
    if (!dansFenetreSaisieManuelle(seance.statut, seance.horodatageCloture, new Date())) {
      throw new InvalideException("La saisie de secours n'est possible que pendant la séance ou dans les 24 heures qui suivent sa clôture.");
    }
    if (ligne.sansTelephone && ligne.statut !== "present") {
      throw new InvalideException("« Sans téléphone » ne s'applique qu'à un étudiant présent.");
    }

    const inscrit = await this.inscriptions.estInscrit(ligne.etudiantId, seance.emploiDuTemps.classeId, anneeDeLaSeance(seance));
    if (!inscrit) throw new InvalideException("Cet étudiant n'est pas inscrit dans la classe de la séance.");

    const existante = await this.presences.findOne({ where: { seanceId, etudiantId: ligne.etudiantId } });
    if (existante?.statut === "absent_justifie") {
      throw new InvalideException("Cette absence a été régularisée par la Scolarité : elle ne peut plus être modifiée.");
    }

    const etaitAbsent = existante?.statut === "absent";
    const sansTelephone = ligne.statut === "present" ? (ligne.sansTelephone ?? false) : false; // effacé si requalifié en absent
    let presenceActuelle: PresenceEntity;
    if (existante) {
      existante.statut = ligne.statut;
      existante.modeValidation = "manuel";
      existante.sansTelephone = sansTelephone;
      existante.heureValidation = new Date();
      // Remis à zéro à chaque (re)passage à `absent` : une correction tardive (ex. présent → absent après une
      // première erreur de saisie) ne doit jamais hériter d'un ancien indicateur, sous peine de rester "vue
      // comme déjà notifiée" sans qu'aucun SMS n'ait couvert CETTE absence-ci.
      if (ligne.statut === "absent") existante.parentNotifie = false;
      presenceActuelle = await this.presences.save(existante);
    } else {
      presenceActuelle = await this.presences.save(
        this.presences.create({
          id: genererId("pre"),
          seanceId,
          etudiantId: ligne.etudiantId,
          statut: ligne.statut,
          modeValidation: "manuel",
          sansTelephone,
          heureValidation: new Date(),
          parentNotifie: false,
        }),
      );
    }

    let parentsNotifies = 0;
    if (ligne.statut === "absent" && !etaitAbsent) {
      const etudiant = await this.etudiants.findOne({ where: { id: ligne.etudiantId }, relations: { parents: true } });
      if (etudiant) parentsNotifies = await this.notifierAbsenceParent(presenceActuelle, etudiant, seance);
      void this.avis.absenceEnregistree(presenceActuelle.id);
    }
    return { ok: true, parentsNotifies };
  }

  // --- CU12, CU13 : clôture (manuelle ou automatique) ---
  /** Renvoie le nombre d'absences créées : le web et le mobile l'affichent (« Séance clôturée : 3 absences »). */
  async cloturer(seanceId: string, utilisateurId: string | null, session?: { id?: string; client?: ClientSession }): Promise<{ id: string; statut: SeanceEntity["statut"]; horodatageCloture: Date | null; absencesCreees: number }> {
    const seance = await this.chargerSeance(seanceId);
    if (utilisateurId) this.verifierResponsable(seance, utilisateurId);
    if (seance.statut !== "en_cours") throw new InvalideException("Cette séance n'est pas en cours.");

    const absencesCreees = await this.materialiserAbsences(seance);

    seance.statut = "effectuee";
    seance.horodatageCloture = new Date();
    const cloturee = await this.seances.save(seance);
    // Dernière séance du jour : les récapitulatifs restés en attente partent maintenant, y compris pour les
    // étudiants PRÉSENTS à cette séance-ci (aucune nouvelle absence ne les aurait déclenchés).
    await this.envoyerRecapitulatifsEnAttente(seance.emploiDuTemps.classeId, seance.date).catch(() => 0);
    if (!utilisateurId) void this.avis.clotureAutomatique(seance.id);
    // Cours terminé : la session web de la tablette s'éteint 15 min plus tard, libérant la place au prof suivant.
    await this.calerSessionSurCours(session, new Date());
    return { id: cloturee.id, statut: cloturee.statut, horodatageCloture: cloturee.horodatageCloture, absencesCreees };
  }

  /** CU13, CU19 : matérialise un `absent` pour chaque inscrit non encore pointé, puis notifie ses parents. */
  private async materialiserAbsences(seance: SeanceEntity): Promise<number> {
    const [inscritsIds, dejaPointes] = await Promise.all([
      this.inscriptions.etudiantsInscrits(seance.emploiDuTemps.classeId, anneeDeLaSeance(seance)),
      this.presences.find({ where: { seanceId: seance.id }, select: { etudiantId: true } }),
    ]);
    const pointesIds = new Set(dejaPointes.map((p) => p.etudiantId));
    const nonPointesIds = inscritsIds.filter((id) => !pointesIds.has(id));
    if (nonPointesIds.length === 0) return 0;

    const etudiants = await this.etudiants.find({ where: nonPointesIds.map((id) => ({ id })), relations: { parents: true } });

    for (const etudiant of etudiants) {
      const presence = await this.presences.save(
        this.presences.create({
          id: genererId("pre"),
          seanceId: seance.id,
          etudiantId: etudiant.id,
          statut: "absent",
          modeValidation: "automatique",
          sansTelephone: false,
          heureValidation: new Date(),
          parentNotifie: false,
        }),
      );
      await this.notifierAbsenceParent(presence, etudiant, seance);
      void this.avis.absenceEnregistree(presence.id);
    }
    return etudiants.length;
  }

  /**
   * CU13, CU19 - jamais un SMS par séance manquée : la 1ʳᵉ absence de l'étudiant dans la journée prévient tout de
   * suite son/ses parent(s) (signal rapide, cas le plus fréquent) ; les suivantes le même jour sont mises en
   * attente (`parentNotifie=false`) et regroupées en un seul récapitulatif, envoyé dès qu'il ne reste plus de
   * séance à venir aujourd'hui pour la classe - que ce soit à la clôture qui déclenche cette absence-ci, pour une
   * saisie manuelle tardive (jusqu'à 24h après coup) à l'appel qui la constate, ou sinon à la clôture de la
   * dernière séance du jour et, en dernier recours, par l'ordonnanceur (voir `envoyerRecapitulatifsEnAttente`).
   * Retourne le nombre de SMS réellement envoyés à l'instant (0 si l'absence vient d'être mise en attente).
   */
  private async notifierAbsenceParent(presence: PresenceEntity, etudiant: EtudiantEntity, seance: SeanceEntity): Promise<number> {
    const autresAbsencesDuJour = await this.presences
      .createQueryBuilder("p")
      .innerJoin("p.seance", "s")
      .where("p.etudiantId = :etudiantId", { etudiantId: etudiant.id })
      .andWhere("s.date = :date", { date: seance.date })
      .andWhere("p.statut = 'absent'")
      .andWhere("p.id != :id", { id: presence.id })
      .getCount();

    if (autresAbsencesDuJour === 0) {
      const n = await this.envoyerAuxParents(
        etudiant,
        `Eduka : ${etudiant.prenom} ${etudiant.nom} a été marqué(e) absent(e) au cours du ${seance.date} de ${seance.heureDebut} à ${seance.heureFin}.`,
      );
      presence.parentNotifie = true;
      await this.presences.save(presence);
      return n;
    }

    // Encore des cours à venir aujourd'hui pour la classe : on attend la fin de journée.
    if (await this.resteDesSeancesAujourdhui(seance.emploiDuTemps.classeId, seance.date, seance.id)) return 0;
    return this.envoyerRecapitulatif(etudiant, seance.date);
  }

  /** Reste-t-il à la classe, ce jour-là, une séance qui peut encore produire une absence (`seanceEncoreAVenir`) ?
   * Une séance prévue mais jamais démarrée et dont l'heure est passée ne compte pas : sinon elle retiendrait le
   * récapitulatif indéfiniment. */
  private async resteDesSeancesAujourdhui(classeId: string, date: string, saufSeanceId?: string): Promise<boolean> {
    const seances = await this.seances
      .createQueryBuilder("s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.classeId = :classeId", { classeId })
      .andWhere("s.date = :date", { date })
      .andWhere("s.statut IN ('prevue', 'en_cours')")
      .getMany();
    const maintenant = new Date();
    return seances.some((s) => s.id !== saufSeanceId && seanceEncoreAVenir(s, maintenant));
  }

  /** Envoie en un seul SMS les absences du jour encore en attente de l'étudiant, puis les marque notifiées. */
  private async envoyerRecapitulatif(etudiant: EtudiantEntity, date: string): Promise<number> {
    const enAttente = (await this.presences.find({ where: { etudiantId: etudiant.id, statut: "absent", parentNotifie: false }, relations: { seance: true } }))
      .filter((p) => p.seance.date === date)
      .sort((a, b) => a.seance.heureDebut.localeCompare(b.seance.heureDebut));
    if (enAttente.length === 0) return 0;

    const qui = `${etudiant.prenom} ${etudiant.nom}`;
    const message =
      enAttente.length === 1
        ? `Eduka : ${qui} a de nouveau été marqué(e) absent(e) le ${date}, au cours de ${enAttente[0].seance.heureDebut} à ${enAttente[0].seance.heureFin}.`
        : `Eduka : ${qui} a été marqué(e) absent(e) à ${enAttente.length} autres séances le ${date} (${enAttente.map((p) => `${p.seance.heureDebut}-${p.seance.heureFin}`).join(", ")}).`;
    const n = await this.envoyerAuxParents(etudiant, message);
    for (const p of enAttente) {
      p.parentNotifie = true;
      await this.presences.save(p);
    }
    return n;
  }

  /**
   * CU19 : envoie les récapitulatifs restés en attente pour une classe et un jour, dès qu'il n'y reste plus de
   * séance à venir. Couvre les cas où aucune nouvelle absence ne vient déclencher l'envoi : l'étudiant est
   * présent à la dernière séance du jour, la dernière séance est annulée, ou elle n'est jamais démarrée.
   * Appelé à chaque clôture et par l'ordonnanceur. Retourne le nombre de SMS envoyés.
   */
  async envoyerRecapitulatifsEnAttente(classeId: string, date: string): Promise<number> {
    const enAttente = await this.presences
      .createQueryBuilder("p")
      .innerJoin("p.seance", "s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("edt.classeId = :classeId", { classeId })
      .andWhere("s.date = :date", { date })
      .andWhere("p.statut = 'absent'")
      .andWhere("p.parentNotifie = false")
      .getMany();
    if (enAttente.length === 0) return 0;
    if (await this.resteDesSeancesAujourdhui(classeId, date)) return 0;

    const ids = [...new Set(enAttente.map((p) => p.etudiantId))];
    const etudiants = await this.etudiants.find({ where: { id: In(ids) }, relations: { parents: true } });
    let envoyes = 0;
    for (const etudiant of etudiants) envoyes += await this.envoyerRecapitulatif(etudiant, date);
    return envoyes;
  }

  /** Ordonnanceur : passe en revue les absences en attente d'hier et d'aujourd'hui, par classe et par jour. Hier
   * compris pour rattraper une soirée où le serveur était arrêté ; jamais plus loin, pour ne pas prévenir les
   * parents d'absences anciennes. */
  async envoyerTousLesRecapitulatifsEnAttente(): Promise<number> {
    const lignes = await this.presences
      .createQueryBuilder("p")
      .innerJoin("p.seance", "s")
      .innerJoin("s.emploiDuTemps", "edt")
      .where("s.date >= :depuis", { depuis: ajouterJours(aujourdhui(), -1) })
      .andWhere("p.statut = 'absent'")
      .andWhere("p.parentNotifie = false")
      .select("edt.classeId", "classeId")
      .addSelect("s.date", "date")
      .distinct(true)
      .getRawMany<{ classeId: string; date: string | Date }>();
    let envoyes = 0;
    for (const { classeId, date } of lignes) {
      const jour = typeof date === "string" ? date.slice(0, 10) : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      envoyes += await this.envoyerRecapitulatifsEnAttente(classeId, jour);
    }
    return envoyes;
  }

  private async envoyerAuxParents(etudiant: EtudiantEntity, message: string): Promise<number> {
    let envoyes = 0;
    for (const parent of etudiant.parents ?? []) {
      try {
        await this.sms.envoyer(parent.contact, message, "absence", etudiant.id);
        envoyes++;
      } catch {
        // Une notification qui échoue ne doit jamais bloquer le pointage - déjà journalisée dans l'outbox
        // par SmsGatewayService, à charge du drainage périodique de la réessayer.
      }
    }
    return envoyes;
  }

  // --- CU14 : mes présences (étudiant) ---
  async mesPresences(etudiantId: string) {
    const presences = await this.presences.find({ where: { etudiantId }, relations: { pieces: true }, order: { heureValidation: "DESC" } });
    if (presences.length === 0) return [];
    const idsSeances = [...new Set(presences.map((p) => p.seanceId))];
    const seances = await this.seances.find({ where: { id: In(idsSeances) }, relations: RELATIONS_SEANCE_VUE });
    const seanceVueParId = new Map((await this.seanceVues.construire(seances)).map((sv) => [sv.id, sv]));

    return presences.map((p) => ({
      id: p.id,
      seance: seanceVueParId.get(p.seanceId)!,
      statut: p.statut,
      modeValidation: p.modeValidation,
      sansTelephone: p.sansTelephone,
      heureValidation: p.heureValidation.toISOString(),
      motifJustificatif: p.motifJustificatif,
      ...vuePieces(p.id, p.pieces),
      statutValidationJustificatif: p.statutValidationJustificatif,
      motifRefus: p.motifRefusJustificatif,
      dateValidationJustificatif: p.dateValidationJustificatif ? p.dateValidationJustificatif.toISOString() : null,
      ...etatJustificatif(p),
    }));
  }
}

/** Code Postgres 23505 = violation de contrainte unique - ici, l'index partiel sur `utilisateurs.identifiantAppareil`
 * restreint aux étudiants (voir la migration). */
function estViolationUniciteAppareil(erreur: unknown): boolean {
  return typeof erreur === "object" && erreur !== null && "code" in erreur && (erreur as { code?: unknown }).code === "23505";
}
