import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository, type EntityManager } from "typeorm";
import { EtudiantEntity } from "../../identity/entities/etudiant.entity.js";
import { UtilisateurEntity } from "../../identity/entities/utilisateur.entity.js";
import { InscriptionEntity } from "../entities/inscription.entity.js";
import { ClasseEntity } from "../../planification/entities/classe.entity.js";
import { AnneeAcademiqueEntity } from "../../planification/entities/annee-academique.entity.js";
import { periodeCouranteOuProchaine } from "../../planification/regles.js";
import { SmsGatewayService } from "../../auth/services/sms/sms-gateway.service.js";
import { genererId } from "../../common/util/id-generator.js";
import { IntrouvableException, InvalideException } from "../../common/exceptions/domain-exception.js";
import { EtudiantsService } from "./etudiants.service.js";
import { analyserListe, cleIdentite, decoderFichier, normaliserLibelle, type SaisieInscription } from "../import/liste-inscriptions.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";
import { erreurPrefixeMatricule } from "../matricule.js";

export type Verdict = "creation" | "reinscription" | "deja_inscrit" | "doublon" | "rejet";

export type LigneRapport = {
  ligne: number;
  nom: string;
  prenom: string;
  classe: string;
  telephone: string | null;
  verdict: Verdict;
  motifs: string[];
  avertissements: string[];
  /** Renseigné après l'import pour les créations et réinscriptions (matricule à remettre à l'étudiant). */
  matricule: string | null;
};

export type RapportImport = {
  annee: { id: string; libelle: string };
  /** Comment les dates du fichier ont été lues (JJ/MM ou MM/JJ), et la ligne d'en-tête trouvée dans Excel. */
  formatDates: string;
  ligneEntete: number;
  lignes: LigneRapport[];
  totaux: Record<Verdict, number> & { sansTelephone: number };
};

type Plan = LigneRapport & { saisie: SaisieInscription | null; classeId: string | null; existant: EtudiantEntity | null };

/**
 * CU9 - import de la liste des inscriptions tenue par la secrétaire. Deux temps : `apercu` n'écrit rien et
 * rend un verdict par ligne ; `importer` refait toute l'analyse (on ne fait jamais confiance à un aperçu ancien)
 * puis écrit les lignes valides dans UNE transaction, sous verrou, avant de mettre les SMS de matricule en file.
 * Les lignes rejetées n'empêchent pas les autres : elles restent dans le rapport, à corriger puis réimporter -
 * un réimport est sans effet sur ce qui est déjà inscrit (verdict `deja_inscrit`).
 */
@Injectable()
export class ImportInscriptionsService {
  constructor(
    @InjectRepository(AnneeAcademiqueEntity) private readonly annees: Repository<AnneeAcademiqueEntity>,
    private readonly dataSource: DataSource,
    private readonly etudiantsService: EtudiantsService,
    private readonly sms: SmsGatewayService,
  ) {}

  /** Inscriptions faites avant la rentrée : l'année en cours, sinon la prochaine (jamais une année close). */
  private async anneeCible(manager: EntityManager, anneeId?: string): Promise<AnneeAcademiqueEntity> {
    const annees = await manager.getRepository(AnneeAcademiqueEntity).find();
    const annee = anneeId ? annees.find((a) => a.id === anneeId) : periodeCouranteOuProchaine(annees, dateDuJour());
    if (!annee) throw anneeId ? new IntrouvableException("Année académique introuvable.") : new InvalideException("Aucune année académique n'est configurée.");
    return annee;
  }

