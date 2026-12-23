import { CheckCircle2, CircleDashed, CircleDot } from "lucide-react";
import type { ContenuProgression, ProgressionUE, StatutProgression } from "@/lib/api-types";
import { Card } from "@/components/ui/Card";
import { BarreProgression } from "@/components/ui/Kit";
import { formatDateCourte } from "@/lib/dates";
import { retardProgramme } from "@/lib/progression";

/** Un contenu notionnel est traité dès qu'une fiche signée de l'ECUE porte sa ligne « • titre ». */
const STATUT: Record<StatutProgression, { libelle: string; classe: string; icone: typeof CheckCircle2 }> = {
  termine: { libelle: "Traité", classe: "text-success", icone: CheckCircle2 },
  en_cours: { libelle: "En cours", classe: "text-accent", icone: CircleDot },
  non_commence: { libelle: "Non traité", classe: "text-ink-muted", icone: CircleDashed },
};

function LigneContenu({ contenu }: { contenu: ContenuProgression }) {
  const { libelle, classe, icone: Icone } = STATUT[contenu.traite ? "termine" : contenu.statut === "termine" ? "non_commence" : contenu.statut];
  return (
    <li className="flex flex-wrap items-start gap-3 py-3">
      <Icone size={18} className={`mt-0.5 shrink-0 ${classe}`} />
      <div className="min-w-[200px] flex-1">
        <p className="text-sm font-semibold text-ink">{contenu.titre}</p>
        {contenu.objectifPedagogique && <p className="text-xs text-ink-muted">{contenu.objectifPedagogique}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {contenu.fiches.map((f) => (
          <span key={f.id} title={`Fiche signée, ${f.classe}`} className="tabular rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink-muted">
            {formatDateCourte(f.date)}
          </span>
        ))}
        <span className={`text-xs font-semibold ${classe}`}>{libelle}</span>
      </div>
    </li>
  );
}

export function ResumeProgression({ progression }: { progression: ProgressionUE }) {
  const retard = retardProgramme(progression.taux, progression.tauxContenus);
  const indicateurs = [
    { libelle: "Séances effectuées", valeur: `${progression.seancesEffectuees}` },
    { libelle: "Heures signées", valeur: `${progression.heuresSignees} / ${progression.ue.volumeHoraire} h` },
    { libelle: "Contenus traités", valeur: `${progression.contenusTraites} / ${progression.contenusTotal} (${progression.tauxContenus} %)` },
    { libelle: "Fiches signées", valeur: `${progression.fichesSignees}` },
    { libelle: "Fiches en attente", valeur: `${progression.fichesEnAttente}` },
    { libelle: "Fiches contestées", valeur: `${progression.fichesContestees}` },
    { libelle: "Séances sans fiche", valeur: `${progression.seancesNonDocumentees}` },
  ];
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Avancement horaire</p>
          <p className="tabular font-display text-4xl font-medium text-ink">{progression.taux}%</p>
        </div>
        <p className="text-right text-xs text-ink-muted">Calculé sur les seules fiches de cours signées</p>
      </div>
      <BarreProgression valeur={progression.taux} ton={retard ? "warning" : "accent"} />
      {/* CU23, alternative 3 : le retard du programme est signalé, sans action automatique. */}
      {retard > 0 && (
        <p className="-mt-1 text-xs font-medium text-warning">
          Programme en retard de {retard} points : {progression.taux} % des heures sont faites pour {progression.tauxContenus} % des contenus notionnels traités.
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

/** Contenus notionnels de l'ECUE, dans l'ordre du programme, avec les fiches signées qui les ont traités. */
export function ArbreProgression({ progression }: { progression: ProgressionUE }) {
  const contenus = [...progression.contenus].sort((a, b) => a.ordre - b.ordre);
  const traites = contenus.filter((c) => c.traite).length;
  return (
    <Card>
      <h2 className="mb-1 text-base font-semibold text-ink">Contenus notionnels prévus / traités</h2>
      <p className="mb-2 text-xs text-ink-muted">
        {traites} sur {contenus.length} traité(s). Un contenu est traité dès qu&apos;une fiche signée le coche : rien n&apos;est saisi à la main.
      </p>
      {contenus.length === 0 ? (
        <p className="py-3 text-sm text-ink-muted">Aucun contenu notionnel n&apos;est encore défini pour cet ECUE.</p>
      ) : (
        <ul className="divide-y divide-line">
          {contenus.map((c) => (
            <LigneContenu key={c.id} contenu={c} />
          ))}
        </ul>
      )}
    </Card>
  );
}
