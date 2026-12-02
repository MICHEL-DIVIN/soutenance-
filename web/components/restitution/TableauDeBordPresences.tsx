"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, FileClock, Percent, SlidersHorizontal, UserX, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Alerte, BarreProgression, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Select } from "@/components/ui/Select";
import { CalendrierWidget } from "@/components/dashboard/CalendrierWidget";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import type { TableauDeBord } from "@/lib/api-types";
import { formatDateCourte } from "@/lib/dates";
import { FiltresPeriode } from "./FiltresPeriode";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ActionBandeau, BandeauAccueil, PastilleBandeau } from "@/components/dashboard/BandeauAccueil";
import { JaugeTaux } from "@/components/dashboard/JaugeTaux";
import { CarteAdoption } from "@/components/dashboard/CarteAdoption";
import { FenetreExport, type EtatExport } from "./FenetreExport";

/** Exports du tableau de bord : la synthèse (ou une seule de ses parties), ou le détail des présences. */
const ETATS_EXPORT_TABLEAU: EtatExport[] = [
  { valeur: "tableau-de-bord", libelle: "Tableau de bord", description: "Taux de présence et absences, en entier ou une seule partie (par classe, par cours…).", parties: true },
  { valeur: "presences", libelle: "Présences en détail", description: "Une ligne par étudiant et par séance : pour un cours, une classe, un enseignant ou une période." },
];

const tonTaux = (t: number) => (t < 75 ? "danger" : t < 88 ? "warning" : "accent");
const classeBadgeTaux = (t: number) =>
  ({
    accent: "bg-accent-soft text-accent",
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-danger",
  })[tonTaux(t)];

