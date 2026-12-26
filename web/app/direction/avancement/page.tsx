"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronDown, LayoutGrid, SlidersHorizontal, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TraceSignature } from "@/components/ui/BlocSignature";
import { ArbreProgression, ResumeProgression } from "@/components/suivi/ArbreProgression";
import { FenetreExport } from "@/components/restitution/FenetreExport";
import { AssistantAvancement, BoutonAssistant } from "@/components/suivi/AssistantAvancement";
import { BadgeSignature, BarreProgression, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { useDonnees, useReferentiel } from "@/lib/client/api";
import { periodeDe, periodeParDefaut } from "@/lib/client/periodes";
import type { FicheVue, LigneAvancement, ProgressionUE, SeanceVue } from "@/lib/api-types";
import { formatDateLongue } from "@/lib/dates";
import { retardProgramme } from "@/lib/progression";
import { niveauxTries } from "@/lib/lmd";
import { texteLibre } from "@/lib/fiche";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ErreurChargement } from "@/components/ui/EcranErreur";

type Detail = { progression: ProgressionUE; seances: { seance: SeanceVue; fiche: FicheVue | null }[] };

const retardDe = (l: LigneAvancement) => retardProgramme(l.taux, l.tauxContenus);

/** CU23 - Contrôler l'avancement des programmes à partir des fiches de cours signées. */
type GroupeClasse = { classe: LigneAvancement["classe"]; lignes: LigneAvancement[] };

/** Lignes regroupées par classe, classes dans l'ordre alphabétique, ECUE dans l'ordre reçu. */
function regrouperParClasse(lignes: LigneAvancement[]): GroupeClasse[] {
  const groupes = new Map<string, GroupeClasse>();
  for (const l of lignes) {
    const g = groupes.get(l.classe.id) ?? { classe: l.classe, lignes: [] };
    g.lignes.push(l);
    groupes.set(l.classe.id, g);
  }
  return [...groupes.values()].sort((a, b) => a.classe.nom.localeCompare(b.classe.nom, "fr"));
}

