"use client";

import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TraceSignature } from "@/components/ui/BlocSignature";
import { ArbreProgression, ResumeProgression } from "@/components/suivi/ArbreProgression";
import { ActionsExport, Alerte, BadgeSignature, BarreProgression, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import type { FicheVue, LigneAvancement, ProgressionUE, SeanceVue } from "@/lib/api-types";
import { formatDateLongue } from "@/lib/dates";
import { retardProgramme } from "@/lib/progression";

type Detail = { progression: ProgressionUE; seances: { seance: SeanceVue; fiche: FicheVue | null }[] };

const retardDe = (l: LigneAvancement) => retardProgramme(l.taux, l.heuresEffectuees, l.ue.volumeHoraire);

/** CU33 — Contrôler l'avancement des programmes à partir des fiches de cours signées. */
export default function PageAvancement() {
  const { referentiel } = useReferentiel();
  const [departementId, setDepartementId] = useState("");
  const [classeId, setClasseId] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const [ouverte, setOuverte] = useState<LigneAvancement | null>(null);
  const annee = referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId);
  const du = periode?.du ?? annee?.dateDebut ?? "";
  const au = periode?.au ?? referentiel?.aujourdhui ?? "";
  const query = new URLSearchParams({ du, au, ...(departementId && { departementId }), ...(classeId && { classeId }) });
  const { donnees: lignes, erreur } = useDonnees<LigneAvancement[]>(referentiel ? `avancement?${query}` : null);
  const { donnees: detail } = useDonnees<Detail>(ouverte ? `avancement/detail?ueId=${ouverte.ue.id}&classeId=${ouverte.classe.id}&du=${du}&au=${au}` : null);

  return (
    <div>
      <PageHeader
        titre="Avancement des programmes"
        cas="CU33 · CU29"
        description="Chapitres prévus au référentiel confrontés aux fiches de cours signées. Les fiches en attente ou contestées sont comptées à part : seul le contenu validé fait foi."
        actions={<ActionsExport parametres={{ etat: "avancement", du, au, departementId, classeId }} />}
      />
      <div className="mb-5 flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-white p-4 sm:gap-4 sm:px-5">
        <Select variant="pill" value={departementId} onChange={setDepartementId} options={[{ value: "", label: "Tous les départements" }, ...(referentiel?.departements ?? []).map((d) => ({ value: d.id, label: d.nom }))]} />
        <Select
          variant="pill"
          value={classeId}
          onChange={setClasseId}
          options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).filter((c) => !departementId || c.departementId === departementId).map((c) => ({ value: c.id, label: c.nom }))]}
        />
        {du && <FiltresPeriode du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} />}
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!lignes && !erreur && <Chargement />}
      {lignes && lignes.length === 0 && <EtatVide icone={<BarChart3 size={20} />} titre="Aucune UE planifiée sur ce périmètre" />}
      {lignes && lignes.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="data-table w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-3 font-medium">Classe · UE</th>
                <th className="px-3 py-3 font-medium">Avancement</th>
                <th className="px-3 py-3 text-right font-medium">Heures</th>
                <th className="px-3 py-3 text-right font-medium">Chapitres non traités</th>
                <th className="px-3 py-3 text-right font-medium">Séances sans fiche</th>
                <th className="px-3 py-3 text-right font-medium">Fiches en attente</th>
                <th className="px-5 py-3 text-right font-medium">Contestées</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={`${l.classe.id}-${l.ue.id}`} onClick={() => setOuverte(l)} className="cursor-pointer border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-medium text-ink">
                      {l.ue.nom}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {l.classe.nom} · {l.enseignant}
                    </p>
                  </td>
                  <td className="w-52 px-3 py-3">
                    <div className="flex items-center gap-2">
                      <BarreProgression valeur={l.taux} ton={retardDe(l) ? "warning" : "accent"} />
                      <span className="tabular w-10 text-right font-semibold text-ink">{l.taux}%</span>
                    </div>
                    {/* CU33, alternative 3 : le retard est signalé, sans qu'aucune action n'en découle. */}
                    {retardDe(l) > 0 && (
                      <p className="mt-1 text-xs font-medium text-warning">
                        Programme en retard de {retardDe(l)} points sur les heures consommées
                      </p>
                    )}
                  </td>
                  <td className="tabular px-3 py-3 text-right text-ink">
                    {l.heuresEffectuees} / {l.ue.volumeHoraire}
                  </td>
                  <td className="tabular px-3 py-3 text-right text-ink">
                    {l.chapitresNonTraites} / {l.chapitresTotal}
                  </td>
                  <td className={`tabular px-3 py-3 text-right ${l.seancesNonDocumentees ? "font-semibold text-danger" : "text-ink-muted"}`}>{l.seancesNonDocumentees}</td>
                  <td className={`tabular px-3 py-3 text-right ${l.fichesEnAttente ? "font-semibold text-warning" : "text-ink-muted"}`}>{l.fichesEnAttente}</td>
                  <td className={`tabular px-5 py-3 text-right ${l.fichesContestees ? "font-semibold text-danger" : "text-ink-muted"}`}>{l.fichesContestees}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={ouverte !== null} onClose={() => setOuverte(null)} width="max-w-5xl" title={ouverte ? ouverte.ue.nom : ""} description={ouverte ? `${ouverte.classe.nom} · ${ouverte.enseignant}` : undefined}>
        {!detail ? (
          <Chargement />
        ) : (
          <div className="flex flex-col gap-5">
            <ResumeProgression progression={detail.progression} />
            <ArbreProgression progression={detail.progression} />
            <Card>
              <h3 className="mb-3 text-base font-semibold text-ink">Séance par séance</h3>
              <ul className="divide-y divide-line">
                {detail.seances.map(({ seance, fiche }) => (
                  <li key={seance.id} className="flex flex-wrap items-start gap-3 py-3 text-sm">
                    <p className="tabular w-44 shrink-0 text-ink-muted">
                      {formatDateLongue(seance.date).split(" ").slice(0, 3).join(" ")}, {seance.heureDebut}
                    </p>
                    <div className="min-w-[220px] flex-1">
                      {fiche ? (
                        <>
                          <p className="text-ink">{fiche.chapitres.map((c) => c.titre).join(" · ")}</p>
                          <p className="text-xs text-ink-muted">{fiche.contenuTraite}</p>
                        </>
                      ) : (
                        <p className="italic text-danger">Séance non documentée</p>
                      )}
                    </div>
                    {fiche && <BadgeSignature statut={fiche.statutSignature} />}
                    {fiche?.signature && <TraceSignature signature={fiche.signature} className="mt-1 h-9" />}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
