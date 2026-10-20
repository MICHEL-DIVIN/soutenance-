import { Injectable } from "@nestjs/common";
import { TableauDeBordService } from "./tableau-de-bord.service.js";
import { AssiduiteService } from "./assiduite.service.js";
import { SuiviService } from "../../suivi/services/suivi.service.js";
import { versCsv } from "../csv.js";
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

/** CU29 : export CSV d'un état, avec le même contrôle de rôle que sa vue JSON d'origine (voir chaque `case`). */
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
    roles: Role[],
    utilisateurId: string,
    ueId?: string,
    classeId?: string,
    du?: string,
    au?: string,
    departementId?: string,
  ): Promise<{ nomFichier: string; contenu: string }> {
    if (!ETATS_EXPORTABLES.includes(etat as EtatExportable)) throw new InvalideException(`État d'export inconnu : ${etat}.`);
    const rolesAutorises = ROLES_PAR_ETAT[etat as EtatExportable];
    if (!rolesAutorises.some((r) => roles.includes(r))) throw new InterditException();

    const contenu = await this.construire(etat as EtatExportable, utilisateurId, roles, ueId, classeId, du, au, departementId);
    return { nomFichier: `${etat}-${dateDuJour()}.csv`, contenu };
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
  ): Promise<string> {
    switch (etat) {
      case "tableau-de-bord": {
        const t = await this.tableauDeBord.obtenir({ du, au, classeId, ueId });
        if (t.seancesEffectuees === 0) return "";
        return versCsv([
          { Type: "Global", Libellé: `${t.perimetre.du} au ${t.perimetre.au}`, "Taux de présence (%)": t.taux, "Absences non justifiées": t.absencesNonJustifiees },
          ...t.parClasse.map((c) => ({ Type: "Classe", Libellé: c.nom, "Taux de présence (%)": c.taux, "Absences non justifiées": c.absencesNonJustifiees })),
          ...t.parUE.map((u) => ({ Type: "UE", Libellé: u.nom, "Taux de présence (%)": u.taux, "Absences non justifiées": "" })),
          ...t.topAbsences.map((a) => ({ Type: "Étudiant", Libellé: `${a.nom} (${a.classe})`, "Taux de présence (%)": "", "Absences non justifiées": a.absencesNonJustifiees })),
        ]);
      }
      case "assiduite-cours": {
        const a = await this.assiduite.assiduiteCours(utilisateurId, { du, au, classeId, ueId });
        if (a.seances.length === 0) return "";
        return versCsv(
          a.etudiants.map((e) => {
            const ligne: Record<string, unknown> = { Matricule: e.matricule, Nom: e.nom, Prénom: e.prenom };
            for (const s of a.seances) {
              const c = e.cellules[s.id];
              ligne[`${s.date} ${s.heureDebut} ${s.ue.nom} ${s.classe.nom}`] = c ? `${LIBELLE_STATUT_PRESENCE[c.statut]} (${c.mode}${c.sansTelephone ? ", sans téléphone" : ""})` : "—";
            }
            ligne["Taux (%)"] = e.taux;
            return ligne;
          }),
        );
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
        return versCsv(aplatir(p.chapitres));
      }
      case "avancement": {
        const lignes = await this.suivi.avancement({ departementId, classeId, ueId, du, au });
        return versCsv(
          lignes.map((l) => ({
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
          })),
        );
      }
    }
  }
}
