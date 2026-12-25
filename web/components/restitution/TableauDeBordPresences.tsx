"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, FileClock, Percent, SlidersHorizontal, UserX, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { BarreProgression, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Select } from "@/components/ui/Select";
import { CalendrierWidget } from "@/components/dashboard/CalendrierWidget";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import { periodeParDefaut } from "@/lib/client/periodes";
import type { TableauDeBord } from "@/lib/api-types";
import { ajouterJours, formatDateCourte } from "@/lib/dates";
import { FiltresPeriode } from "./FiltresPeriode";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ActionBandeau, BandeauAccueil, PastilleBandeau } from "@/components/dashboard/BandeauAccueil";
import { JaugeTaux } from "@/components/dashboard/JaugeTaux";
import { CarteAdoption } from "@/components/dashboard/CarteAdoption";
import { FenetreExport, type EtatExport } from "./FenetreExport";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { libelleUe, trierUes } from "@/lib/lmd";

/** Exports du tableau de bord : la synthèse (ou une seule de ses parties), ou le détail des présences. */
const ETATS_EXPORT_TABLEAU: EtatExport[] = [
  { valeur: "tableau-de-bord", libelle: "Tableau de bord", description: "Taux de présence et absences, en entier ou une seule partie (par classe, par cours…).", parties: true },
  { valeur: "presences", libelle: "Présences en détail", description: "Une ligne par étudiant et par séance : pour un cours, une classe, un enseignant ou une période." },
];

const tonTaux = (t: number) => (t < 75 ? "danger" : t < 88 ? "warning" : "accent");
/** Aplat de chaque barre selon le seuil (pas de dégradé : couleurs franches et douces). */
const degradeTaux = (t: number) => (t < 75 ? "#ef6a4c" : t < 88 ? "#f3a250" : "#0b7a47");

function Legende() {
  const elements: [number, string][] = [[90, "88 % et plus"], [80, "75 à 87 %"], [60, "Moins de 75 %"]];
  return (
    <ul className="flex flex-wrap gap-3 text-[11px] text-ink-muted">
      {elements.map(([t, l]) => (
        <li key={l} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: degradeTaux(t) }} />{l}</li>
      ))}
    </ul>
  );
}

