import { CheckCircle2, CircleDashed, CircleDot } from "lucide-react";
import type { ChapitreProgression, ProgressionUE, StatutProgression } from "@/lib/api-types";
import { Card } from "@/components/ui/Card";
import { BarreProgression } from "@/components/ui/Kit";
import { formatDateCourte } from "@/lib/dates";
import { retardProgramme } from "@/lib/progression";

const STATUT: Record<StatutProgression, { libelle: string; classe: string; icone: typeof CheckCircle2 }> = {
  termine: { libelle: "Terminé", classe: "text-success", icone: CheckCircle2 },
  en_cours: { libelle: "En cours", classe: "text-accent", icone: CircleDot },
  non_commence: { libelle: "Non commencé", classe: "text-ink-muted", icone: CircleDashed },
};

function Chapitre({ chapitre, niveau }: { chapitre: ChapitreProgression; niveau: number }) {
  const { libelle, classe, icone: Icone } = STATUT[chapitre.statut];
  return (
    <li>
      <div className="flex flex-wrap items-start gap-3 py-3" style={{ paddingLeft: niveau * 28 }}>
        <Icone size={18} className={`mt-0.5 shrink-0 ${classe}`} />
        <div className="min-w-[200px] flex-1">
          <p className={`text-sm ${niveau === 0 ? "font-semibold" : "font-medium"} text-ink`}>{chapitre.titre}</p>
          {chapitre.objectifPedagogique && <p className="text-xs text-ink-muted">{chapitre.objectifPedagogique}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {chapitre.fiches.map((f) => (
            <span key={f.id} title={`Fiche signée — ${f.classe}`} className="tabular rounded-sm bg-paper px-2 py-0.5 text-[11px] text-ink-muted">
              {formatDateCourte(f.date)}
            </span>
          ))}
          <span className={`text-xs font-semibold ${classe}`}>{libelle}</span>
        </div>
      </div>
      {chapitre.sousChapitres.length > 0 && (
        <ul className="border-l border-dashed border-line" style={{ marginLeft: niveau * 28 + 8 }}>
          {chapitre.sousChapitres.map((s) => (
            <Chapitre key={s.id} chapitre={s} niveau={0} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function ResumeProgression({ progression }: { progression: ProgressionUE }) {
  const retard = retardProgramme(progression.taux, progression.heuresEffectuees, progression.ue.volumeHoraire);
  const indicateurs = [
    { libelle: "Séances effectuées", valeur: `${progression.seancesEffectuees}` },
    { libelle: "Heures réalisées", valeur: `${progression.heuresEffectuees} / ${progression.ue.volumeHoraire} h` },
    { libelle: "Fiches signées", valeur: `${progression.fichesSignees}` },
    { libelle: "Fiches en attente", valeur: `${progression.fichesEnAttente}` },
    { libelle: "Fiches contestées", valeur: `${progression.fichesContestees}` },
    { libelle: "Séances sans fiche", valeur: `${progression.seancesNonDocumentees}` },
  ];
  return (
    <Card className="rounded-md border border-border p-5 shadow-none" style={{ boxShadow: "none" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Avancement</p>
          <p className="tabular mt-1 font-display text-5xl font-medium leading-none text-ink">
            {progression.taux}<span className="text-2xl">%</span>
          </p>
        </div>
        <span className="rounded-sm border border-border bg-paper px-2 py-1 text-[10px] leading-4 text-ink-muted">
          Fiches signées uniquement
        </span>
      </div>
      <div className="mt-4">
        <BarreProgression valeur={progression.taux} ton={retard ? "warning" : "accent"} />
      </div>
      {retard > 0 && (
        <p className="mt-3 rounded-sm bg-warning-soft px-3 py-2 text-xs leading-5 text-warning">
          Programme en retard de {retard} points : {progression.heuresEffectuees} h sur {progression.ue.volumeHoraire} h ont été consommées pour {progression.taux} % du programme traité.
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-2">
        {indicateurs.map((i) => (
          <div key={i.libelle} className="min-w-0 rounded-sm border border-line px-3 py-2.5">
            <dt className="text-[11px] leading-4 text-ink-muted">{i.libelle}</dt>
            <dd className="tabular mt-1 truncate text-sm font-semibold text-ink">{i.valeur}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function ArbreProgression({ progression }: { progression: ProgressionUE }) {
  return (
    <Card className="rounded-md border border-border p-5 shadow-none" style={{ boxShadow: "none" }}>
      <div className="mb-3 border-b border-line pb-3">
        <h2 className="text-base font-semibold text-ink">Programme détaillé</h2>
        <p className="mt-1 text-xs leading-5 text-ink-muted">Le statut des chapitres est calculé à partir des fiches signées.</p>
      </div>
      {progression.chapitres.length > 0 ? (
        <ul className="divide-y divide-line">
          {progression.chapitres.map((c) => (
            <Chapitre key={c.id} chapitre={c} niveau={0} />
          ))}
        </ul>
      ) : (
        <p className="py-8 text-center text-sm text-ink-muted">Aucun chapitre n’est référencé pour cette unité.</p>
      )}
    </Card>
  );
}
