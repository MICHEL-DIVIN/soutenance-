import { cleIdentite } from "../import/liste-inscriptions.js";
import { Inject, Injectable } from "@nestjs/common";
import { STORAGE_PROVIDER, type StorageProvider } from "../../storage/storage-provider.interface.js";
import { detecterTypeReel, EXTENSIONS_PAR_TYPE } from "../../pointage/mime.js";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository, type EntityManager } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { ParentEntity } from "../../identity/entities/parent.entity.js";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { InscriptionEntity } from "../entities/inscription.entity.js";
import { BureauDeClasseEntity } from "../entities/bureau-de-classe.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { requeteMandats } from "../mandat.js";
import { SeanceEntity } from "../../planification/entities/seance.entity.js";
import { vuePieces } from "../../pointage/pieces-vue.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { EnvoiSmsEntity } from "../../auth/entities/envoi-sms.entity.js";
import { RELATIONS_SEANCE_VUE, SeanceVueService } from "../../planification/services/seance-vue.service.js";
import { anneeCourante } from "../../planification/regles.js";
import { resoudreClasseAnnee } from "../../planification/services/classes-annees.js";
import { SmsGatewayService } from "../../auth/services/sms/sms-gateway.service.js";
import { genererId } from "../../common/util/id-generator.js";
import { erreurFormatTelephone, MESSAGE_FORMAT_TELEPHONE, normaliserTelephone } from "../../auth/securite.js";
import { ConflitException, InterditException, IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { LIENS_FILIATION_UNIQUES, type LienFiliation } from "../entities/enums.js";
import type { AjouterParentDto, InscrireEtudiantDto, ModifierEtudiantDto, ModifierParentDto } from "../dto/etudiant.dto.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { lireMatricule, MESSAGE_MATRICULE_ILLISIBLE, MESSAGE_MATRICULE_OBLIGATOIRE } from "../matricule.js";

/** Une photo d'identité réduite côté navigateur pèse quelques centaines de Ko ; 3 Mo laisse une marge confortable. */
export const TAILLE_MAX_PHOTO = 3 * 1024 * 1024;

/**
 * Compte étudiant, parents et CU16 (dossier d'assiduité individuel) - scolarité uniquement,
 * voir les guards des contrôleurs. Complète le sous-ensemble « inscriptions » déjà posé par
 * `InscriptionsService`/`InscriptionsController`.
 */
@Injectable()
export class EtudiantsService {
  constructor(
    @InjectRepository(EtudiantEntity) private readonly etudiants: Repository<EtudiantEntity>,
    @InjectRepository(ParentEntity) private readonly parents: Repository<ParentEntity>,
    @InjectRepository(UtilisateurEntity) private readonly utilisateurs: Repository<UtilisateurEntity>,
    @InjectRepository(InscriptionEntity) private readonly inscriptions: Repository<InscriptionEntity>,
    @InjectRepository(BureauDeClasseEntity) private readonly bureaux: Repository<BureauDeClasseEntity>,
    @InjectRepository(ClasseEntity) private readonly classes: Repository<ClasseEntity>,
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    @InjectRepository(SeanceEntity) private readonly seances: Repository<SeanceEntity>,
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
    @InjectRepository(EnvoiSmsEntity) private readonly envois: Repository<EnvoiSmsEntity>,
    private readonly dataSource: DataSource,
    private readonly sms: SmsGatewayService,
    private readonly seanceVues: SeanceVueService,
    @Inject(STORAGE_PROVIDER) private readonly stockage: StorageProvider,
  ) {}

  private async anneeCouranteId(): Promise<string | null> {
    return anneeCourante(await this.annees.find(), dateDuJour())?.id ?? null;
  }

  private async versVue(etudiant: EtudiantEntity) {
    const [inscriptions, anneeId] = await Promise.all([
      this.inscriptions.find({ where: { etudiantId: etudiant.id }, relations: { classeAnnee: true }, order: { dateInscription: "DESC" } }),
      this.anneeCouranteId(),
    ]);
    const inscription = inscriptions.find((i) => i.classeAnnee.anneeId === anneeId) ?? inscriptions[0] ?? null;
    return {
      id: etudiant.id,
      matricule: etudiant.matricule,
      nom: etudiant.nom,
      prenom: etudiant.prenom,
      dateNaissance: etudiant.dateNaissance,
      contact: etudiant.contact,
      statutCompte: etudiant.statutCompte,
      dernierAcces: etudiant.dernierAcces ? etudiant.dernierAcces.toISOString() : null,
      appareilAssocie: etudiant.identifiantAppareil !== null,
      aPhoto: etudiant.photoChemin !== null,
      inscription: inscription
        ? { id: inscription.id, classeAnneeId: inscription.classeAnneeId, classeId: inscription.classeAnnee.classeId, anneeId: inscription.classeAnnee.anneeId, classe: inscription.classeAnnee.libelle, statut: inscription.statut, dateInscription: inscription.dateInscription }
        : null,
      parents: (etudiant.parents ?? []).map((p) => ({ id: p.id, nom: p.nom, prenom: p.prenom, contact: p.contact, lienFiliation: p.lienFiliation })),
    };
  }

  private async chargerEtudiant(id: string): Promise<EtudiantEntity> {
    const etudiant = await this.etudiants.findOne({ where: { id }, relations: { parents: true } });
    if (!etudiant) throw new IntrouvableException("Étudiant introuvable.");
    return etudiant;
  }

  /** Coquille la plus fréquente à la saisie : année inversée ou tapée par erreur (ex. l'année en cours). Partagé
   * entre `inscrireNouvelEtudiant` et `modifierEtudiant` - même règle à la création et à la correction. */
  private validerDateNaissance(dateNaissance: string): void {
    const naissance = new Date(dateNaissance);
    const ageAns = (Date.now() - naissance.getTime()) / (365.25 * 24 * 3600 * 1000);
    if (naissance.getTime() > Date.now()) throw new InvalideException("La date de naissance ne peut pas être dans le futur.");
    if (ageAns < 14 || ageAns > 100) throw new InvalideException("Date de naissance invraisemblable (âge attendu entre 14 et 100 ans).");
  }

  /** `nom`/`prenom` chiffrés au repos (non déterministe) : recherche et tri en mémoire après déchiffrement
   * transparent, voir le commentaire équivalent sur `ComptesService.listerComptesEtudiants`. */
  async lister(q?: string, classeId?: string) {
    const etudiants = await this.etudiants.find({ relations: { parents: true } });
    const filtres = !q
      ? etudiants
      : etudiants.filter((e) => {
          const m = q.toLowerCase();
          return e.nom.toLowerCase().includes(m) || e.prenom.toLowerCase().includes(m) || e.matricule.toLowerCase().includes(m);
        });
    const vues = await Promise.all(filtres.sort((a, b) => a.nom.localeCompare(b.nom)).map((e) => this.versVue(e)));
    return classeId ? vues.filter((v) => v.inscription?.classeId === classeId) : vues;
  }

  /** Première inscription - reprend le matricule de la liste de la Scolarité (obligatoire, jamais attribué par l'application), ouvre le compte en `en_attente_activation` (activé plus tard par l'étudiant lui-même,), et
   * envoie un SMS avec le matricule si un numéro est connu. Le téléphone est facultatif : la secrétaire n'en
   * note pas toujours. Le matricule reste affiché à l'écran même si le SMS échoue ou n'est pas envoyé : la
   * Scolarité le remet alors à l'étudiant. */
  async inscrireNouvelEtudiant(dto: InscrireEtudiantDto) {
    // Facultatif : la secrétaire ne note pas toujours le numéro (complété plus tard, voir `renseignerTelephone`).
    const contact = dto.contact?.trim() ? normaliserTelephone(dto.contact) : null;
    if (contact && erreurFormatTelephone(contact)) throw new InvalideException(MESSAGE_FORMAT_TELEPHONE);

    this.validerDateNaissance(dto.dateNaissance);

    // Matricule de la liste de la Scolarité : obligatoire et lisible (l'application n'en attribue jamais).
    if (!dto.matricule?.trim()) throw new InvalideException(MESSAGE_MATRICULE_OBLIGATOIRE);
    const matriculeSaisi = lireMatricule(dto.matricule);
    if (!matriculeSaisi) throw new InvalideException(MESSAGE_MATRICULE_ILLISIBLE(dto.matricule.trim()));

    const parentsSaisis = (dto.parents ?? [])
      .map((p) => ({ nom: p.nom.trim(), prenom: p.prenom.trim(), contact: normaliserTelephone(p.contact), lienFiliation: p.lienFiliation }))
      .filter((p) => p.nom || p.contact);
    if (parentsSaisis.some((p) => !p.nom || !p.prenom || !p.lienFiliation || erreurFormatTelephone(p.contact))) {
      throw new InvalideException("Chaque parent doit avoir un nom, un prénom, un lien de filiation et un téléphone valide.");
    }
    const liensUniquesVus = new Set<string>();
    for (const p of parentsSaisis) {
      if (!LIENS_FILIATION_UNIQUES.includes(p.lienFiliation)) continue;
      if (liensUniquesVus.has(p.lienFiliation)) throw new InvalideException(`Un étudiant ne peut avoir qu'un seul parent enregistré comme « ${p.lienFiliation} ».`);
      liensUniquesVus.add(p.lienFiliation);
    }

    const etudiant = await this.dataSource.transaction(async (manager) => {
      // Même verrou que l'import des inscriptions : le contrôle « étudiant déjà connu » se fait en mémoire (nom et
      // prénom chiffrés, donc sans index unique possible) ; sans verrou, deux saisies simultanées du même étudiant
      // passeraient toutes les deux, comme deux imports simultanés.
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('ciras_import_inscriptions'))`);
      if (!(await manager.getRepository(ClasseEntity).exists({ where: { id: dto.classeId } }))) throw new IntrouvableException("Classe introuvable.");
      const annee = anneeCourante(await manager.getRepository(AnneeAcademiqueEntity).find(), dateDuJour());
      if (!annee) throw new ConflitException("Aucune année académique n'est configurée.");
      if (contact && (await manager.getRepository(UtilisateurEntity).findOne({ where: { contact } }))) {
        throw new ConflitException("Ce numéro de téléphone est déjà associé à un compte.");
      }
      // Même règle que l'import : un étudiant est reconnu par son nom, son prénom et sa date de naissance.
      // Nom et prénom étant chiffrés de façon non déterministe, la comparaison se fait en mémoire.
      const cle = cleIdentite(dto.nom, dto.prenom, dto.dateNaissance);
      const existant = (await manager.getRepository(EtudiantEntity).find()).find((e) => cleIdentite(e.nom, e.prenom, e.dateNaissance) === cle);
      if (existant) {
        throw new ConflitException(`Cet étudiant existe déjà (matricule ${existant.matricule}) : réinscrivez-le depuis son dossier plutôt que de lui créer un second compte.`);
      }
      // Le matricule sert d'identifiant de connexion : il ne peut appartenir qu'à un seul compte.
      const titulaire = await manager
        .getRepository(UtilisateurEntity)
        .createQueryBuilder("u")
        .where("UPPER(u.identifiant) = :m", { m: matriculeSaisi })
        .getOne();
      if (titulaire) throw new ConflitException(`Le matricule ${matriculeSaisi} est déjà attribué à un autre compte.`);
      return this.creerDansTransaction(manager, annee, {
        nom: dto.nom,
        prenom: dto.prenom,
        dateNaissance: dto.dateNaissance,
        contact,
        classeId: dto.classeId,
        dateInscription: dto.dateInscription,
        parents: parentsSaisis,
        matricule: matriculeSaisi,
      });
    });

    const sms = contact
      ? await this.envoyerMatricule(etudiant, contact)
      : { destinataire: null, statut: "sans_telephone" as const, erreur: "Aucun numéro : remettez le matricule à l'étudiant." };
    return { etudiant: await this.versVue(await this.chargerEtudiant(etudiant.id)), sms };
  }

  /** Texte du SMS de matricule - partagé avec l'import en nombre (`ImportInscriptionsService`). */
  static messageMatricule(etudiant: { prenom: string; nom: string; matricule: string }): string {
    return `Eduka : ${etudiant.prenom} ${etudiant.nom}, votre matricule est ${etudiant.matricule}. Activez votre compte dans l'application mobile eduKa avec ce matricule.`;
  }

  private async envoyerMatricule(etudiant: EtudiantEntity, contact: string) {
    try {
      await this.sms.envoyer(contact, EtudiantsService.messageMatricule(etudiant), "compte", etudiant.id);
    } catch {
      // Le matricule figure aussi à l'écran de la Scolarité : un SMS en échec n'empêche pas de le communiquer autrement.
    }
    const dernierEnvoi = await this.envois.findOne({ where: { etudiantId: etudiant.id, objet: "compte" }, order: { date: "DESC" } });
    return dernierEnvoi
      ? { destinataire: dernierEnvoi.destinataire, statut: dernierEnvoi.statut, erreur: dernierEnvoi.erreur }
      : { destinataire: contact, statut: "echec" as const, erreur: "Envoi introuvable." };
  }

  /**
   * Crée le compte (matricule, `en_attente_activation`), la première inscription et les liens parents, dans la
   * transaction de l'appelant. Ne contrôle ni la classe ni l'unicité du numéro : c'est à l'appelant de le faire
   * avant (saisie manuelle ci-dessus, ou aperçu de l'import).
   */
  async creerDansTransaction(
    manager: EntityManager,
    annee: AnneeAcademiqueEntity,
    saisie: {
      nom: string;
      prenom: string;
      dateNaissance: string | null;
      contact: string | null;
      classeId: string;
      dateInscription: string;
      parents: { nom: string; prenom: string; contact: string; lienFiliation: LienFiliation }[];
      /** Matricule de la liste de la Scolarité, obligatoire : repris tel quel, l'unicité est vérifiée par l'appelant. */
      matricule: string;
    },
  ): Promise<EtudiantEntity> {
    // Matricule : celui de la liste de la Scolarité (« LIC-INFO1A-AP-01-26 ») ou d'une ancienne carte (« 24LC05 »),
    // repris tel quel. L'application n'en attribue JAMAIS : c'est l'identifiant officiel de l'établissement.
    // Fixé ici, à la première inscription seulement : il ne change plus ensuite.
    // La classe choisie doit être ouverte pour l'année (classe de l'année) : c'est elle que porte l'inscription.
    const classeAnnee = await resoudreClasseAnnee(manager, { classeId: saisie.classeId, anneeId: annee.id });
    if (!saisie.matricule?.trim()) throw new InvalideException(MESSAGE_MATRICULE_OBLIGATOIRE);
    const matricule = lireMatricule(saisie.matricule);
    if (!matricule) throw new InvalideException(MESSAGE_MATRICULE_ILLISIBLE(saisie.matricule));

    const repoEtudiants = manager.getRepository(EtudiantEntity);
    const etudiant = await repoEtudiants.save(
      repoEtudiants.create({
        id: genererId("usr"),
        identifiant: matricule,
        matricule,
        nom: saisie.nom,
        prenom: saisie.prenom,
        dateNaissance: saisie.dateNaissance,
        contact: saisie.contact,
        statutCompte: "en_attente_activation",
        identifiantAppareil: null,
        motDePasseAChanger: false,
        motDePasseHash: null,
      }),
    );

    const repoInscriptions = manager.getRepository(InscriptionEntity);
    await repoInscriptions.save(
      repoInscriptions.create({ id: genererId("ins"), etudiantId: etudiant.id, classeAnneeId: classeAnnee.id, dateInscription: saisie.dateInscription, statut: "actif" }),
    );
    for (const p of saisie.parents) await this.lierParent(manager, etudiant.id, p);
    return etudiant;
  }

  /** Un parent déjà connu par son numéro est réutilisé (frères et sœurs), jamais dupliqué. */
  async lierParent(manager: EntityManager, etudiantId: string, p: { nom: string; prenom: string; contact: string; lienFiliation: LienFiliation }): Promise<void> {
    const repoParents = manager.getRepository(ParentEntity);
    const existant = await repoParents.findOne({ where: { contact: p.contact } });
    const parentId = existant?.id ?? (await repoParents.save(repoParents.create({ id: genererId("par"), ...p }))).id;
    const relation = manager.createQueryBuilder().relation(EtudiantEntity, "parents").of(etudiantId);
    const deja = await relation.loadMany<ParentEntity>();
    if (!deja.some((x) => x.id === parentId)) await relation.add(parentId);
  }

  /** Complète le numéro d'un étudiant inscrit sans téléphone (ou le corrige avant activation), puis lui envoie
   * son matricule. Une fois le compte activé, c'est l'étudiant qui change son numéro lui-même. */
  async renseignerTelephone(id: string, brut: string) {
    const contact = normaliserTelephone(brut);
    if (erreurFormatTelephone(contact)) throw new InvalideException(MESSAGE_FORMAT_TELEPHONE);
    const etudiant = await this.chargerEtudiant(id);
    if (etudiant.statutCompte !== "en_attente_activation") {
      throw new ConflitException("Compte déjà activé : l'étudiant change lui-même son numéro depuis l'application.");
    }
    const autre = await this.utilisateurs.findOne({ where: { contact } });
    if (autre && autre.id !== id) throw new ConflitException("Ce numéro de téléphone est déjà associé à un compte.");
    etudiant.contact = contact;
    await this.etudiants.save(etudiant);
    const sms = await this.envoyerMatricule(etudiant, contact);
    return { etudiant: await this.versVue(await this.chargerEtudiant(id)), sms };
  }

  /** Corrige l'identité de l'étudiant lui-même (coquille au moment de l'inscription - nom, prénom, date de
   * naissance, contact) : rien ne permettait de revenir dessus jusqu'ici, contrairement aux parents
   * (`modifierParent`). Le contact reste unique tous types de compte confondus (même règle que
   * `ComptesService.modifierEnseignant`/`AuthService.telephone`), pas seulement parmi les étudiants. */
  async modifierEtudiant(id: string, dto: ModifierEtudiantDto) {
    const etudiant = await this.chargerEtudiant(id);
    if (dto.dateNaissance !== undefined) this.validerDateNaissance(dto.dateNaissance);
    // Une correction d'identité ne doit pas faire de cet étudiant le double d'un autre (même règle qu'à la création).
    if (dto.nom !== undefined || dto.prenom !== undefined || dto.dateNaissance !== undefined) {
      const cle = cleIdentite(dto.nom ?? etudiant.nom, dto.prenom ?? etudiant.prenom, dto.dateNaissance ?? etudiant.dateNaissance);
      const double = cle ? (await this.etudiants.find()).find((e) => e.id !== id && cleIdentite(e.nom, e.prenom, e.dateNaissance) === cle) : undefined;
      if (double) throw new ConflitException(`Cette identité est déjà celle d'un autre étudiant (matricule ${double.matricule}).`);
    }

    if (dto.contact !== undefined) {
      const contact = normaliserTelephone(dto.contact);
      if (erreurFormatTelephone(contact)) throw new InvalideException(MESSAGE_FORMAT_TELEPHONE);
      if (contact !== etudiant.contact) {
        const existant = await this.utilisateurs.findOne({ where: { contact } });
        if (existant && existant.id !== id) throw new ConflitException("Ce numéro de téléphone est déjà associé à un autre compte.");
      }
      etudiant.contact = contact;
    }
    if (dto.nom !== undefined) etudiant.nom = dto.nom;
    if (dto.prenom !== undefined) etudiant.prenom = dto.prenom;
    if (dto.dateNaissance !== undefined) etudiant.dateNaissance = dto.dateNaissance;

    await this.etudiants.save(etudiant);
    return this.versVue(await this.chargerEtudiant(id));
  }

  // --- Photo d'identité (fiche étudiant, Scolarité) ---

  /** Dépose ou remplace la photo : une image (JPEG, PNG ou WebP, type lu dans le contenu) de 3 Mo au plus. Le
   * fichier est d'abord écrit, puis la base ; l'ancienne photo n'est supprimée qu'une fois la nouvelle en place. */
  async deposerPhoto(id: string, fichier: { buffer: Buffer; size: number } | undefined) {
    const etudiant = await this.chargerEtudiant(id);
    if (!fichier) throw new InvalideException("Photo manquante.");
    if (fichier.size > TAILLE_MAX_PHOTO) throw new InvalideException("Photo trop lourde : 3 Mo au plus.");
    const type = detecterTypeReel(fichier.buffer);
    if (!type || !type.startsWith("image/")) throw new InvalideException("La photo doit être une image JPEG, PNG ou WebP.");

    const chemin = `photos/${id}-${Date.now()}.${EXTENSIONS_PAR_TYPE[type]}`;
    await this.stockage.enregistrer(chemin, fichier.buffer, type);
    const ancien = etudiant.photoChemin;
    try {
      await this.etudiants.update({ id }, { photoChemin: chemin });
    } catch (erreur) {
      await this.stockage.supprimer(chemin).catch(() => undefined);
      throw erreur;
    }
    if (ancien) await this.stockage.supprimer(ancien).catch(() => undefined); // un reste orphelin n'est pas bloquant
    return this.versVue(await this.chargerEtudiant(id));
  }

  async lirePhoto(id: string): Promise<{ contenu: Buffer; contentType: string }> {
    const etudiant = await this.chargerEtudiant(id);
    const fichier = etudiant.photoChemin ? await this.stockage.lire(etudiant.photoChemin) : null;
    if (!fichier) throw new IntrouvableException("Aucune photo pour cet étudiant.");
    return fichier;
  }

  async retirerPhoto(id: string): Promise<void> {
    const etudiant = await this.chargerEtudiant(id);
    if (!etudiant.photoChemin) return;
    await this.etudiants.update({ id }, { photoChemin: null });
    await this.stockage.supprimer(etudiant.photoChemin).catch(() => undefined);
  }

  async dossier(id: string) {
    const etudiant = await this.chargerEtudiant(id);
    const [vue, inscriptions, mandats, notifications] = await Promise.all([
      this.versVue(etudiant),
      this.inscriptions.find({ where: { etudiantId: id }, relations: { classeAnnee: { annee: true } }, order: { dateInscription: "DESC" } }),
      requeteMandats(this.bureaux.manager)
        .where("b.etudiantId = :id", { id })
        .orderBy('b."dateElection"', "DESC")
        .getMany(),
      this.envois.find({ where: { etudiantId: id, objet: In(["absence", "regularisation", "message_scolarite"]) }, order: { date: "DESC" } }),
    ]);
    return {
      ...vue,
      inscriptions: inscriptions.map((i) => ({ id: i.id, classeAnneeId: i.classeAnneeId, anneeId: i.classeAnnee.anneeId, annee: i.classeAnnee.annee.libelle, classeId: i.classeAnnee.classeId, classe: i.classeAnnee.libelle, statut: i.statut, dateInscription: i.dateInscription })),
      mandats: mandats.map((m) => ({ annee: m.classeAnnee.annee.libelle, classe: m.classeAnnee.libelle, role: m.role, dateElection: m.dateElection })),
      notifications: notifications.map((n) => ({ id: n.id, date: n.date.toISOString(), destinataire: n.destinataire, message: n.message, statut: n.statut, objet: n.objet })),
    };
  }

  async ajouterParent(etudiantId: string, dto: AjouterParentDto) {
    const contact = normaliserTelephone(dto.contact);
    if (!dto.nom.trim() || !dto.prenom.trim() || erreurFormatTelephone(contact)) {
      throw new InvalideException("Nom, prénom, lien de filiation et téléphone valide sont requis.");
    }
    const etudiant = await this.chargerEtudiant(etudiantId);
    if (LIENS_FILIATION_UNIQUES.includes(dto.lienFiliation)) {
      const conflit = etudiant.parents.find((p) => p.lienFiliation === dto.lienFiliation && p.contact !== contact);
      if (conflit) throw new ConflitException(`Cet étudiant a déjà un parent enregistré comme « ${dto.lienFiliation} » (${conflit.prenom} ${conflit.nom}).`);
    }
    await this.dataSource.transaction((manager) =>
      this.lierParent(manager, etudiantId, { nom: dto.nom.trim(), prenom: dto.prenom.trim(), contact, lienFiliation: dto.lienFiliation }),
    );
    return this.versVue(await this.chargerEtudiant(etudiantId));
  }

  /** Corrige un parent déjà enregistré (coquille sur le nom, mauvais numéro...) - rien à l'inscription initiale
   * ne permettait de revenir dessus. Le contact reste unique tous parents confondus (dédoublonnage utilisé par
   * `ajouterParent`) : le changer vers un numéro déjà pris par un AUTRE parent est refusé plutôt que de fusionner
   * silencieusement deux personnes. `ParentEntity` pouvant être partagée entre plusieurs enfants (fratrie), la
   * correction s'applique à tous les étudiants qui le partagent - c'est la même personne partout. */
  async modifierParent(etudiantId: string, parentId: string, dto: ModifierParentDto) {
    const etudiant = await this.chargerEtudiant(etudiantId);
    const parent = etudiant.parents.find((p) => p.id === parentId);
    if (!parent) throw new IntrouvableException("Ce parent n'est pas rattaché à cet étudiant.");

    const contact = dto.contact !== undefined ? normaliserTelephone(dto.contact) : parent.contact;
    if (dto.contact !== undefined && erreurFormatTelephone(contact)) throw new InvalideException(MESSAGE_FORMAT_TELEPHONE);
    if (dto.nom !== undefined && !dto.nom.trim()) throw new InvalideException("Le nom ne peut pas être vide.");
    if (dto.prenom !== undefined && !dto.prenom.trim()) throw new InvalideException("Le prénom ne peut pas être vide.");

    const lienFiliation = dto.lienFiliation ?? parent.lienFiliation;
    if (LIENS_FILIATION_UNIQUES.includes(lienFiliation)) {
      const conflit = etudiant.parents.find((p) => p.id !== parentId && p.lienFiliation === lienFiliation);
      if (conflit) throw new ConflitException(`Cet étudiant a déjà un parent enregistré comme « ${lienFiliation} » (${conflit.prenom} ${conflit.nom}).`);
    }

    if (dto.contact !== undefined && contact !== parent.contact) {
      const autrePorteur = await this.parents.findOne({ where: { contact } });
      if (autrePorteur && autrePorteur.id !== parentId) {
        throw new ConflitException(`Ce numéro est déjà utilisé par un autre parent (${autrePorteur.prenom} ${autrePorteur.nom}) - fusion non automatique.`);
      }
    }

    await this.parents.update(
      { id: parentId },
      {
        ...(dto.nom !== undefined && { nom: dto.nom.trim() }),
        ...(dto.prenom !== undefined && { prenom: dto.prenom.trim() }),
        ...(dto.contact !== undefined && { contact }),
        ...(dto.lienFiliation !== undefined && { lienFiliation: dto.lienFiliation }),
      },
    );
    return this.versVue(await this.chargerEtudiant(etudiantId));
  }

  /** Détache un parent de CET étudiant uniquement - jamais de suppression de `ParentEntity`, potentiellement
   * partagée avec une fratrie. Un étudiant sans aucun parent reste un état valide (les absences ne seront
   * simplement notifiées à personne, voir CU19) : pas de minimum imposé ici. */
  async retirerParent(etudiantId: string, parentId: string): Promise<void> {
    const etudiant = await this.chargerEtudiant(etudiantId);
    if (!etudiant.parents.some((p) => p.id === parentId)) throw new IntrouvableException("Ce parent n'est pas rattaché à cet étudiant.");
    await this.dataSource.createQueryBuilder().relation(EtudiantEntity, "parents").of(etudiantId).remove(parentId);
  }

  /** Annule un message qui n'a pas encore réellement quitté le système - en attente d'une nouvelle tentative
   * après un échec transitoire de la passerelle (voir `SmsGatewayService.drainer`). Un SMS déjà envoyé, en
   * échec définitif ou bloqué ne peut plus être « supprimé » : il a déjà eu son effet (ou son non-effet)
   * réel, l'historique le garde tel quel plutôt que de le faire disparaître. */
  async annulerMessage(etudiantId: string, envoiId: string) {
    const envoi = await this.envois.findOne({ where: { id: envoiId, etudiantId } });
    if (!envoi) throw new IntrouvableException("Message introuvable.");
    // Volontairement restreint au message libre : les notifications automatiques (absence, CU19) ne se
    // laissent pas interrompre par un appel direct, seul le mécanisme qui les déclenche en décide.
    if (envoi.objet !== "message_scolarite") throw new InterditException();
    if (envoi.statut !== "en_attente") throw new InvalideException("Seul un message encore en attente d'envoi peut être annulé.");
    envoi.statut = "echec";
    envoi.erreur = "Annulé par la Scolarité avant envoi.";
    envoi.prochaineTentative = null;
    await this.envois.save(envoi);
  }

  /**
   * Envoi libre d'un SMS ponctuel de la Scolarité vers un parent - en complément des notifications
   * automatiques (absence CU13, CU19, régularisation), jamais à leur place : celles-ci restent immédiates/groupées
   * sans intervention humaine (voir `PointageService.notifierAbsenceParent`). Même politique d'échec que le
   * reste (`inscrireNouvelEtudiant`) : un SMS qui échoue ne fait pas échouer la requête, le statut réel de
   * l'envoi est relu et renvoyé tel quel à l'appelant.
   */
  async envoyerMessageParent(etudiantId: string, parentId: string, message: string) {
    const etudiant = await this.chargerEtudiant(etudiantId);
    const parent = etudiant.parents.find((p) => p.id === parentId);
    if (!parent) throw new IntrouvableException("Ce parent n'est pas rattaché à cet étudiant.");

    try {
      await this.sms.envoyer(parent.contact, message, "message_scolarite", etudiantId);
    } catch {
      // Le statut réel (échec compris) est relu juste après - jamais d'exception non gérée pour un envoi manuel.
    }
    const dernierEnvoi = await this.envois.findOne({ where: { etudiantId, objet: "message_scolarite" }, order: { date: "DESC" } });
    return dernierEnvoi ? { statut: dernierEnvoi.statut, erreur: dernierEnvoi.erreur } : { statut: "echec" as const, erreur: "Envoi introuvable." };
  }

  /** CU16 : dossier d'assiduité individuel - toutes les présences de l'étudiant sur l'année (et, en option,
   * la période) demandée. L'historique des notifications envoyées à ses parents est porté par `dossier()`,
   * affiché à côté de la fiche Parents plutôt qu'ici. */
  async assiduite(id: string, filtres: { anneeId?: string; du?: string; au?: string }) {
    const etudiant = await this.chargerEtudiant(id);
    const anneeId = filtres.anneeId ?? (await this.anneeCouranteId());

    const qb = this.presences
      .createQueryBuilder("p")
      .leftJoinAndSelect("p.pieces", "pieces")
      .innerJoin("p.seance", "seance")
      .innerJoin("seance.emploiDuTemps", "edt")
      .innerJoin("edt.classeAnnee", "ca")
      .where("p.etudiantId = :id", { id });
    if (anneeId) qb.andWhere('ca."anneeId" = :anneeId', { anneeId });
    if (filtres.du) qb.andWhere("seance.date >= :du", { du: filtres.du });
    if (filtres.au) qb.andWhere("seance.date <= :au", { au: filtres.au });
    const lignes = await qb.getMany();

    const idsSeances = [...new Set(lignes.map((l) => l.seanceId))];
    const seances = idsSeances.length ? await this.seances.find({ where: { id: In(idsSeances) }, relations: RELATIONS_SEANCE_VUE }) : [];
    const seanceVueParId = new Map((await this.seanceVues.construire(seances)).map((sv) => [sv.id, sv]));

    const lignesTriees = [...lignes].sort((a, b) => {
      const sa = seanceVueParId.get(a.seanceId)!;
      const sb = seanceVueParId.get(b.seanceId)!;
      return (sb.date + sb.heureDebut).localeCompare(sa.date + sa.heureDebut);
    });

    const presents = lignes.filter((p) => p.statut === "present").length;

    return {
      etudiant: await this.versVue(etudiant),
      lignes: lignesTriees.map((p) => ({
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
      })),
      totaux: {
        seances: lignes.length,
        presents,
        absents: lignes.filter((p) => p.statut === "absent").length,
        justifiees: lignes.filter((p) => p.statut === "absent_justifie").length,
        enAttente: lignes.filter((p) => p.statutValidationJustificatif === "en_attente").length,
        taux: lignes.length ? Math.round((presents / lignes.length) * 100) : 100,
      },
    };
  }
}