/** Histogramme du taux de présence par semaine, avec un axe gradué de 0 à 100 % et des lignes de repère. */
function GraphiqueTendance({ tendance, choisie, onChoisir }: { tendance: TableauDeBord["tendance"]; choisie: string | null; onChoisir: (semaine: string | null) => void }) {
  const graduations = [100, 75, 50, 25, 0];
  // Sur un téléphone, une douzaine de semaines ne tient pas : le graphique défile horizontalement dans sa carte
  // au lieu d'élargir la page.
  return (
    // pt-9 : place pour la bulle de valeur au-dessus d'une barre à 100 % (le défilement horizontal rogne aussi en hauteur).
    <div className="scrollbar-fine -mx-1 overflow-x-auto px-1 pt-9">
      <div className="flex min-w-[520px] gap-3">
        <div className="flex h-48 flex-col justify-between pb-5 text-right">
          {graduations.map((g) => <span key={g} className="tabular -translate-y-1.5 text-[10px] text-ink-muted">{g}</span>)}
        </div>
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 flex h-[172px] flex-col justify-between" aria-hidden>
            {graduations.map((g) => <span key={g} className="border-t border-dashed border-line" />)}
          </div>
          <div className="relative flex h-48 items-end gap-2 sm:gap-3">
            {tendance.map((s, i) => (
              <button
                type="button"
                key={s.semaine}
                aria-pressed={choisie === s.semaine}
                aria-label={`Semaine du ${formatDateCourte(s.semaine)} : ${s.taux} %`}
                onClick={() => onChoisir(choisie === s.semaine ? null : s.semaine)}
                className={`group flex h-full flex-1 cursor-pointer flex-col items-center justify-end gap-1.5 rounded-t-xl transition-opacity duration-200 ${choisie && choisie !== s.semaine ? "opacity-40 hover:opacity-70" : ""}`}
              >
                <div className="relative flex h-[172px] w-full max-w-10 items-end">
                  <div
                    className={`barre-pousse relative w-full rounded-t-xl transition-[filter,transform] duration-200 group-hover:brightness-95 ${choisie === s.semaine ? "ring-2 ring-ink/30 ring-offset-2" : ""}`}
                    style={{ height: `${s.taux}%`, background: degradeTaux(s.taux), animationDelay: `${i * 70}ms` }}
                  >
                    {/* Bulle de valeur au survol */}
                    <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
                      {s.taux} %
                    </span>
                  </div>
                </div>
                <span className={`tabular whitespace-nowrap text-[10px] ${choisie === s.semaine ? "font-semibold text-ink" : "text-ink-muted"}`}>{formatDateCourte(s.semaine)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** CU22 - Tableau de bord des présences, en lecture seule, partagé Scolarité / Direction. */
export function TableauDeBordPresences({ espace }: { espace: "scolarite" | "direction" }) {
  const { referentiel } = useReferentiel();
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const filtresRef = useRef<HTMLDivElement>(null);
  const [classeId, setClasseId] = useState("");
  const [ueId, setUeId] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const defaut = referentiel ? periodeParDefaut(referentiel) : null;
  const du = periode?.du ?? defaut?.du ?? "";
  const au = periode?.au ?? defaut?.au ?? "";
  const query = new URLSearchParams({ du, au, ...(classeId && { classeId }), ...(ueId && { ueId }) });
  const { donnees: t, erreur, nature, recharger } = useDonnees<TableauDeBord>(referentiel ? `tableau-de-bord?${query}` : null);
  const classeChoisie = referentiel?.classes.find((c) => c.id === classeId);
  const ueChoisie = referentiel?.ues.find((u) => u.id === ueId);
  const nombreFiltresActifs = Number(Boolean(classeId)) + Number(Boolean(ueId)) + Number(Boolean(periode));
  // Zoom sur une semaine du graphique : lié aux filtres du moment, il s'annule dès qu'ils changent.
  const [zoom, setZoom] = useState<{ semaine: string; cle: string } | null>(null);
  const cle = query.toString();
  const semaine = zoom?.cle === cle ? zoom.semaine : null;
  const finSemaine = semaine ? ajouterJours(semaine, 6) : "";
  // Bornée à la période : la première et la dernière semaine peuvent être partielles.
  const duSemaine = semaine && semaine > du ? semaine : du;
  const auSemaine = finSemaine && finSemaine < au ? finSemaine : au;
  const querySemaine = new URLSearchParams({ ...Object.fromEntries(query), du: duSemaine, au: auSemaine });
  const { donnees: ts, chargement: chargementSemaine, erreur: erreurSemaine } = useDonnees<TableauDeBord>(semaine ? `tableau-de-bord?${querySemaine}` : null);
  // Données de la semaine seulement une fois arrivées pour CETTE semaine (useDonnees garde l'ancienne réponse
  // pendant un rechargement) ; d'ici là, on continue d'afficher la période.
  const semaineChargee = Boolean(semaine) && !chargementSemaine && !erreurSemaine && ts?.perimetre.du === duSemaine && ts.perimetre.au === auSemaine;
  // Pendant un chargement (ou après un échec), on garde les dernières données affichées - semaine précédente
  // ou période - pour ne pas repasser par la période entre deux semaines (et rejouer l'animation deux fois).
  const cible = semaine ? (semaineChargee ? ts : null) : t;
  const [affichee, setAffichee] = useState(cible);
  if (cible && cible !== affichee) setAffichee(cible);
  const vue = affichee ?? t;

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
          indicateurs={t ? <PastilleBandeau>{t.taux} % de présence sur la période</PastilleBandeau> : undefined}
          actions={
            espace === "scolarite" ? (
              <ActionBandeau href="/scolarite/justificatifs">Traiter les justificatifs</ActionBandeau>
            ) : (
              <ActionBandeau href="/direction/avancement">Retour à l&apos;avancement des programmes</ActionBandeau>
            )
          }
        />
        <CalendrierWidget className="calendrier-accueil" />
      </div>
      <PageHeader
        titre="Tableau de bord des présences"
        cas="CU21 · CU23"
        description={
          espace === "scolarite"
            ? "Suivi agrégé de l'assiduité pour le dossier administratif des étudiants."
            : "Tableau de bord de la division de la scolarité et des examens, ouvert ici en lecture seule : aucune donnée étudiant n'est modifiable."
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
                <div className="select-panel-enter absolute right-0 top-full z-30 mt-2 w-[min(92vw,430px)] rounded-2xl border border-border bg-surface p-4 shadow-xl sm:p-5">
                  <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">Périmètre du tableau</h2>
                      <p className="mt-0.5 text-xs text-ink-muted">{du ? `${formatDateCourte(du)} – ${formatDateCourte(au)}` : "Période"}{classeChoisie ? ` · ${classeChoisie.nom}` : ""}{ueChoisie ? ` · ${ueChoisie.code}` : ""}</p>
                    </div>
                    <button type="button" aria-label="Fermer les filtres" onClick={() => setFiltresOuverts(false)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"><X size={17} /></button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="pill" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))]} /></div>
                    <div className="min-w-0"><LibelleFiltre>Unité d’enseignement</LibelleFiltre><Select className="w-full" variant="pill" value={ueId} onChange={setUeId} options={[{ value: "", label: "Tous les ECUE" }, ...(referentiel ? trierUes(referentiel, referentiel.ues) : []).map((u) => ({ value: u.id, label: libelleUe(referentiel!, u) }))]} /></div>
                    {du && <div className="sm:col-span-2"><FiltresPeriode du={du} au={au} onChange={(d, a) => setPeriode({ du: d, au: a })} /></div>}
                  </div>
                </div>
              )}
            </div>
          </div>
        }
      />


      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={t !== null} onReessayer={recharger} />
      {!t && !erreur && <Chargement />}
      {t && t.seancesEffectuees === 0 && <EtatVide titre="Aucune séance effectuée sur ce périmètre" />}
      {t && t.seancesEffectuees > 0 && (
        <div className="flex flex-col gap-6">
          {semaine && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent-soft/50 px-4 py-2.5 text-sm text-accent">
              <span>Détail de la semaine du <strong>{formatDateCourte(duSemaine)}</strong> au <strong>{formatDateCourte(auSemaine)}</strong>{erreurSemaine ? <strong className="text-danger"> Impossible de charger cette semaine.</strong> : !semaineChargee && " (chargement…)"}</span>
              <button type="button" onClick={() => setZoom(null)} className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-surface px-3 py-1 text-xs font-medium hover:bg-paper">
                <X size={14} />Toute la période
              </button>
            </div>
          )}
          {/* La key change seulement quand de nouvelles données sont affichées : le bloc se remonte alors et rejoue
              ses animations d'entrée, sans disparaître pendant le chargement. */}
          <div key={vue ? `${vue.perimetre.du}_${vue.perimetre.au}` : "periode"} className="flex flex-col gap-6">
          {/* Tuiles stat + mini-calendrier alignés sur une même rangée, comme le reste de l'app le fait déjà
              pour les tuiles entre elles (stagger-in) - le calendrier est un widget de coin, pas une section. */}
          {vue && <div className="stagger-in grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard variant="tile" tone="green" label="Taux de présence" value={String(vue.taux)} suffix="%" icon={Percent} footLabel="Séances effectuées" footValue={String(vue.seancesEffectuees)} />
            <StatCard variant="tile" tone="orange" label="Absences non justifiées" value={String(vue.absencesNonJustifiees)} icon={UserX} footLabel="Absences au total" footValue={String(vue.absences)} />
            <StatCard variant="tile" tone="purple" label="Justificatifs en attente" value={String(vue.justificatifsEnAttente)} icon={FileClock} footLabel="À traiter par la Scolarité" />
            <StatCard variant="tile" tone="blue" label="Présences enregistrées" value={String(vue.presences)} icon={CalendarCheck} footLabel="Période" footValue={`${formatDateCourte(vue.perimetre.du)} → ${formatDateCourte(vue.perimetre.au)}`} />
          </div>}

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="min-w-0 xl:col-span-2">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h2>Tendance hebdomadaire</h2>
                <Legende />
              </div>
              <GraphiqueTendance tendance={t.tendance} choisie={semaine} onChoisir={(s) => setZoom(s ? { semaine: s, cle } : null)} />
            </Card>
            {vue && <Card className="flex flex-col items-center">
              <h2 className="self-start">Assiduité de la période</h2>
              <div className="flex flex-1 items-center">
                <JaugeTaux valeur={vue.taux} libelle={`${vue.presences} présences sur ${vue.presences + vue.absences} pointages`} />
              </div>
            </Card>}
          </div>

          {vue && <div className="grid items-start gap-6 lg:grid-cols-2 2xl:grid-cols-3">
            <Card>
              <h2 className="mb-4 text-base font-semibold text-ink">Par classe</h2>
              <ul className="flex flex-col gap-4">
                {vue.parClasse.map((c, i) => (
                  <li key={c.id}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span className="font-medium text-ink">{c.nom}</span>
                      <span className="tabular text-ink-muted">
                        {c.taux}% · {c.absencesNonJustifiees} abs. NJ
                      </span>
                    </div>
                    <BarreProgression valeur={c.taux} ton={tonTaux(c.taux)} delai={300 + i * 90} />
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-4 text-base font-semibold text-ink">Par ECUE</h2>
              <ul className="flex flex-col gap-4">
                {vue.parUE.map((u, i) => (
                  <li key={u.id}>
                    <div className="mb-1.5 flex justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-ink">
                        {u.nom}
                      </span>
                      <span className="tabular text-ink-muted">{u.taux}%</span>
                    </div>
                    <BarreProgression valeur={u.taux} ton={tonTaux(u.taux)} delai={300 + i * 90} />
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-4 text-base font-semibold text-ink">Absences non justifiées les plus nombreuses</h2>
              {vue.topAbsences.length === 0 ? (
                <p className="text-sm text-ink-muted">Aucune absence non justifiée.</p>
              ) : (
                <ol className="flex flex-col divide-y divide-line">
                  {vue.topAbsences.map((a, i) => (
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
          </div>}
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