/** Une classe : résumé (avancement horaire global, contenus, alertes), puis ses ECUE ; le bloc se replie. */
function BlocClasse({ groupe, retardDe, onOuvrir }: { groupe: GroupeClasse; retardDe: (l: LigneAvancement) => number; onOuvrir: (l: LigneAvancement) => void }) {
  const [ouvert, setOuvert] = useState(true);
  const somme = (f: (l: LigneAvancement) => number) => groupe.lignes.reduce((t, l) => t + f(l), 0);
  const volume = somme((l) => l.ue.volumeHoraire);
  const heures = somme((l) => l.heuresSignees);
  const taux = volume > 0 ? Math.round(Math.min(100, (heures / volume) * 100)) : 0;
  const contenusTotal = somme((l) => l.contenusTotal);
  const contenusTraites = somme((l) => l.contenusTraites);
  const sansFiche = somme((l) => l.seancesNonDocumentees);
  const enAttente = somme((l) => l.fichesEnAttente);
  const contestees = somme((l) => l.fichesContestees);
  const enRetard = groupe.lignes.filter((l) => retardDe(l) > 0).length;
  const pastille = (n: number, libelle: string, ton: string) =>
    n > 0 && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ton}`}>{n} {libelle}</span>;

  return (
    <Card className="mb-4 overflow-hidden p-0">
      <div className="flex items-start gap-2 px-3 py-3 sm:items-center sm:px-5 sm:py-4">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl px-2 py-1 text-left hover:bg-paper/60">
        <div className="min-w-[200px] flex-1">
          <p className="text-base font-semibold text-ink">{groupe.classe.nom}</p>
          <p className="text-xs text-ink-muted">
            {groupe.lignes.length} ECUE · {heures} / {volume} h signées · {contenusTraites} / {contenusTotal} contenus traités
          </p>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-52">
          <BarreProgression valeur={taux} ton={enRetard ? "warning" : "accent"} />
          <span className="tabular w-10 text-right font-semibold text-ink">{taux}%</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pastille(enRetard, "ECUE en retard", "bg-warning-soft text-warning")}
          {pastille(sansFiche, sansFiche > 1 ? "séances sans fiche" : "séance sans fiche", "bg-danger-soft text-danger")}
          {pastille(enAttente, enAttente > 1 ? "fiches en attente" : "fiche en attente", "bg-warning-soft text-warning")}
          {pastille(contestees, contestees > 1 ? "contestées" : "contestée", "bg-danger-soft text-danger")}
        </div>
        <ChevronDown size={18} className={`shrink-0 text-ink-muted transition-transform ${ouvert ? "rotate-180" : ""}`} />
      </button>
      <BoutonAssistant question={`Où en est la classe ${groupe.classe.nom} ?`} />
      </div>
      {ouvert && (
        <div className="overflow-x-auto border-t border-line">
          <table className="data-table table-cartes w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-3 py-3 lg:px-5 font-medium">ECUE</th>
                <th className="px-2 py-3 font-medium">Avancement</th>
                <th className="px-2 py-3 text-right font-medium">Heures</th>
                <th className="px-2 py-3 text-right font-medium">Contenus non traités</th>
                <th className="px-2 py-3 text-right font-medium">Séances sans fiche</th>
                <th className="px-2 py-3 text-right font-medium">Fiches en attente</th>
                <th className="px-3 py-3 lg:px-5 text-right font-medium">Contestées</th>
              </tr>
            </thead>
            <tbody>
              {groupe.lignes.map((l) => (
                <tr key={`${l.classe.id}-${l.ue.id}`} onClick={() => onOuvrir(l)} className="cursor-pointer border-b border-line last:border-0">
                  <td className="px-3 py-3 lg:px-5 sm:min-w-[185px]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-ink">{l.ue.nom}</p>
                        <p className="text-xs text-ink-muted">{l.enseignant}</p>
                      </div>
                      <BoutonAssistant compact question={`Où en est ${l.ue.nom} en ${l.classe.nom} ?`} />
                    </div>
                  </td>
                  <td data-label="Avancement" className="cellule-bloc w-44 px-2 py-3">
                    <div className="flex items-center gap-2">
                      <BarreProgression valeur={l.taux} ton={retardDe(l) ? "warning" : "accent"} />
                      <span className="tabular w-10 text-right font-semibold text-ink">{l.taux}%</span>
                    </div>
                    {/* CU22, alternative : le retard est signalé, sans qu'aucune action n'en découle. */}
                    {retardDe(l) > 0 && (
                      <p className="mt-1 text-xs font-medium text-warning">
                        Programme en retard : {l.taux} % des heures faites, {l.tauxContenus} % des contenus traités
                      </p>
                    )}
                  </td>
                  <td data-label="Heures" className="tabular whitespace-nowrap px-2 py-3 text-right text-ink">
                    {l.heuresSignees} / {l.ue.volumeHoraire} h
                  </td>
                  <td data-label="Contenus non traités" className="tabular whitespace-nowrap px-2 py-3 text-right text-ink">
                    {l.contenusNonTraites} / {l.contenusTotal}
                  </td>
                  <td data-label="Séances sans fiche" className={`tabular px-2 py-3 text-right ${l.seancesNonDocumentees ? "font-semibold text-danger" : "text-ink-muted"}`}>{l.seancesNonDocumentees}</td>
                  <td data-label="Fiches en attente" className={`tabular px-2 py-3 text-right ${l.fichesEnAttente ? "font-semibold text-warning" : "text-ink-muted"}`}>{l.fichesEnAttente}</td>
                  <td data-label="Contestées" className={`tabular px-3 py-3 lg:px-5 text-right ${l.fichesContestees ? "font-semibold text-danger" : "text-ink-muted"}`}>{l.fichesContestees}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export default function PageAvancement() {
  const { referentiel } = useReferentiel();
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const filtresRef = useRef<HTMLDivElement>(null);
  const [parcoursId, setParcoursId] = useState("");
  const [classeId, setClasseId] = useState("");
  const [niveau, setNiveau] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const [ouverte, setOuverte] = useState<LigneAvancement | null>(null);
  // L'avancement d'un programme se lit sur l'année : l'année en cours par défaut, sinon la période de suivi habituelle.
  const annee = referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId);
  const defaut = referentiel ? (annee ? periodeDe(annee, referentiel.aujourdhui) : periodeParDefaut(referentiel)) : null;
  const du = periode?.du ?? defaut?.du ?? "";
  const au = periode?.au ?? defaut?.au ?? "";
  const query = new URLSearchParams({ du, au, ...(classeId && { classeId }) });
  const { donnees: lignesServeur, erreur, nature, recharger } = useDonnees<LigneAvancement[]>(referentiel ? `avancement?${query}` : null);
  // Parcours et niveau se filtrent ici, d'après la classe de chaque ligne : l'API ne connaît que la classe.
  const classeParId = new Map((referentiel?.classes ?? []).map((c) => [c.id, c]));
  const lignes = lignesServeur?.filter((l) => {
    const c = classeParId.get(l.classe.id);
    return (!niveau || c?.niveauId === niveau) && (!parcoursId || c?.parcoursId === parcoursId);
  });
  const { donnees: detail } = useDonnees<Detail>(ouverte ? `avancement/detail?ueId=${ouverte.ue.id}&classeId=${ouverte.classe.id}&du=${du}&au=${au}` : null);
  const parcoursChoisi = referentiel?.parcours.find((p) => p.id === parcoursId);
  const classeChoisie = referentiel?.classes.find((c) => c.id === classeId);
  const nombreFiltresActifs = Number(Boolean(parcoursId)) + Number(Boolean(niveau)) + Number(Boolean(classeId)) + Number(Boolean(periode));
  const niveaux = referentiel ? niveauxTries(referentiel).filter((n) => referentiel.classes.some((c) => c.niveauId === n.id)) : [];
  const niveauChoisi = niveaux.find((n) => n.id === niveau);
  const parcoursProposes = (referentiel?.parcours ?? []).filter((p) => (referentiel?.classes ?? []).some((c) => c.parcoursId === p.id)).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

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
        cas="CU22 · CU23 · CU24"
        description="Contenus notionnels prévus au programme confrontés aux fiches de cours signées. Les fiches en attente ou contestées sont comptées à part : seul le contenu validé fait foi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AssistantAvancement />
            {/* CU21 appartient à la scolarité : la division des affaires pédagogiques le consulte en lecture seule. */}
            <Link href="/direction/tableau-de-bord" className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium text-ink transition hover:bg-paper">
              <LayoutGrid size={15} />
              <span>Voir les présences</span>
            </Link>
            <div ref={filtresRef} className="relative">
              <button type="button" aria-expanded={filtresOuverts} onClick={() => setFiltresOuverts((ouvert) => !ouvert)} className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${filtresOuverts ? "border-accent/40 bg-accent-soft/50 text-accent" : "border-border bg-surface text-ink hover:bg-paper"}`}>
                <SlidersHorizontal size={15} /><span>Filtres</span>
                {nombreFiltresActifs > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white">{nombreFiltresActifs}</span>}
              </button>
              {filtresOuverts && (
                <div className="select-panel-enter absolute right-0 top-full z-30 mt-2 w-[min(92vw,430px)] rounded-2xl border border-border bg-surface p-4 shadow-xl sm:p-5">
                  <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-ink">Périmètre de l’avancement</h2>
                      <p className="mt-0.5 text-xs text-ink-muted">{du ? `${formatDateLongue(du)} – ${formatDateLongue(au)}` : "Période"}{parcoursChoisi ? ` · ${parcoursChoisi.nom}` : ""}{niveauChoisi && !classeChoisie ? ` · ${niveauChoisi.libelle}` : ""}{classeChoisie ? ` · ${classeChoisie.nom}` : ""}</p>
                    </div>
                    <button type="button" aria-label="Fermer les filtres" onClick={() => setFiltresOuverts(false)} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"><X size={17} /></button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="min-w-0"><LibelleFiltre>Parcours</LibelleFiltre><Select className="w-full" variant="pill" value={parcoursId} onChange={(id) => { setParcoursId(id); setClasseId(""); }} options={[{ value: "", label: "Tous les parcours" }, ...parcoursProposes.map((p) => ({ value: p.id, label: p.nom }))]} /></div>
                    <div className="min-w-0"><LibelleFiltre>Niveau</LibelleFiltre><Select className="w-full" variant="pill" value={niveau} onChange={(n) => { setNiveau(n); setClasseId(""); }} options={[{ value: "", label: "Tous les niveaux" }, ...niveaux.map((n) => ({ value: n.id, label: n.libelle }))]} /></div>
                    <div className="min-w-0 sm:col-span-2"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="pill" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).filter((c) => (!parcoursId || c.parcoursId === parcoursId) && (!niveau || c.niveauId === niveau)).sort((a, b) => a.nom.localeCompare(b.nom)).map((c) => ({ value: c.id, label: c.nom }))]} /></div>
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
              fixes={{ parcoursId }}
            />
          </div>
        }
      />

      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={lignesServeur !== null} onReessayer={recharger} accueil="/direction" />
      {!lignes && !erreur && <Chargement />}
      {lignes && lignes.length === 0 && <EtatVide icone={<BarChart3 size={20} />} titre="Aucun ECUE planifié sur ce périmètre" />}
      {lignes && lignes.length > 0 &&
        // Un bloc par classe : son résumé en tête, puis le tableau de ses ECUE.
        regrouperParClasse(lignes).map((groupe) => <BlocClasse key={groupe.classe.id} groupe={groupe} retardDe={retardDe} onOuvrir={setOuverte} />)}

      <Modal open={ouverte !== null} onClose={() => setOuverte(null)} width="max-w-5xl" title={ouverte ? ouverte.ue.nom : ""} description={ouverte ? `${ouverte.classe.nom} · ${ouverte.enseignant}` : undefined}>
        {!detail ? (
          <Chargement />
        ) : (
          <div className="flex flex-col gap-5">
            {ouverte && (
              <div className="flex justify-end">
                <BoutonAssistant avant={() => setOuverte(null)} question={`Où en est ${ouverte.ue.nom} en ${ouverte.classe.nom} ?`} />
              </div>
            )}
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
                          <p className="text-ink">{fiche.contenus.map((c) => c.titre).join(" · ")}</p>
                          <p className="whitespace-pre-line text-xs text-ink-muted">{fiche.texteLibre ?? texteLibre(fiche.contenuTraite)}</p>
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