  private async evaluer(manager: EntityManager, contenu: Buffer, anneeId?: string): Promise<{ annee: AnneeAcademiqueEntity; plans: Plan[]; lecture: { formatDates: string; ligneEntete: number } }> {
    const annee = await this.anneeCible(manager, anneeId);
    const { erreurFichier, lignes, formatDates, ligneEntete } = analyserListe(decoderFichier(contenu), dateDuJour());
    if (erreurFichier) throw new InvalideException(erreurFichier);

    const [classes, etudiants, inscriptions, comptes] = await Promise.all([
      manager.getRepository(ClasseEntity).find(),
      manager.getRepository(EtudiantEntity).find(),
      manager.getRepository(InscriptionEntity).find({ where: { anneeId: annee.id }, relations: { classe: true } }),
      manager.getRepository(UtilisateurEntity).find({ select: { id: true, contact: true, identifiant: true } }),
    ]);
    // Rien n'oblige deux départements à nommer leurs classes différemment : un nom porté deux fois est ambigu.
    const classesParNom = new Map<string, ClasseEntity[]>();
    for (const c of classes) classesParNom.set(normaliserLibelle(c.nom), [...(classesParNom.get(normaliserLibelle(c.nom)) ?? []), c]);
    // Nom et prénom sont chiffrés de façon non déterministe : la recherche d'un étudiant connu se fait en mémoire.
    const etudiantParCle = new Map(etudiants.map((e) => [cleIdentite(e.nom, e.prenom, e.dateNaissance), e]));
    const inscriptionParEtudiant = new Map(inscriptions.map((i) => [i.etudiantId, i]));
    const titulaireParNumero = new Map(comptes.filter((c) => c.contact).map((c) => [c.contact!, c.id]));
    // Le matricule sert d'identifiant de connexion : un matricule de carte déjà porté par un compte est refusé.
    const compteParIdentifiant = new Map(comptes.map((c) => [c.identifiant.toUpperCase(), c.id]));
    const ligneParMatricule = new Map<string, number>();
    const ligneParCle = new Map<string, number>();
    const ligneParNumero = new Map<string, number>();

    const plans = lignes.map((l): Plan => {
      const plan: Plan = {
        ligne: l.ligne,
        nom: l.brut.nom,
        prenom: l.brut.prenom,
        classe: l.brut.classe,
        telephone: l.saisie?.telephone ?? null,
        verdict: "rejet",
        motifs: [...l.erreurs],
        avertissements: [...l.avertissements],
        matricule: null,
        saisie: l.saisie,
        classeId: null,
        existant: null,
      };
      const s = l.saisie;
      if (!s) return plan;

      const candidates = classesParNom.get(normaliserLibelle(s.classe)) ?? [];
      const classe = candidates.length === 1 ? candidates[0] : null;
      if (candidates.length === 0) plan.motifs.push(`Classe « ${s.classe} » inconnue. Classes existantes : ${[...new Set(classes.map((c) => c.nom))].join(", ")}.`);
      else if (candidates.length > 1) plan.motifs.push(`Classe « ${s.classe} » ambiguë : ${candidates.length} classes portent ce nom. Renommez-les dans la structure académique.`);
      const cle = cleIdentite(s.nom, s.prenom, s.dateNaissance);
      const existant = etudiantParCle.get(cle) ?? null;
      if (s.telephone) {
        const titulaire = titulaireParNumero.get(s.telephone);
        if (titulaire && titulaire !== existant?.id) plan.motifs.push("Ce téléphone appartient déjà à un autre compte.");
        else if (ligneParNumero.has(s.telephone)) plan.motifs.push(`Même téléphone qu'à la ligne ${ligneParNumero.get(s.telephone)} : un numéro ne peut servir qu'à un étudiant.`);
      }
      if (s.matricule && !existant) {
        const titulaire = compteParIdentifiant.get(s.matricule);
        if (titulaire) plan.motifs.push(`Matricule ${s.matricule} déjà attribué à un autre compte.`);
        else if (ligneParMatricule.has(s.matricule)) plan.motifs.push(`Même matricule qu'à la ligne ${ligneParMatricule.get(s.matricule)} : un matricule n'appartient qu'à un étudiant.`);
      }
      if (plan.motifs.length) return plan;

      if (ligneParCle.has(cle)) {
        plan.verdict = "doublon";
        plan.motifs.push(`Même étudiant qu'à la ligne ${ligneParCle.get(cle)} : ligne ignorée.`);
        return plan;
      }
      ligneParCle.set(cle, l.ligne);
      if (s.telephone) ligneParNumero.set(s.telephone, l.ligne);
      plan.classeId = classe!.id;
      plan.existant = existant;

      if (existant) {
        plan.matricule = existant.matricule;
        if (s.matricule && s.matricule !== existant.matricule) {
          plan.avertissements.push(`Matricule du fichier (${s.matricule}) différent de celui du dossier : l'étudiant garde ${existant.matricule}, son identifiant de connexion.`);
        }
        const deja = inscriptionParEtudiant.get(existant.id);
        if (deja) {
          plan.verdict = "deja_inscrit";
          if (deja.classeId !== classe!.id) plan.avertissements.push(`Déjà inscrit cette année en ${deja.classe.nom} : un changement de classe se fait dans son dossier.`);
          return plan;
        }
        plan.verdict = "reinscription";
        if (s.telephone && existant.contact && existant.contact !== s.telephone) plan.avertissements.push("Numéro différent de celui du dossier : le dossier garde l'ancien (l'étudiant le change lui-même).");
        if (!s.telephone && !existant.contact) plan.avertissements.push("Toujours sans téléphone : à compléter dans son dossier.");
        return plan;
      }

      // Un nouvel étudiant sans carte reçoit un matricule « 24LC05 » : sa classe doit porter son code de matricule.
      const erreurCode = s.matricule ? null : erreurPrefixeMatricule(classe!);
      if (erreurCode) {
        plan.motifs.push(erreurCode);
        return plan;
      }
      plan.verdict = "creation";
      if (s.matricule) {
        ligneParMatricule.set(s.matricule, l.ligne);
        plan.matricule = s.matricule;
        const codeFichier = s.matricule.slice(2, 4);
        if (classe!.codeMatricule && codeFichier !== classe!.codeMatricule) {
          plan.avertissements.push(`Matricule de carte repris (${s.matricule}) : son code ${codeFichier} diffère de celui de la classe (${classe!.codeMatricule}), vérifiez la classe.`);
        }
      }
      if (!s.telephone) plan.avertissements.push("Sans téléphone : matricule à remettre en main propre, numéro à compléter dans le dossier.");
      if (s.parent && s.telephone && s.parent.contact === s.telephone) plan.avertissements.push("L'étudiant et son parent ont le même numéro.");
      return plan;
    });
    return { annee, plans, lecture: { formatDates, ligneEntete } };
  }