/** CU22 — Tableau de bord des présences, en lecture seule, partagé Scolarité / Direction. */
export function TableauDeBordPresences({ espace }: { espace: "scolarite" | "direction" }) {
  const { referentiel } = useReferentiel();
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const filtresRef = useRef<HTMLDivElement>(null);
  const [classeId, setClasseId] = useState("");
  const [ueId, setUeId] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const semestre = referentiel?.semestres.find((s) => s.id === referentiel.semestreCourantId);
  const du = periode?.du ?? semestre?.dateDebut ?? "";
  const au = periode?.au ?? referentiel?.aujourdhui ?? "";
  const query = new URLSearchParams({ du, au, ...(classeId && { classeId }), ...(ueId && { ueId }) });
  const { donnees: t, erreur } = useDonnees<TableauDeBord>(referentiel ? `tableau-de-bord?${query}` : null);
  const classeChoisie = referentiel?.classes.find((c) => c.id === classeId);
  const ueChoisie = referentiel?.ues.find((u) => u.id === ueId);
  const nombreFiltresActifs = Number(Boolean(classeId)) + Number(Boolean(ueId)) + Number(Boolean(periode));
  const tendance = t?.tendance ?? [];
  const pointsTendance = tendance.map((semaine, index) => ({
    ...semaine,
    x: tendance.length === 1 ? 500 : 15 + (index / (tendance.length - 1)) * 970,
    y: 200 - Math.min(100, Math.max(0, semaine.taux)) * 2,
  }));
  const cheminTendance = pointsTendance.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const aireTendance =
    pointsTendance.length > 1
      ? `${cheminTendance} L ${pointsTendance[pointsTendance.length - 1].x} 200 L ${pointsTendance[0].x} 200 Z`
      : "";
  const tauxMoyen = tendance.length
    ? Math.round(tendance.reduce((total, semaine) => total + semaine.taux, 0) / tendance.length)
    : null;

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
      {/* Bandeau et calendrier sur une même rangée, à la même hauteur ; le calendrier passe dessous sur un écran
          étroit. */}
      <div className="rangee-accueil mb-6">
        <BandeauAccueil
          className="h-full"
          indicateurs={t ? <PastilleBandeau><Percent size={15} /> {t.taux} % de présence sur la période</PastilleBandeau> : undefined}
          actions={
            espace === "scolarite" ? (
              <ActionBandeau href="/scolarite/justificatifs"><FileClock size={16} /> Traiter les justificatifs</ActionBandeau>
            ) : (
              <ActionBandeau href="/direction/avancement"><CalendarCheck size={16} /> Avancement des programmes</ActionBandeau>
            )
          }
        />
        <CalendrierWidget className="calendrier-accueil" />
      </div>
      <PageHeader
        titre="Tableau de bord des présences"
        cas="CU22 · CU29"
        description={
          espace === "scolarite"
            ? "Suivi agrégé de l'assiduité pour le dossier administratif des étudiants."
            : "Indicateurs d'assiduité pour le pilotage pédagogique — consultation seule, aucune donnée étudiant n'est modifiable ici."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <FenetreExport
              etats={ETATS_EXPORT_TABLEAU}
              filtres={["classe", "ue", "enseignant", "periode"]}
              initial={{ classeId, ueId, du, au }}
            />
            <div ref={filtresRef} className="relative">
              <button type="button" aria-expanded={filtresOuverts} onClick={() => setFiltresOuverts((ouvert) => !ouvert)} className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${filtresOuverts ? "border-accent/40 bg-accent-soft/50 text-accent" : "border-border bg-surface text-ink hover:bg-paper"}`}>
                <SlidersHorizontal size={15} /><span>Filtres</span>
                {nombreFiltresActifs > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">{nombreFiltresActifs}</span>}
              </button>
              {filtresOuverts && (
                <div className="select-panel-enter absolute right-0 top-full z-30 mt-2 w-[min(92vw,430px)] rounded-md border border-border bg-surface p-4 shadow-xl sm:p-5">
                  <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">Périmètre du tableau</h2>
                      <p className="mt-0.5 text-xs text-ink-muted">{du ? `${formatDateCourte(du)} – ${formatDateCourte(au)}` : "Période"}{classeChoisie ? ` · ${classeChoisie.nom}` : ""}{ueChoisie ? ` · ${ueChoisie.code}` : ""}</p>
                    </div>
                    <button type="button" aria-label="Fermer les filtres" onClick={() => setFiltresOuverts(false)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"><X size={17} /></button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="filter" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))]} /></div>
                    <div className="min-w-0"><LibelleFiltre>Unité d’enseignement</LibelleFiltre><Select className="w-full" variant="filter" value={ueId} onChange={setUeId} options={[{ value: "", label: "Toutes les UE" }, ...(referentiel?.ues ?? []).map((u) => ({ value: u.id, label: u.nom }))]} /></div>
                    {du && <div className="sm:col-span-2"><FiltresPeriode du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} /></div>}
                  </div>
                </div>
              )}
            </div>
          </div>
        }
      />


      {erreur && <Alerte>{erreur}</Alerte>}
      {!t && !erreur && <Chargement />}
      {t && t.seancesEffectuees === 0 && <EtatVide titre="Aucune séance effectuée sur ce périmètre" />}
      {t && t.seancesEffectuees > 0 && (
        <div className="flex flex-col gap-6">
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_296px]">
            <div className="flex min-w-0 flex-col gap-4">
              <div className="stagger-in grid grid-cols-2 gap-4 xl:grid-cols-4">
                <StatCard variant="tile" tone="green" label="Taux de présence" value={String(t.taux)} suffix="%" icon={Percent} footLabel="Séances effectuées" footValue={String(t.seancesEffectuees)} />
                <StatCard variant="tile" tone="orange" label="Absences non justifiées" value={String(t.absencesNonJustifiees)} icon={UserX} footLabel="Absences au total" footValue={String(t.absences)} />
                <StatCard variant="tile" tone="purple" label="Justificatifs en attente" value={String(t.justificatifsEnAttente)} icon={FileClock} footLabel="À traiter par la Scolarité" />
                <StatCard variant="tile" tone="blue" label="Présences enregistrées" value={String(t.presences)} icon={CalendarCheck} footLabel="Période" footValue={`${formatDateCourte(t.perimetre.du)} → ${formatDateCourte(t.perimetre.au)}`} />
              </div>
              <Card className="rounded-md border border-border" style={{ boxShadow: "none" }}>
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-ink">Tendance hebdomadaire</h2>
                    <p className="mt-1 text-xs text-ink-muted">Évolution du taux de présence</p>
                  </div>
                  {tauxMoyen !== null && (
                    <span className="shrink-0 rounded-md bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
                      Moyenne : {tauxMoyen}%
                    </span>
                  )}
                </div>
                {pointsTendance.length === 0 ? (
                  <p className="py-8 text-center text-sm text-ink-muted">Aucune tendance disponible.</p>
                ) : (
                  <div className="grid grid-cols-[36px_minmax(0,1fr)] gap-x-3">
                    <div aria-hidden="true" className="flex h-44 flex-col justify-between pb-5 text-[10px] text-ink-muted">
                      {[100, 75, 50, 25, 0].map((niveau) => (
                        <span key={niveau} className="tabular">
                          {niveau}%
                        </span>
                      ))}
                    </div>
                    <div className="min-w-0">
                      <svg
                        role="img"
                        aria-label="Taux de présence par semaine"
                        viewBox="0 0 1000 200"
                        preserveAspectRatio="none"
                        className="h-44 w-full overflow-visible"
                      >
                        {[0, 50, 100, 150, 200].map((y) => (
                          <line
                            key={y}
                            x1="0"
                            x2="1000"
                            y1={y}
                            y2={y}
                            stroke="var(--color-line)"
                            strokeDasharray={y === 200 ? undefined : "4 6"}
                          />
                        ))}
                        {aireTendance && <path d={aireTendance} fill="var(--color-accent)" fillOpacity="0.08" />}
                        {pointsTendance.length > 1 && (
                          <path
                            d={cheminTendance}
                            fill="none"
                            stroke="var(--color-accent)"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="3"
                          />
                        )}
                        {pointsTendance.map((point) => (
                          <circle
                            key={point.semaine}
                            cx={point.x}
                            cy={point.y}
                            r="4"
                            fill="white"
                            stroke="var(--color-accent)"
                            strokeWidth="2.5"
                          >
                            <title>{`${formatDateCourte(point.semaine)} : ${point.taux}%`}</title>
                          </circle>
                        ))}
                      </svg>
                      <div
                        className="mt-2 grid text-[10px] text-ink-muted"
                        style={{ gridTemplateColumns: `repeat(${tendance.length}, minmax(0, 1fr))` }}
                      >
                        {tendance.map((semaine, index) => (
                          <span
                            key={semaine.semaine}
                            className={`tabular truncate ${index === 0 ? "text-left" : index === tendance.length - 1 ? "text-right" : "text-center"}`}
                          >
                            {index === 0 || index === tendance.length - 1 || index % 2 === 0
                              ? formatDateCourte(semaine.semaine)
                              : ""}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            </div>
            <CalendrierWidget />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="rounded-md border border-border" style={{ boxShadow: "none" }}>
              <div className="mb-4">
                <h2 className="text-base font-semibold text-ink">Présence par classe</h2>
                <p className="mt-1 text-xs text-ink-muted">Taux de présence et absences non justifiées</p>
              </div>
              <ul className="flex flex-col gap-3">
                {t.parClasse.map((c) => {
                  const ton = tonTaux(c.taux);
                  return (
                    <li key={c.id} className="rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-semibold text-ink">{c.nom}</span>
                        <span className={`tabular shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${classeBadgeTaux(c.taux)}`}>
                          {c.taux}%
                        </span>
                      </div>
                      <div className="mt-3">
                        <BarreProgression valeur={c.taux} ton={ton} />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                        <span className="text-ink-muted">Absences non justifiées</span>
                        <span className={`tabular font-semibold ${c.absencesNonJustifiees > 0 ? "text-danger" : "text-ink"}`}>
                          {c.absencesNonJustifiees}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <Card className="rounded-md border border-border" style={{ boxShadow: "none" }}>
              <div className="mb-4">
                <h2 className="text-base font-semibold text-ink">Par UE</h2>
                <p className="mt-1 text-xs text-ink-muted">Taux de présence par unité d’enseignement</p>
              </div>
              <ul className="flex flex-col gap-3">
                {t.parUE.map((u) => {
                  const ton = tonTaux(u.taux);
                  return (
                    <li key={u.id} className="rounded-md border border-border p-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-semibold text-ink">{u.nom}</span>
                        <span className={`tabular shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${classeBadgeTaux(u.taux)}`}>
                          {u.taux}%
                        </span>
                      </div>
                      <div className="mt-3">
                        <BarreProgression valeur={u.taux} ton={ton} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <Card className="rounded-md border border-border" style={{ boxShadow: "none" }}>
              <div className="mb-4">
                <h2 className="text-base font-semibold text-ink">Absences non justifiées</h2>
                <p className="mt-1 text-xs text-ink-muted">Étudiants les plus concernés</p>
              </div>
              {t.topAbsences.length === 0 ? (
                <p className="text-sm text-ink-muted">Aucune absence non justifiée.</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {t.topAbsences.map((a, i) => (
                    <li key={a.etudiantId} className="flex items-center gap-3 rounded-md border border-border p-3 text-sm">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-paper tabular text-xs font-semibold text-ink-muted">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0 flex-1">
                        {espace === "scolarite" ? (
                          <Link href={`/scolarite/etudiants/${a.etudiantId}`} className="block truncate font-semibold text-ink hover:text-accent">
                            {a.nom}
                          </Link>
                        ) : (
                          <p className="truncate font-semibold text-ink">{a.nom}</p>
                        )}
                        <p className="mt-0.5 truncate text-xs text-ink-muted">{a.classe}</p>
                      </div>
                      <span className="tabular shrink-0 rounded-md bg-danger-soft px-2 py-1 text-xs font-semibold text-danger">
                        {a.absencesNonJustifiees} abs.
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>
        </div>
      )}
      {/* Mise en service : la Scolarité suit l'adoption de l'application, classe par classe. */}
      {espace === "scolarite" && (
        <div className="mt-6">
          <CarteAdoption />
        </div>
      )}
    </div>
  );
}
