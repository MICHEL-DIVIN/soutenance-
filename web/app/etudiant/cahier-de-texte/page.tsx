"use client";

import { useState } from "react";
import { BookOpen, CalendarDays, CheckCircle2, Clock3, NotebookText, UserRound } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Select } from "@/components/ui/Select";
import { useDonnees } from "@/lib/client/api";
import type { CahierEntree } from "@/lib/api-types";
import { formatDate, formatDateLongue } from "@/lib/dates";

/** CU30 — Cahier de texte de la classe : seul le contenu signé par l'enseignant est diffusé. */
export default function PageCahierDeTexte() {
  const [ueId, setUeId] = useState("");
  const { donnees, erreur } = useDonnees<CahierEntree[]>(`cahier-de-texte${ueId ? `?ueId=${ueId}` : ""}`);
  const { donnees: toutes } = useDonnees<CahierEntree[]>("cahier-de-texte");
  const uesVues = [...new Map((toutes ?? []).map((e) => [e.seance.ue.id, e.seance.ue])).values()];
  const fichesValidees = toutes?.filter((e) => e.fiche !== null).length ?? 0;
  const sansFiche = toutes?.filter((e) => e.fiche === null).length ?? 0;

  return (
    <div>
      <PageHeader
        titre="Cahier de texte"
        cas="CU30"
        description="Le contenu réellement traité en cours, séance par séance, tel que validé par vos enseignants."
      />
      {toutes && (
        <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { label: "Séances", valeur: toutes.length, couleur: "text-ink" },
            { label: "Fiches validées", valeur: fichesValidees, couleur: "text-success" },
            { label: "Sans fiche", valeur: sansFiche, couleur: sansFiche > 0 ? "text-warning" : "text-ink-muted" },
          ].map((stat) => (
            <Card key={stat.label} className="rounded-lg border border-border p-3 shadow-none sm:px-4" style={{ boxShadow: "none" }}>
              <p className="text-[10px] font-medium text-ink-muted sm:text-xs">{stat.label}</p>
              <p className={`tabular mt-1 text-lg font-semibold ${stat.couleur}`}>{stat.valeur}</p>
            </Card>
          ))}
        </div>
      )}
      <section aria-label="Filtrer le cahier de texte" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
        <div>
          <p className="text-xs font-semibold text-ink">Contenu du cours</p>
          <p className="mt-0.5 text-[10px] text-ink-muted">Filtrez les séances par unité d’enseignement.</p>
        </div>
        <Select variant="pill" value={ueId} onChange={setUeId} options={[{ value: "", label: "Toutes les UE" }, ...uesVues.map((u) => ({ value: u.id, label: u.nom }))]} />
      </section>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EtatVide icone={<NotebookText size={20} />} titre="Aucune séance documentée" texte="Les fiches de cours signées par les enseignants apparaîtront ici." />}
      {donnees && donnees.length > 0 && <ol className="relative flex flex-col gap-3 border-l border-line pl-5 sm:pl-6">
        {(donnees ?? []).map(({ seance, fiche }) => (
          <li key={seance.id} className="relative min-w-0">
            <span className={`absolute -left-[26px] top-5 h-2.5 w-2.5 rounded-full ring-4 ring-paper sm:-left-[31px] ${fiche ? "bg-accent" : "bg-ink-muted/40"}`} />
            <Card className="flex flex-col gap-3 rounded-lg border border-border p-3 shadow-none sm:p-4" style={{ boxShadow: "none" }}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                    <BookOpen size={17} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-ink">{seance.ue.nom}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                      <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{formatDateLongue(seance.date)}</span>
                      <span className="inline-flex items-center gap-1"><Clock3 size={12} />{seance.heureDebut}–{seance.heureFin}</span>
                      <span className="inline-flex items-center gap-1"><UserRound size={12} />{seance.enseignant.nom}</span>
                    </div>
                  </div>
                </div>
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium ${fiche ? "bg-success-soft text-success" : "bg-paper text-ink-muted"}`}>
                  {fiche ? <><CheckCircle2 size={12} /> Fiche validée</> : "En attente de documentation"}
                </span>
              </div>
              {fiche ? (
                <>
                  <div className="rounded-md border border-line bg-paper/50 p-3">
                    {fiche.chapitres.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {fiche.chapitres.map((c) => (
                          <span key={c.id} className="rounded-sm border border-line bg-surface px-2 py-1 text-[10px] font-medium text-ink">{c.titre}</span>
                        ))}
                      </div>
                    )}
                    <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{fiche.contenuTraite}</p>
                    {fiche.remarques && <p className="mt-2 border-t border-line pt-2 text-xs text-ink-muted"><span className="font-medium text-ink">Remarques :</span> {fiche.remarques}</p>}
                  </div>
                  {fiche.dateSignature && <p className="text-[10px] text-ink-muted">Validée par l&apos;enseignant le {fiche.dateSignature}</p>}
                </>
              ) : (
                <p className="rounded-md border border-dashed border-line bg-paper/40 px-3 py-2.5 text-xs text-ink-muted">Séance non documentée : aucune fiche de cours n&apos;a été rédigée.</p>
              )}
            </Card>
          </li>
        ))}
      </ol>}
    </div>
  );
}