  private rapport(annee: AnneeAcademiqueEntity, plans: Plan[], lecture: { formatDates: string; ligneEntete: number }): RapportImport {
    const totaux = { creation: 0, reinscription: 0, deja_inscrit: 0, doublon: 0, rejet: 0, sansTelephone: 0 };
    for (const p of plans) {
      totaux[p.verdict]++;
      if ((p.verdict === "creation" || p.verdict === "reinscription") && !p.telephone && !p.existant?.contact) totaux.sansTelephone++;
    }
    const lignes = plans.map(({ saisie: _s, classeId: _c, existant: _e, ...ligne }) => ligne);
    return { annee: { id: annee.id, libelle: annee.libelle }, ...lecture, lignes, totaux };
  }

  async apercu(contenu: Buffer, anneeId?: string): Promise<RapportImport> {
    const { annee, plans, lecture } = await this.evaluer(this.dataSource.manager, contenu, anneeId);
    return this.rapport(annee, plans, lecture);
  }

  async importer(contenu: Buffer, anneeId?: string): Promise<RapportImport> {
    const aujourdhui = dateDuJour();
    const { annee, plans, lecture, aPrevenir } = await this.dataSource.transaction(async (manager) => {
      // Deux imports simultanés verraient chacun l'autre comme absent et créeraient des doublons.
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('ciras_import_inscriptions'))`);
      const { annee, plans, lecture } = await this.evaluer(manager, contenu, anneeId);
      const aPrevenir: { etudiant: EtudiantEntity; contact: string }[] = [];

      for (const p of plans) {
        const s = p.saisie;
        if (!s) continue;
        const dateInscription = s.dateInscription ?? aujourdhui;
        if (p.verdict === "creation") {
          const etudiant = await this.etudiantsService.creerDansTransaction(manager, annee, {
            nom: s.nom,
            prenom: s.prenom,
            dateNaissance: s.dateNaissance,
            contact: s.telephone,
            classeId: p.classeId!,
            dateInscription,
            parents: s.parent ? [s.parent] : [],
            matricule: s.matricule,
          });
          p.matricule = etudiant.matricule;
          if (s.telephone) aPrevenir.push({ etudiant, contact: s.telephone });
        } else if (p.verdict === "reinscription") {
          const repo = manager.getRepository(InscriptionEntity);
          await repo.save(repo.create({ id: genererId("ins"), etudiantId: p.existant!.id, classeId: p.classeId!, anneeId: annee.id, dateInscription, statut: "actif" }));
          if (s.telephone && !p.existant!.contact) {
            await manager.getRepository(EtudiantEntity).update({ id: p.existant!.id }, { contact: s.telephone });
          }
          if (s.parent) await this.etudiantsService.lierParent(manager, p.existant!.id, s.parent);
        }
      }
      return { annee, plans, lecture, aPrevenir };
    });

    // Après validation seulement : un SMS ne doit jamais annoncer un matricule annulé par un retour arrière.
    for (const { etudiant, contact } of aPrevenir) {
      await this.sms.mettreEnFile(contact, EtudiantsService.messageMatricule(etudiant), "compte", etudiant.id);
    }
    return this.rapport(annee, plans, lecture);
  }
}
