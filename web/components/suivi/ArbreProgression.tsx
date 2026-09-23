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
            <span key={f.id} title={`Fiche signée — ${f.classe}`} className="tabular rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink-muted">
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
    <Card className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Avancement du programme</p>
          <p className="tabular font-display text-4xl font-medium text-ink">{progression.taux}%</p>
        </div>
        <p className="text-right text-xs text-ink-muted">Calculé sur les seules fiches de cours signées</p>
      </div>
      <BarreProgression valeur={progression.taux} ton={retard ? "warning" : "accent"} />
      {/* CU33, alternative 3 : le retard du programme est signalé, sans action automatique. */}
      {retard > 0 && (
        <p className="-mt-1 text-xs font-medium text-warning">
          Programme en retard de {retard} points : {progression.heuresEffectuees} h sur {progression.ue.volumeHoraire} h ont été consommées pour {progression.taux} % du programme traité.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
        {indicateurs.map((i) => (
          <div key={i.libelle}>
            <dt className="text-xs text-ink-muted">{i.libelle}</dt>
            <dd className="tabular text-sm font-semibold text-ink">{i.valeur}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function ArbreProgression({ progression }: { progression: ProgressionUE }) {
  return (
    <Card>
      <h2 className="mb-1 text-base font-semibold text-ink">Chapitres prévus / traités</h2>
      <p className="mb-2 text-xs text-ink-muted">Le statut de chaque chapitre est dérivé des fiches signées qui le référencent, jamais saisi.</p>
      <ul className="divide-y divide-line">
        {progression.chapitres.map((c) => (
          <Chapitre key={c.id} chapitre={c} niveau={0} />
        ))}
      </ul>
    </Card>
  );
}
