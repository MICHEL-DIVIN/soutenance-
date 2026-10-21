import { Injectable } from "@nestjs/common";
import { TableauDeBordService } from "./tableau-de-bord.service.js";
import { AssiduiteService } from "./assiduite.service.js";
import { SuiviService } from "../../suivi/services/suivi.service.js";
import { versCsv } from "../csv.js";
import { versPdf } from "../pdf.js";
import { InterditException, InvalideException } from "../../common/exceptions/domain-exception.js";
import type { Role } from "../../auth/roles.js";
import type { StatutPresence } from "../../pointage/entities/enums.js";
import { aujourdhui as dateDuJour } from "../../common/util/dates.js";

const LIBELLE_STATUT_PRESENCE: Record<StatutPresence, string> = {
  present: "Présent",
  absent: "Absent",
  absent_justifie: "Absence justifiée",
};

export const ETATS_EXPORTABLES = ["tableau-de-bord", "assiduite-cours", "progression", "avancement"] as const;
export type EtatExportable = (typeof ETATS_EXPORTABLES)[number];

export const FORMATS_EXPORTABLES = ["csv", "pdf"] as const;
export type FormatExportable = (typeof FORMATS_EXPORTABLES)[number];

const TITRE_ETAT: Record<EtatExportable, string> = {
  "tableau-de-bord": "Tableau de bord des présences",
  "assiduite-cours": "Assiduité de mes cours",
  progression: "Progression du programme",
  avancement: "Avancement pédagogique",
};

/** CU29 : export d'un état (CSV ou PDF), avec le même contrôle de rôle que sa vue JSON d'origine — voir
 * chaque `case`. Les deux formats partagent la même construction de lignes (`construire`), seule la mise en
 * forme finale diffère (`versCsv`/`versPdf`) : jamais deux sources de vérité qui pourraient diverger. */
const ROLES_PAR_ETAT: Record<EtatExportable, Role[]> = {
  "tableau-de-bord": ["scolarite", "direction"],
  "assiduite-cours": ["enseignant"],
  progression: ["enseignant", "direction"],
  avancement: ["direction"],
};

@Injectable()
export class ExportService {
  constructor(
    private readonly tableauDeBord: TableauDeBordService,
    private readonly assiduite: AssiduiteService,
    private readonly suivi: SuiviService,
  ) {}

  async exporter(
    etat: string,
    format: string | undefined,
    roles: Role[],
    utilisateurId: string,
    ueId?: string,
    classeId?: string,
    du?: string,
    au?: string,
    departementId?: string,
  ): Promise<{ nomFichier: string; contentType: string; contenu: string | Buffer }> {
    if (!ETATS_EXPORTABLES.includes(etat as EtatExportable)) throw new InvalideException(`État d'export inconnu : ${etat}.`);
    const formatChoisi = (format ?? "csv") as FormatExportable;
    if (!FORMATS_EXPORTABLES.includes(formatChoisi)) throw new InvalideException(`Format d'export inconnu : ${format}.`);
    const rolesAutorises = ROLES_PAR_ETAT[etat as EtatExportable];
    if (!rolesAutorises.some((r) => roles.includes(r))) throw new InterditException();

    const lignes = await this.construire(etat as EtatExportable, utilisateurId, roles, ueId, classeId, du, au, departementId);
    const date = dateDuJour();
    if (formatChoisi === "pdf") {
      return { nomFichier: `${etat}-${date}.pdf`, contentType: "application/pdf", contenu: await versPdf(TITRE_ETAT[etat as EtatExportable], lignes) };
    }
    return { nomFichier: `${etat}-${date}.csv`, contentType: "text/csv; charset=utf-8", contenu: versCsv(lignes) };
  }

  private async construire(
    etat: EtatExportable,
    utilisateurId: string,
    roles: Role[],
    ueId?: string,
    classeId?: string,
    du?: string,
    au?: string,
    departementId?: string,
  ): Promise<Record<string, unknown>[]> {
    switch (etat) {
      case "tableau-de-bord": {
        const t = await this.tableauDeBord.obtenir({ du, au, classeId, ueId });
        if (t.seancesEffectuees === 0) return [];
        return [
          { Type: "Global", Libellé: `${t.perimetre.du} au ${t.perimetre.au}`, "Taux de présence (%)": t.taux, "Absences non justifiées": t.absencesNonJustifiees },
          ...t.parClasse.map((c) => ({ Type: "Classe", Libellé: c.nom, "Taux de présence (%)": c.taux, "Absences non justifiées": c.absencesNonJustifiees })),
          ...t.parUE.map((u) => ({ Type: "UE", Libellé: u.nom, "Taux de présence (%)": u.taux, "Absences non justifiées": "" })),
          ...t.topAbsences.map((a) => ({ Type: "Étudiant", Libellé: `${a.nom} (${a.classe})`, "Taux de présence (%)": "", "Absences non justifiées": a.absencesNonJustifiees })),
        ];
      }
      case "assiduite-cours": {
        const a = await this.assiduite.assiduiteCours(utilisateurId, { du, au, classeId, ueId });
        if (a.seances.length === 0) return [];
        return a.etudiants.map((e) => {
          const ligne: Record<string, unknown> = { Matricule: e.matricule, Nom: e.nom, Prénom: e.prenom };
          for (const s of a.seances) {
            const c = e.cellules[s.id];
            ligne[`${s.date} ${s.heureDebut} ${s.ue.nom} ${s.classe.nom}`] = c ? `${LIBELLE_STATUT_PRESENCE[c.statut]} (${c.mode}${c.sansTelephone ? ", sans téléphone" : ""})` : "—";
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
            { Chapitre: `${"  ".repeat(niveau)}${c.titre}`, Progression: c.statut.replace("_", " "), "Séances (fiches signées)": c.fiches.map((f) => f.date).join(", ") },
            ...aplatir(c.sousChapitres, niveau + 1),
          ]);
        return aplatir(p.chapitres);
      }
      case "avancement": {
        const lignes = await this.suivi.avancement({ departementId, classeId, ueId, du, au });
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
    }
  }
}
