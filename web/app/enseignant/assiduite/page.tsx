"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, ClipboardList, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { FenetreExport } from "@/components/restitution/FenetreExport";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import type { AssiduiteCours } from "@/lib/api-types";
import { formatDateCourte } from "@/lib/dates";

const CELLULE = {
  present: { texte: "P", classe: "bg-success-soft text-success" },
  absent: { texte: "A", classe: "bg-danger-soft text-danger" },
  absent_justifie: { texte: "J", classe: "bg-warning-soft text-warning" },
} as const;

export default function PageAssiduiteCours() {
  const { referentiel } = useReferentiel();
  const filtres = useFiltresEnseignement();
  const { ueId, classeId } = filtres;
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const semestre = referentiel?.semestres.find((s) => s.id === referentiel.semestreCourantId);
  const du = periode?.du ?? semestre?.dateDebut ?? "";
  const au = periode?.au ?? referentiel?.aujourdhui ?? "";
  const query = new URLSearchParams({ du, au, ...(ueId && { ueId }), ...(classeId && { classeId }) });
  const { donnees, erreur } = useDonnees<AssiduiteCours>(referentiel ? `assiduite-cours?${query}` : null);
  const tauxMoyen = donnees && donnees.etudiants.length > 0
    ? Math.round(donnees.etudiants.reduce((total, etudiant) => total + etudiant.taux, 0) / donnees.etudiants.length)
    : 0;
  const etudiantsVigilance = donnees?.etudiants.filter((etudiant) => etudiant.taux < 75).length ?? 0;

  return (
    <div>
      <PageHeader
        titre="Assiduité de mes cours"
        cas="CU27 · CU29"
        description="Historique nominatif des présences sur les seules séances que vous avez assurées. Lecture seule : la validation des justificatifs reste à la Scolarité."
        actions={
          <FenetreExport
            etats={[
              { valeur: "assiduite-cours", libelle: "Tableau d'assiduité", description: "Un étudiant par ligne, une séance par colonne, pour le cours ou la classe choisis." },
              { valeur: "presences", libelle: "Présences en détail", description: "Une ligne par étudiant et par séance que vous avez assurée." },
            ]}
            initial={{ du, au, ueId, classeId }}
          />
        }
      />
      {donnees && (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {[
            { label: "Séances", valeur: donnees.seances.length, icone: <CalendarDays size={15} />, couleur: "text-accent" },
            { label: "Étudiants", valeur: donnees.etudiants.length, icone: <Users size={15} />, couleur: "text-ink" },
            { label: "Taux moyen", valeur: `${tauxMoyen}%`, icone: null, couleur: tauxMoyen < 75 ? "text-danger" : "text-success" },
            { label: "À surveiller", valeur: etudiantsVigilance, icone: null, couleur: etudiantsVigilance > 0 ? "text-warning" : "text-success" },
          ].map((stat) => (
            <Card key={stat.label} className="rounded-lg border border-border p-3 shadow-none sm:px-4" style={{ boxShadow: "none" }}>
              <p className="flex items-center gap-1.5 text-[10px] font-medium text-ink-muted sm:text-xs">
                {stat.icone}{stat.label}
              </p>
              <p className={`tabular mt-1 text-lg font-semibold ${stat.couleur}`}>{stat.valeur}</p>
            </Card>
          ))}
        </div>
      )}
      <section aria-label="Recherche et filtres" className="mb-5 flex flex-wrap items-end gap-3 rounded-lg border border-line bg-white p-3 sm:gap-4 sm:px-4">
        <FiltresEnseignement filtres={filtres} />
        {du && <FiltresPeriode du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} />}
      </section>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.seances.length === 0 && <EtatVide icone={<ClipboardList size={20} />} titre="Aucune séance effectuée sur ce périmètre" />}
      {donnees && donnees.seances.length > 0 && (
        <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/50 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Présences par séance</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Sélectionnez une date pour ouvrir la séance correspondante.</p>
            </div>
            <p className="text-xs text-ink-muted">{donnees.etudiants.length} étudiants · {donnees.seances.length} séances</p>
          </div>
          <div className="overflow-x-auto">
          <table className="data-table min-w-[760px] text-sm">
            <thead className="bg-paper/50">
              <tr className="border-b border-line text-xs text-ink-muted">
                <th className="sticky left-0 z-10 min-w-[220px] border-r border-line bg-surface px-4 py-3 text-left font-medium">Étudiant</th>
                {donnees.seances.map((s) => (
                  <th key={s.id} className="min-w-[64px] px-1 py-2 text-center font-medium">
                    <Link href={`/enseignant/seances/${s.id}`} className="mx-auto flex w-fit cursor-pointer flex-col items-center rounded-md px-2 py-1 transition-colors hover:bg-accent/10 hover:text-accent" title={`${s.ue.nom} · ${s.classe.nom} · ${s.heureDebut}`}>
                      <span className="tabular text-[11px] font-semibold">{formatDateCourte(s.date)}</span>
                      <span className="mt-0.5 max-w-[72px] truncate text-[9px]">{s.heureDebut}</span>
                    </Link>
                  </th>
                ))}
                <th className="sticky right-0 z-10 min-w-[100px] border-l border-line bg-surface px-4 py-3 text-right font-medium">Taux</th>
              </tr>
            </thead>
            <tbody>
              {donnees.etudiants.map((e) => (
                <tr key={e.id} className="border-b border-line transition-colors last:border-0 hover:bg-paper/40">
                  <td className="sticky left-0 z-[1] border-r border-line bg-surface px-4 py-2.5">
                    <p className="text-xs font-medium text-ink">{e.nom} {e.prenom}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-ink-muted">{e.matricule}</p>
                  </td>
                  {donnees.seances.map((s) => {
                    const c = e.cellules[s.id];
                    return (
                      <td key={s.id} className="px-1 py-2 text-center">
                        {c ? (
                          <span
                            title={`${c.statut}${c.mode === "manuel" ? ` (saisie manuelle${c.sansTelephone ? ", sans téléphone" : ""})` : ""}${c.justificatif ? ` · justificatif ${c.justificatif}` : ""}`}
                            aria-label={`${e.nom} ${e.prenom} : ${c.statut}${c.mode === "manuel" ? ", saisie manuelle" : ""}`}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-md text-[11px] font-semibold ${CELLULE[c.statut].classe} ${c.mode === "manuel" ? "ring-1 ring-ink/20" : ""}`}
                          >
                            {CELLULE[c.statut].texte}
                          </span>
                        ) : (
                          <span className="text-xs text-ink-muted" aria-label="Aucune présence enregistrée">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="sticky right-0 z-[1] border-l border-line bg-surface px-3 py-2">
                    <div className="flex items-center justify-end gap-2">
                      <div className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-paper sm:block">
                        <div className={`h-full rounded-full ${e.taux < 75 ? "bg-danger" : "bg-success"}`} style={{ width: `${Math.min(100, Math.max(0, e.taux))}%` }} />
                      </div>
                      <span className={`tabular min-w-9 text-right text-xs font-semibold ${e.taux < 75 ? "text-danger" : "text-ink"}`}>{e.taux}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-paper/40 px-4 py-3 text-[10px] text-ink-muted sm:text-xs">
            <span className="inline-flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded-sm bg-success-soft font-semibold text-success">P</span> Présent</span>
            <span className="inline-flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded-sm bg-danger-soft font-semibold text-danger">A</span> Absent</span>
            <span className="inline-flex items-center gap-1.5"><span className="flex h-5 w-5 items-center justify-center rounded-sm bg-warning-soft font-semibold text-warning">J</span> Justifié</span>
            <span>Cadre autour du statut = saisie manuelle</span>
          </div>
        </Card>
      )}
    </div>
  );
}
