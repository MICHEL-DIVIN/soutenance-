"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, FileClock, Percent, SlidersHorizontal, UserX, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { ActionsExport, Alerte, BarreProgression, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Select } from "@/components/ui/Select";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import type { TableauDeBord } from "@/lib/api-types";
import { formatDateCourte } from "@/lib/dates";
import { FiltresPeriode } from "./FiltresPeriode";

const tonTaux = (t: number) => (t < 75 ? "danger" : t < 88 ? "warning" : "accent");

/** CU22 — Tableau de bord des présences, en lecture seule, partagé Scolarité / Direction. */
export function TableauDeBordPresences({ espace }: { espace: "scolarite" | "direction" }) {
  const { referentiel } = useReferentiel();
  const [classeId, setClasseId] = useState("");
  const [ueId, setUeId] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const semestre = referentiel?.semestres.find((s) => s.id === referentiel.semestreCourantId);
  const du = periode?.du ?? semestre?.dateDebut ?? "";
  const au = periode?.au ?? referentiel?.aujourdhui ?? "";
  const query = new URLSearchParams({ du, au, ...(classeId && { classeId }), ...(ueId && { ueId }) });
  const { donnees: t, erreur } = useDonnees<TableauDeBord>(referentiel ? `tableau-de-bord?${query}` : null);

  return (
    <div>
      <PageHeader
        titre="Tableau de bord des présences"
        cas="CU22 · CU29"
        description={
          espace === "scolarite"
            ? "Suivi agrégé de l'assiduité pour le dossier administratif des étudiants."
            : "Indicateurs d'assiduité pour le pilotage pédagogique — consultation seule, aucune donnée étudiant n'est modifiable ici."
        }
        actions={<ActionsExport parametres={{ etat: "tableau-de-bord", du, au, classeId, ueId }} />}
      />
      <div className="relative mb-6 flex justify-end">
        <button
          type="button"
          aria-expanded={filtresOuverts}
          aria-controls="filtres-tableau-presences"
          onClick={() => setFiltresOuverts((ouvert) => !ouvert)}
          className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50/60 px-5 py-2.5 text-sm font-medium text-emerald-500 transition-colors hover:bg-emerald-50"
        >
          <SlidersHorizontal size={16} /> Filtres
        </button>
        {filtresOuverts && (
          <div id="filtres-tableau-presences" className="absolute right-0 top-full z-30 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-4 shadow-xl sm:w-80">
            <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-sm font-semibold text-ink">Options de recherche</h2>
              <button type="button" aria-label="Fermer les filtres" onClick={() => setFiltresOuverts(false)} className="rounded-full p-1.5 text-ink-muted hover:bg-paper hover:text-ink"><X size={16} /></button>
            </div>
            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
                Classe
                <Select variant="field" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))]} />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
                Enseignement
                <Select variant="field" value={ueId} onChange={setUeId} options={[{ value: "", label: "Toutes les UE" }, ...(referentiel?.ues ?? []).map((u) => ({ value: u.id, label: u.nom }))]} />
              </label>
              {du && (
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink-muted">Période</span>
                  <FiltresPeriode compact du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {erreur && <Alerte>{erreur}</Alerte>}
      {!t && !erreur && <Chargement />}
      {t && t.seancesEffectuees === 0 && <EtatVide titre="Aucune séance effectuée sur ce périmètre" />}
      {t && t.seancesEffectuees > 0 && (
        <div className="flex flex-col gap-6">
          <div className="stagger-in grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard variant="tile" tone="green" label="Taux de présence" value={String(t.taux)} suffix="%" icon={Percent} footLabel="Séances effectuées" footValue={String(t.seancesEffectuees)} />
            <StatCard variant="tile" tone="orange" label="Absences non justifiées" value={String(t.absencesNonJustifiees)} icon={UserX} footLabel="Absences au total" footValue={String(t.absences)} />
            <StatCard variant="tile" tone="purple" label="Justificatifs en attente" value={String(t.justificatifsEnAttente)} icon={FileClock} footLabel="À traiter par la Scolarité" />
            <StatCard variant="tile" tone="blue" label="Présences enregistrées" value={String(t.presences)} icon={CalendarCheck} footLabel="Période" footValue={`${formatDateCourte(t.perimetre.du)} → ${formatDateCourte(t.perimetre.au)}`} />
          </div>

          <Card>
            <h2 className="mb-4 text-base font-semibold text-ink">Tendance hebdomadaire</h2>
            <div className="flex h-44 items-end gap-2">
              {t.tendance.map((s) => (
                <div key={s.semaine} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="tabular text-[11px] font-semibold text-ink">{s.taux}%</span>
                  <div className="flex h-32 w-full max-w-12 items-end rounded-lg bg-paper">
                    <div className={`w-full rounded-lg ${s.taux < 75 ? "bg-danger" : s.taux < 88 ? "bg-warning" : "bg-accent"}`} style={{ height: `${s.taux}%` }} />
                  </div>
                  <span className="tabular text-[10px] text-ink-muted">{formatDateCourte(s.semaine)}</span>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card>
              <h2 className="mb-4 text-base font-semibold text-ink">Par classe</h2>
              <ul className="flex flex-col gap-4">
                {t.parClasse.map((c) => (
                  <li key={c.id}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="font-medium text-ink">{c.nom}</span>
                      <span className="tabular text-ink-muted">
                        {c.taux}% · {c.absencesNonJustifiees} abs. NJ
                      </span>
                    </div>
                    <BarreProgression valeur={c.taux} ton={tonTaux(c.taux)} />
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-4 text-base font-semibold text-ink">Par UE</h2>
              <ul className="flex flex-col gap-4">
                {t.parUE.map((u) => (
                  <li key={u.id}>
                    <div className="mb-1.5 flex justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-ink">
                        {u.nom}
                      </span>
                      <span className="tabular text-ink-muted">{u.taux}%</span>
                    </div>
                    <BarreProgression valeur={u.taux} ton={tonTaux(u.taux)} />
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-4 text-base font-semibold text-ink">Absences non justifiées les plus nombreuses</h2>
              {t.topAbsences.length === 0 ? (
                <p className="text-sm text-ink-muted">Aucune absence non justifiée.</p>
              ) : (
                <ol className="flex flex-col divide-y divide-line">
                  {t.topAbsences.map((a, i) => (
                    <li key={a.etudiantId} className="flex items-center gap-3 py-2.5 text-sm">
                      <span className="tabular w-5 text-ink-muted">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        {espace === "scolarite" ? (
                          <Link href={`/scolarite/etudiants/${a.etudiantId}`} className="font-medium text-ink hover:text-accent">
                            {a.nom}
                          </Link>
                        ) : (
                          <p className="font-medium text-ink">{a.nom}</p>
                        )}
                        <p className="text-xs text-ink-muted">{a.classe}</p>
                      </div>
                      <span className="tabular font-semibold text-danger">{a.absencesNonJustifiees}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
