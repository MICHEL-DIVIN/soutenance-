"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TraceSignature } from "@/components/ui/BlocSignature";
import { ArbreProgression, ResumeProgression } from "@/components/suivi/ArbreProgression";
import { FenetreExport } from "@/components/restitution/FenetreExport";
import { Alerte, BadgeSignature, BarreProgression, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import type { FicheVue, LigneAvancement, ProgressionUE, SeanceVue } from "@/lib/api-types";
import { formatDateLongue } from "@/lib/dates";
import { retardProgramme } from "@/lib/progression";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";

type Detail = { progression: ProgressionUE; seances: { seance: SeanceVue; fiche: FicheVue | null }[] };

const retardDe = (l: LigneAvancement) => retardProgramme(l.taux, l.heuresEffectuees, l.ue.volumeHoraire);

/** CU33 — Contrôler l'avancement des programmes à partir des fiches de cours signées. */
export default function PageAvancement() {
  const { referentiel } = useReferentiel();
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const filtresRef = useRef<HTMLDivElement>(null);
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
  const departementChoisi = referentiel?.departements.find((d) => d.id === departementId);
  const classeChoisie = referentiel?.classes.find((c) => c.id === classeId);
  const nombreFiltresActifs = Number(Boolean(departementId)) + Number(Boolean(classeId)) + Number(Boolean(periode));

  useEffect(() => {
    if (!filtresOuverts) return;
    const onClick = (event: MouseEvent) => {
      if (filtresRef.current && !filtresRef.current.contains(event.target as Node)) setFiltresOuverts(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setFiltresOuverts(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [filtresOuverts]);

  return (
    <div>
      <PageHeader
        titre="Avancement des programmes"
        cas="CU33 · CU29"
        description="Chapitres prévus au référentiel confrontés aux fiches de cours signées. Les fiches en attente ou contestées sont comptées à part : seul le contenu validé fait foi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div ref={filtresRef} className="relative">
              <button type="button" aria-expanded={filtresOuverts} onClick={() => setFiltresOuverts((ouvert) => !ouvert)} className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${filtresOuverts ? "border-accent/40 bg-accent-soft/50 text-accent" : "border-border bg-surface text-ink hover:bg-paper"}`}>
                <SlidersHorizontal size={15} /><span>Filtres</span>
                {nombreFiltresActifs > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">{nombreFiltresActifs}</span>}
              </button>
              {filtresOuverts && (
                <div className="select-panel-enter absolute right-0 top-full z-30 mt-2 w-[min(92vw,430px)] rounded-md border border-border bg-surface p-4 shadow-xl sm:p-5">
                  <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">Périmètre de l’avancement</h2>
                      <p className="mt-0.5 text-xs text-ink-muted">{du ? `${formatDateLongue(du)} – ${formatDateLongue(au)}` : "Période"}{departementChoisi ? ` · ${departementChoisi.nom}` : ""}{classeChoisie ? ` · ${classeChoisie.nom}` : ""}</p>
                    </div>
                    <button type="button" aria-label="Fermer les filtres" onClick={() => setFiltresOuverts(false)} className="flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-paper hover:text-ink"><X size={17} /></button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0"><LibelleFiltre>Département</LibelleFiltre><Select className="w-full" variant="filter" value={departementId} onChange={(id) => { setDepartementId(id); setClasseId(""); }} options={[{ value: "", label: "Tous" }, ...(referentiel?.departements ?? []).map((d) => ({ value: d.id, label: d.nom }))]} /></div>
                    <div className="min-w-0"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="filter" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes" }, ...(referentiel?.classes ?? []).filter((c) => !departementId || c.departementId === departementId).map((c) => ({ value: c.id, label: c.nom }))]} /></div>
                    {du && <div className="sm:col-span-2"><FiltresPeriode du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} /></div>}
                  </div>
                </div>
              )}
            </div>
            <FenetreExport
              etats={[
                { valeur: "avancement", libelle: "Avancement des programmes", description: "Une ligne par cours et par classe : pour une classe, un cours ou un enseignant précis." },
                { valeur: "presences", libelle: "Présences en détail", description: "Une ligne par étudiant et par séance, sur le périmètre choisi." },
              ]}
              filtres={["classe", "ue", "enseignant", "periode"]}
              initial={{ du, au, classeId }}
              fixes={{ departementId }}
            />
          </div>
        }
      />

      {erreur && <Alerte>{erreur}</Alerte>}
      {!lignes && !erreur && <Chargement />}
      {lignes && lignes.length === 0 && <EtatVide icone={<BarChart3 size={20} />} titre="Aucune UE planifiée sur ce périmètre" />}
      {lignes && lignes.length > 0 && (
        <Card className="overflow-hidden rounded-md border border-border p-0" style={{ boxShadow: "none" }}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Suivi détaillé des enseignements</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Sélectionnez une ligne pour consulter le détail du programme.</p>
            </div>
            <span className="rounded-sm border border-border bg-paper px-2.5 py-1 text-xs font-medium text-ink-muted">
              {lignes.length} {lignes.length === 1 ? "enseignement" : "enseignements"}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="data-table w-full min-w-[1080px] table-fixed text-sm">
              <colgroup>
                <col className="w-[25%]" />
                <col className="w-[23%]" />
                <col className="w-[11%]" />
                <col className="w-[15%]" />
                <col className="w-[9%]" />
                <col className="w-[9%]" />
                <col className="w-[8%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-line bg-paper/70 text-left text-[11px] uppercase tracking-wide text-ink-muted">
                  <th scope="col" className="px-4 py-3 font-medium">Unité d’enseignement</th>
                  <th scope="col" className="px-3 py-3 font-medium">Progression du programme</th>
                  <th scope="col" className="px-2 py-3 text-center font-medium">Heures</th>
                  <th scope="col" className="px-2 py-3 text-center font-medium">Chapitres non traités</th>
                  <th scope="col" title="Séances sans fiche" className="px-1 py-3 text-center font-medium">Sans fiche</th>
                  <th scope="col" title="Fiches en attente" className="px-1 py-3 text-center font-medium">En attente</th>
                  <th scope="col" title="Fiches contestées" className="px-1 py-3 text-center font-medium">Contestées</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => {
                  const retard = retardDe(l);
                  return (
                    <tr
                      key={`${l.classe.id}-${l.ue.id}`}
                      onClick={() => setOuverte(l)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setOuverte(l);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Voir le détail de ${l.ue.nom}, ${l.classe.nom}`}
                      className="group cursor-pointer border-b border-line last:border-0 hover:bg-paper/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
                    >
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium leading-5 text-ink">{l.ue.nom}</p>
                          <ChevronRight size={15} className="shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5" />
                        </div>
                        <p className="mt-1 text-xs leading-4 text-ink-muted">{l.classe.nom} · {l.enseignant}</p>
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-2">
                          <BarreProgression valeur={l.taux} ton={retard > 0 ? "warning" : "accent"} />
                          <span className="tabular w-10 shrink-0 text-right font-semibold text-ink">{l.taux}%</span>
                        </div>
                        {retard > 0 && (
                          <p
                            className="mt-2 text-xs font-medium text-warning"
                            title={`Programme en retard de ${retard} points sur les heures consommées`}
                          >
                            Retard de {retard} points
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-4 text-center">
                        <span className="tabular font-medium text-ink">{l.heuresEffectuees} h</span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted">sur {l.ue.volumeHoraire} h</span>
                      </td>
                      <td className="px-2 py-4 text-center">
                        <span className="tabular font-medium text-ink">{l.chapitresNonTraites}</span>
                        <span className="tabular text-ink-muted"> / {l.chapitresTotal}</span>
                        <span className="mt-0.5 block text-[11px] text-ink-muted">non traités</span>
                      </td>
                      <td className="px-1 py-4 text-center">
                        <span className={`tabular inline-flex min-w-7 justify-center rounded-sm px-1.5 py-1 font-medium ${l.seancesNonDocumentees ? "bg-danger-soft text-danger" : "text-ink-muted"}`}>
                          {l.seancesNonDocumentees}
                        </span>
                      </td>
                      <td className="px-1 py-4 text-center">
                        <span className={`tabular inline-flex min-w-7 justify-center rounded-sm px-1.5 py-1 font-medium ${l.fichesEnAttente ? "bg-warning-soft text-warning" : "text-ink-muted"}`}>
                          {l.fichesEnAttente}
                        </span>
                      </td>
                      <td className="px-1 py-4 text-center">
                        <span className={`tabular inline-flex min-w-7 justify-center rounded-sm px-1.5 py-1 font-medium ${l.fichesContestees ? "bg-danger-soft text-danger" : "text-ink-muted"}`}>
                          {l.fichesContestees}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={ouverte !== null} onClose={() => setOuverte(null)} width="max-w-6xl" variant="flat" title={ouverte ? ouverte.ue.nom : ""} description={ouverte ? `${ouverte.classe.nom} · ${ouverte.enseignant}` : undefined}>
        {!detail ? (
          <Chargement />
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.7fr)]">
              <ResumeProgression progression={detail.progression} />
              <ArbreProgression progression={detail.progression} />
            </div>
            <Card className="rounded-md border border-border p-5 shadow-none" style={{ boxShadow: "none" }}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <div>
                  <h3 className="text-base font-semibold text-ink">Historique des séances</h3>
                  <p className="mt-1 text-xs text-ink-muted">Séances prises en compte sur la période sélectionnée.</p>
                </div>
                <span className="rounded-sm border border-border bg-paper px-2 py-1 text-xs text-ink-muted">
                  {detail.seances.length} séances
                </span>
              </div>
              {detail.seances.length > 0 ? (
                <ul className="divide-y divide-line">
                {detail.seances.map(({ seance, fiche }) => (
                  <li key={seance.id} className="grid gap-3 py-3 text-sm sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-start">
                    <p className="tabular rounded-sm bg-paper px-2.5 py-1.5 text-xs text-ink-muted">
                      {formatDateLongue(seance.date).split(" ").slice(0, 3).join(" ")}, {seance.heureDebut}
                    </p>
                    <div className="min-w-0">
                      {fiche ? (
                        <>
                          <p className="font-medium text-ink">{fiche.chapitres.map((c) => c.titre).join(" · ")}</p>
                          <p className="mt-1 text-xs leading-5 text-ink-muted">{fiche.contenuTraite}</p>
                        </>
                      ) : (
                        <p className="rounded-sm bg-danger-soft px-2.5 py-1.5 text-xs font-medium text-danger">Séance non documentée</p>
                      )}
                    </div>
                    {fiche && <div className="sm:justify-self-end"><BadgeSignature statut={fiche.statutSignature} /></div>}
                    {fiche?.signature && <TraceSignature signature={fiche.signature} className="mt-1 h-9" />}
                  </li>
                ))}
              </ul>
              ) : (
                <p className="py-8 text-center text-sm text-ink-muted">Aucune séance trouvée sur cette période.</p>
              )}
            </Card>
          </div>
        )}
      </Modal>
    </div>
  );
}
