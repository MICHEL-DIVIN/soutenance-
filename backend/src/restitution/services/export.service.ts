import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { TableauDeBordService } from "./tableau-de-bord.service.js";
import { AssiduiteService } from "./assiduite.service.js";
import { SuiviService } from "../../suivi/services/suivi.service.js";
import { PresenceEntity } from "../../pointage/entities/presence.entity.js";
import { versCsv } from "../csv.js";
import { versPdf, type OptionsPdf } from "../pdf.js";
import { InterditException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { Role } from "../../auth/roles.js";
import type { StatutPresence } from "../../pointage/entities/enums.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";

const LIBELLE_STATUT_PRESENCE: Record<StatutPresence, string> = {
  present: "Présent",
  absent: "Absent",
  absent_justifie: "Absence justifiée",
};

const LIBELLE_MODE: Record<string, string> = { automatique: "Scan", automatique_differe: "Scan hors ligne", manuel: "Saisie de l'enseignant" };
const LIBELLE_JUSTIFICATIF: Record<string, string> = { en_attente: "En attente", valide: "Validé", refuse: "Refusé" };

export const ETATS_EXPORTABLES = ["tableau-de-bord", "assiduite-cours", "progression", "avancement", "presences"] as const;
export type EtatExportable = (typeof ETATS_EXPORTABLES)[number];

export const FORMATS_EXPORTABLES = ["csv", "pdf"] as const;
export type FormatExportable = (typeof FORMATS_EXPORTABLES)[number];

/** Une seule partie du tableau de bord, plutôt que tout regroupé dans un même fichier. */
export const PARTIES_TABLEAU_DE_BORD = ["tout", "synthese", "classes", "ues", "etudiants"] as const;
export type PartieTableauDeBord = (typeof PARTIES_TABLEAU_DE_BORD)[number];

/** Présences en détail : une séance par bandeau (date, horaire, UE, classe, enseignant écrits une seule fois),
 * avec son bilan, et le statut de chaque étudiant en couleur. */
const OPTIONS_PDF: Partial<Record<EtatExportable, OptionsPdf>> = {
  presences: {
    regrouperPar: ["Date", "Horaire", "UE", "Classe", "Enseignant"],
    resumeGroupe: (lignes) => {
      const presents = lignes.filter((l) => l.Statut === LIBELLE_STATUT_PRESENCE.present).length;
      const absents = lignes.length - presents;
      return `${presents} présent${presents > 1 ? "s" : ""} · ${absents} absent${absents > 1 ? "s" : ""}`;
    },
    couleurs: { Statut: { [LIBELLE_STATUT_PRESENCE.present]: "#16864c", [LIBELLE_STATUT_PRESENCE.absent]: "#c83f20", [LIBELLE_STATUT_PRESENCE.absent_justifie]: "#92551f" } },
  },
};

const TITRE_ETAT: Record<EtatExportable, string> = {
  "tableau-de-bord": "Tableau de bord des présences",
  "assiduite-cours": "Assiduité de mes cours",
  progression: "Progression du programme",
  avancement: "Avancement pédagogique",
  presences: "Présences en détail",
};

/** CU29 : export d'un état (CSV ou PDF), avec le même contrôle de rôle que sa vue JSON d'origine. Les deux formats
 * partagent la même construction de lignes (`construire`), seule la mise en forme finale diffère. */
const ROLES_PAR_ETAT: Record<EtatExportable, Role[]> = {
  "tableau-de-bord": ["scolarite", "direction"],
  "assiduite-cours": ["enseignant"],
  progression: ["enseignant", "direction"],
  avancement: ["direction"],
  presences: ["scolarite", "direction", "enseignant"],
};

/** Ce que l'utilisateur a choisi d'exporter : un cours, une classe, un enseignant, un étudiant, une séance, une
 * période - chaque filtre est facultatif et ils se combinent. */
export type FiltresExport = {
  du?: string;
  au?: string;
  classeId?: string;
  ueId?: string;
  departementId?: string;
  enseignantId?: string;
  etudiantId?: string;
  seanceId?: string;
  partie?: string;
};

@Injectable()
export class ExportService {
  constructor(
    private readonly tableauDeBord: TableauDeBordService,
    private readonly assiduite: AssiduiteService,
    private readonly suivi: SuiviService,
    @InjectRepository(PresenceEntity) private readonly presences: Repository<PresenceEntity>,
  ) {}

  async exporter(etat: string, format: string | undefined, roles: Role[], utilisateurId: string, filtres: FiltresExport = {}): Promise<{ nomFichier: string; contentType: string; contenu: string | Buffer }> {
    if (!ETATS_EXPORTABLES.includes(etat as EtatExportable)) throw new InvalideException(`État d'export inconnu : ${etat}.`);
    const formatChoisi = (format ?? "csv") as FormatExportable;
    if (!FORMATS_EXPORTABLES.includes(formatChoisi)) throw new InvalideException(`Format d'export inconnu : ${format}.`);
    if (filtres.partie && !PARTIES_TABLEAU_DE_BORD.includes(filtres.partie as PartieTableauDeBord)) throw new InvalideException(`Partie inconnue : ${filtres.partie}.`);
    const rolesAutorises = ROLES_PAR_ETAT[etat as EtatExportable];
    if (!rolesAutorises.some((r) => roles.includes(r))) throw new InterditException();

    const lignes = await this.construire(etat as EtatExportable, utilisateurId, roles, filtres);
    const date = dateDuJour();
    if (formatChoisi === "pdf") {
      return { nomFichier: `${etat}-${date}.pdf`, contentType: "application/pdf", contenu: await versPdf(TITRE_ETAT[etat as EtatExportable], lignes, OPTIONS_PDF[etat as EtatExportable]) };
    }
    return { nomFichier: `${etat}-${date}.csv`, contentType: "text/csv; charset=utf-8", contenu: versCsv(lignes) };
  }

  private async construire(etat: EtatExportable, utilisateurId: string, roles: Role[], f: FiltresExport): Promise<Record<string, unknown>[]> {
    const { du, au, classeId, ueId, departementId, enseignantId } = f;
    switch (etat) {
      case "tableau-de-bord": {
        const t = await this.tableauDeBord.obtenir({ du, au, classeId, ueId, enseignantId });
        if (t.seancesEffectuees === 0) return [];
        const partie = (f.partie ?? "tout") as PartieTableauDeBord;
        const synthese = [{ Type: "Global", Libellé: `${t.perimetre.du} au ${t.perimetre.au}`, "Taux de présence (%)": t.taux, "Absences non justifiées": t.absencesNonJustifiees }];
        const classes = t.parClasse.map((c) => ({ Type: "Classe", Libellé: c.nom, "Taux de présence (%)": c.taux, "Absences non justifiées": c.absencesNonJustifiees }));
        const ues = t.parUE.map((u) => ({ Type: "UE", Libellé: u.nom, "Taux de présence (%)": u.taux, "Absences non justifiées": "" }));
        const etudiants = t.topAbsences.map((a) => ({ Type: "Étudiant", Libellé: `${a.nom} (${a.classe})`, "Taux de présence (%)": "", "Absences non justifiées": a.absencesNonJustifiees }));
        return { tout: [...synthese, ...classes, ...ues, ...etudiants], synthese, classes, ues, etudiants }[partie];
      }
      case "assiduite-cours": {
        const a = await this.assiduite.assiduiteCours(utilisateurId, { du, au, classeId, ueId });
        if (a.seances.length === 0) return [];
        return a.etudiants.map((e) => {
          const ligne: Record<string, unknown> = { Matricule: e.matricule, Nom: e.nom, Prénom: e.prenom };
          for (const s of a.seances) {
            const c = e.cellules[s.id];
            ligne[`${s.date} ${s.heureDebut} ${s.ue.nom} ${s.classe.nom}`] = c ? `${LIBELLE_STATUT_PRESENCE[c.statut]} (${c.mode}${c.sansTelephone ? ", sans téléphone" : ""})` : "-";
          }
          ligne["Taux (%)"] = e.taux;
          return ligne;
        });
      }
      case "progression": {
        if (!ueId) throw new InvalideException("Le paramètre ueId est requis pour exporter la progression.");
        const p = await this.suivi.progression(ueId, { enseignantId: utilisateurId, estDirection: roles.includes("direction") }, classeId);
        type ChapitrePlat = (typeof p.chapitres)[number];
        const aplatir = (liste: ChapitrePlat[], niveau = 0): Record<string, unknown>[] =>
          liste.flatMap((c) => [
            { Chapitre: `${"  ".repeat(niveau)}${c.titre}`, Progression: c.statut.replace("_", " "), "Séances (fiches signées)": c.fiches.map((fi) => fi.date).join(", ") },
            ...aplatir(c.sousChapitres, niveau + 1),
          ]);
        return aplatir(p.chapitres);
      }
      case "avancement": {
        const lignes = await this.suivi.avancement({ departementId, classeId, ueId, enseignantId, du, au });
        return lignes.map((l) => ({
          Classe: l.classe.nom,
          UE: l.ue.nom,
          Enseignant: l.enseignant,
          "Avancement (%)": l.taux,
          "Heures effectuées": l.heuresEffectuees,
          "Volume horaire": l.ue.volumeHoraire,
          "Chapitres non traités": `${l.chapitresNonTraites}/${l.chapitresTotal}`,
          "Séances sans fiche": l.seancesNonDocumentees,
          "Fiches en attente": l.fichesEnAttente,
          "Fiches contestées": l.fichesContestees,
        }));
      }
      case "presences":
        return this.presencesEnDetail(f, roles.includes("scolarite") || roles.includes("direction") ? null : utilisateurId);
    }
  }

  /**
   * Une ligne par présence enregistrée (séance par séance, étudiant par étudiant), restreinte aux filtres choisis :
   * c'est l'état « au détail » (une séance précise, un cours, un enseignant, un étudiant) plutôt qu'une synthèse.
   * `restreintA` : un enseignant sans rôle administratif n'exporte que les séances qu'il a assurées (RG31).
   */
  private async presencesEnDetail(f: FiltresExport, restreintA: string | null): Promise<Record<string, unknown>[]> {
    const qb = this.presences
      .createQueryBuilder("p")
      .innerJoinAndSelect("p.seance", "s")
      .innerJoinAndSelect("s.emploiDuTemps", "edt")
      .innerJoinAndSelect("edt.ue", "ue")
      .innerJoinAndSelect("edt.classe", "classe")
      .innerJoinAndSelect("edt.enseignant", "titulaire")
      .leftJoinAndSelect("s.remplacant", "remplacant")
      .innerJoinAndSelect("p.etudiant", "etudiant")
      .where("s.statut IN ('effectuee', 'en_cours')");
    if (f.seanceId) qb.andWhere("s.id = :seanceId", { seanceId: f.seanceId });
    if (f.du) qb.andWhere("s.date >= :du", { du: f.du });
    if (f.au) qb.andWhere("s.date <= :au", { au: f.au });
    if (f.classeId) qb.andWhere("edt.classeId = :classeId", { classeId: f.classeId });
    if (f.ueId) qb.andWhere("edt.ueId = :ueId", { ueId: f.ueId });
    if (f.departementId) qb.andWhere("(classe.departementId = :depId OR ue.departementId = :depId)", { depId: f.departementId });
    if (f.etudiantId) qb.andWhere("p.etudiantId = :etudiantId", { etudiantId: f.etudiantId });
    if (f.enseignantId) qb.andWhere("(edt.enseignantId = :ens OR s.remplacantId = :ens)", { ens: f.enseignantId });
    if (restreintA) qb.andWhere("(edt.enseignantId = :moi OR s.remplacantId = :moi)", { moi: restreintA });
    const presences = await qb.getMany();

    // Noms chiffrés en base : tri en mémoire, après déchiffrement transparent.
    return presences
      .sort((a, b) => (a.seance.date + a.seance.heureDebut).localeCompare(b.seance.date + b.seance.heureDebut) || a.etudiant.nom.localeCompare(b.etudiant.nom))
      .map((p) => {
        const enseignant = p.seance.remplacant ?? p.seance.emploiDuTemps.enseignant;
        return {
          Date: p.seance.date,
          Horaire: `${p.seance.heureDebut}-${p.seance.heureFin}`,
          UE: p.seance.emploiDuTemps.ue.nom,
          Classe: p.seance.emploiDuTemps.classe.nom,
          Enseignant: `${enseignant.prenom} ${enseignant.nom}${p.seance.remplacant ? " (remplaçant)" : ""}`,
          Matricule: p.etudiant.matricule,
          Nom: p.etudiant.nom,
          Prénom: p.etudiant.prenom,
          Statut: LIBELLE_STATUT_PRESENCE[p.statut],
          Pointage: `${LIBELLE_MODE[p.modeValidation] ?? p.modeValidation}${p.sansTelephone ? ", sans téléphone" : ""}`,
          Justificatif: p.statutValidationJustificatif ? LIBELLE_JUSTIFICATIF[p.statutValidationJustificatif] : "",
        };
      });
  }
}
