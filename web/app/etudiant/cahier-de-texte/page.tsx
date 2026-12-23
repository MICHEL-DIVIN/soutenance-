"use client";

import { useState } from "react";
import { BookOpen, NotebookText } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { Select } from "@/components/ui/Select";
import { useDonnees } from "@/lib/client/api";
import type { CahierEntree } from "@/lib/api-types";
import { texteLibre } from "@/lib/fiche";
import { formatDate, formatDateLongue } from "@/lib/dates";
import { ErreurChargement } from "@/components/ui/EcranErreur";

/** CU6 - Cahier de texte de la classe : seul le contenu signé par l'enseignant est diffusé. */
export default function PageCahierDeTexte() {
  const [ueId, setUeId] = useState("");
  const { donnees, erreur, nature, recharger } = useDonnees<CahierEntree[]>(`cahier-de-texte${ueId ? `?ueId=${ueId}` : ""}`);
  const { donnees: toutes } = useDonnees<CahierEntree[]>("cahier-de-texte");
  const uesVues = [...new Map((toutes ?? []).map((e) => [e.seance.ue.id, e.seance.ue])).values()];

  return (
    <div>
      <PageHeader
        titre="Cahier de texte"
        cas="CU6"
        description="Le contenu réellement traité en cours, séance par séance, tel que validé par vos enseignants."
        actions={
          <Select variant="pill" value={ueId} onChange={setUeId} options={[{ value: "", label: "Tous les ECUE" }, ...uesVues.map((u) => ({ value: u.id, label: u.nom }))]} />
        }
      />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/etudiant" />
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EtatVide icone={<NotebookText size={20} />} titre="Aucune séance documentée" texte="Les fiches de cours signées par les enseignants apparaîtront ici." />}
      <ol className="relative flex flex-col gap-4 border-l border-line pl-6">
        {(donnees ?? []).map(({ seance, fiche }) => (
          <li key={seance.id} className="relative">
            <span className={`absolute -left-[31px] top-5 h-3 w-3 rounded-full ring-4 ring-paper ${fiche ? "bg-accent" : "bg-ink-muted/40"}`} />
            <Card className="flex flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-ink">
                  {seance.ue.nom}
                </p>
                <p className="text-sm text-ink-muted">
                  {formatDateLongue(seance.date)}, {seance.heureDebut}–{seance.heureFin} · {seance.enseignant.nom}
                </p>
              </div>
              {fiche ? (
                <>
                  <p className="flex flex-wrap gap-1.5">
                    {fiche.contenus.map((c) => (
                      <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
                        <BookOpen size={12} /> {c.titre}
                      </span>
                    ))}
                  </p>
                  <p className="whitespace-pre-line text-sm text-ink">{fiche.texteLibre ?? texteLibre(fiche.contenuTraite)}</p>
                  {fiche.remarques && <p className="text-xs text-ink-muted">Remarques : {fiche.remarques}</p>}
                  {fiche.dateSignature && <p className="text-xs text-ink-muted">Validée par l&apos;enseignant le {formatDate(fiche.dateSignature)}</p>}
                </>
              ) : (
                <p className="text-sm italic text-ink-muted">Séance non documentée : aucune fiche de cours n&apos;a été rédigée.</p>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}
