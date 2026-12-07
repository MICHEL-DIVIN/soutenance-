"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { FenetreExport } from "@/components/restitution/FenetreExport";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import { periodeParDefaut } from "@/lib/client/periodes";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import type { AssiduiteCours } from "@/lib/api-types";
import { formatDateCourte } from "@/lib/dates";
import { BarreFiltres } from "@/components/ui/BarreFiltres";
import { ErreurChargement } from "@/components/ui/EcranErreur";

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
  const defaut = referentiel ? periodeParDefaut(referentiel) : null;
  const du = periode?.du ?? defaut?.du ?? "";
  const au = periode?.au ?? defaut?.au ?? "";
  const query = new URLSearchParams({ du, au, ...(ueId && { ueId }), ...(classeId && { classeId }) });
  const { donnees, erreur, nature, recharger } = useDonnees<AssiduiteCours>(referentiel ? `assiduite-cours?${query}` : null);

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
      <BarreFiltres>
        <FiltresEnseignement filtres={filtres} />
        {du && <FiltresPeriode du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} />}
      </BarreFiltres>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/enseignant" />
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.seances.length === 0 && <EtatVide icone={<ClipboardList size={20} />} titre="Aucune séance effectuée sur ce périmètre" />}
      {donnees && donnees.seances.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="data-table min-w-full text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-ink-muted">
                <th className="sticky left-0 z-10 min-w-[200px] bg-surface px-4 py-3 text-left font-medium">Étudiant</th>
                {donnees.seances.map((s) => (
                  <th key={s.id} className="px-1 py-3 text-center font-medium">
                    <Link href={`/enseignant/seances/${s.id}`} className="flex flex-col items-center hover:text-accent" title={`${s.ue.nom} ${s.classe.nom} ${s.heureDebut}`}>
                      <span className="tabular">{formatDateCourte(s.date)}</span>
                      <span className="text-[10px]">{s.heureDebut}</span>
                    </Link>
                  </th>
                ))}
                <th className="px-4 py-3 text-right font-medium">Taux</th>
              </tr>
            </thead>
            <tbody>
              {donnees.etudiants.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="sticky left-0 z-10 bg-surface px-4 py-2">
                    <p className="font-medium text-ink">
                      {e.nom} {e.prenom}
                    </p>
                    <p className="font-mono text-[11px] text-ink-muted">{e.matricule}</p>
                  </td>
                  {donnees.seances.map((s) => {
                    const c = e.cellules[s.id];
                    return (
                      <td key={s.id} className="px-1 py-2 text-center">
                        {c ? (
                          <span
                            title={`${c.statut}${c.mode === "manuel" ? ` (saisie manuelle${c.sansTelephone ? ", sans téléphone" : ""})` : ""}${c.justificatif ? ` · justificatif ${c.justificatif}` : ""}`}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold ${CELLULE[c.statut].classe} ${c.mode === "manuel" ? "ring-1 ring-ink/20" : ""}`}
                          >
                            {CELLULE[c.statut].texte}
                          </span>
                        ) : (
                          <span className="text-ink-muted">·</span>
                        )}
                      </td>
                    );
                  })}
                  <td className={`tabular px-4 py-2 text-right font-semibold ${e.taux < 75 ? "text-danger" : "text-ink"}`}>{e.taux}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-line px-4 py-3 text-xs text-ink-muted">P présent · A absent · J absence justifiée · cadre = saisie manuelle</p>
        </Card>
      )}
    </div>
  );
}
