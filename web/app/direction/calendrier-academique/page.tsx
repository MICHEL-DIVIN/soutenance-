"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, CalendarOff, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { LIBELLE_TYPE_EVENEMENT, TYPES_EVENEMENT_ACADEMIQUE, TYPES_SUSPENDANT_COURS, type TypeEvenementAcademique } from "@/lib/domain";
import { formatDateCourte, formatDateLongue } from "@/lib/dates";

const TONE_TYPE: Record<TypeEvenementAcademique, BadgeTone> = {
  conge: "info",
  session_examens: "warning",
  session_rattrapage: "danger",
  soutenances: "accent",
  conseil_pedagogique: "neutral",
  concours_entree: "success",
  resultats: "info",
  autre: "neutral",
};

type Form = { anneeId: string; type: TypeEvenementAcademique; libelle: string; dateDebut: string; dateFin: string; semestresConcernes: "" | "impairs" | "pairs" };
type Edition = { id?: string; valeurs: Form };

/** CU37 — Calendrier académique institutionnel : congés, sessions d'examens, conseils pédagogiques,
 * soutenances, concours d'entrée... Distinct de l'emploi du temps (créneaux par classe, CU11). */
export default function PageCalendrierAcademique() {
  const notifier = useToast();
  const { referentiel, rafraichir } = useReferentiel();
  const [edition, setEdition] = useState<Edition | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (!referentiel) return <Chargement />;

  const nouveau = () =>
    setEdition({ valeurs: { anneeId: referentiel.anneeCouranteId ?? referentiel.annees[0]?.id ?? "", type: "conge", libelle: "", dateDebut: "", dateFin: "", semestresConcernes: "" } });

  const enregistrer = async () => {
    if (!edition) return;
    setEnCours(true);
    try {
      const { semestresConcernes, ...reste } = edition.valeurs;
      const corps = { ...reste, semestresConcernes: semestresConcernes || null };
      const r = await api<{ seancesAnnulees: number }>(edition.id ? `evenements-academiques/${edition.id}` : "evenements-academiques", { methode: edition.id ? "PATCH" : "POST", corps });
      notifier(`Événement ${edition.id ? "modifié" : "créé"}.` + (r.seancesAnnulees > 0 ? ` ${r.seancesAnnulees} séance(s) déjà générée(s) annulée(s) en conséquence.` : ""));
      setEdition(null);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const supprimer = async (id: string) => {
    try {
      await api(`evenements-academiques/${id}`, { methode: "DELETE" });
      notifier("Événement supprimé.");
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    }
  };

  const evenements = [...referentiel.evenementsAcademiques].sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  const suspendentCours = evenements.filter((e) => TYPES_SUSPENDANT_COURS.includes(e.type)).length;
  const semestresCibles = evenements.filter((e) => e.semestresConcernes !== null).length;
  const anneesCouvertes = new Set(evenements.map((e) => e.anneeId)).size;

  return (
    <div>
      <PageHeader
        titre="Calendrier académique"
        cas="CU37"
        description="Congés, sessions d'examens, conseils pédagogiques, soutenances, concours d'entrée — les grandes dates de l'année, communes à l'école ou à un groupe de semestres. Distinct de l'emploi du temps, propre à chaque classe."
        actions={
          <Bouton className="rounded-md" icone={<Plus size={15} />} onClick={nouveau}>
            Ajouter un événement
          </Bouton>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { libelle: "Événements", valeur: evenements.length, classe: "text-ink" },
          { libelle: "Suspendent les cours", valeur: suspendentCours, classe: suspendentCours ? "text-danger" : "text-ink-muted" },
          { libelle: "Événements ciblés", valeur: semestresCibles, classe: "text-accent" },
          { libelle: "Années concernées", valeur: anneesCouvertes, classe: "text-ink" },
        ].map((stat) => (
          <Card key={stat.libelle} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
            <p className="text-xs text-ink-muted">{stat.libelle}</p>
            <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.classe}`}>{stat.valeur}</p>
          </Card>
        ))}
      </div>
      {suspendentCours > 0 && (
        <div className="mb-5 flex items-start gap-3 rounded-md border border-danger/20 bg-danger-soft px-4 py-3">
          <AlertTriangle size={17} className="mt-0.5 shrink-0 text-danger" />
          <div>
            <p className="text-sm font-semibold text-danger">Suspension des cours liée à {suspendentCours} événement{suspendentCours > 1 ? "s" : ""}</p>
            <p className="mt-0.5 text-xs leading-5 text-ink-muted">Les séances des classes concernées sont annulées pendant ces périodes.</p>
          </div>
        </div>
      )}
      <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent-soft text-accent">
              <CalendarDays size={18} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-ink">Agenda académique</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Événements classés par date de début.</p>
            </div>
          </div>
          <span className="rounded-md border border-border bg-paper px-2.5 py-1 text-xs font-medium text-ink-muted">
            {evenements.length} {evenements.length === 1 ? "événement" : "événements"}
          </span>
        </div>
        {evenements.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-md bg-paper text-ink-muted">
              <CalendarOff size={20} />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-ink">Aucune date planifiée</h3>
            <p className="mt-1 max-w-sm text-xs leading-5 text-ink-muted">Ajoutez les congés, sessions d’examens et autres temps forts de l’année académique.</p>
            <Bouton className="mt-4 rounded-md" taille="sm" icone={<Plus size={14} />} onClick={nouveau}>Ajouter la première date</Bouton>
          </div>
        ) : (
          <ol className="flex flex-col gap-3 p-4">
            {evenements.map((e) => {
              const suspendLesCours = TYPES_SUSPENDANT_COURS.includes(e.type);
              const portee = e.semestresConcernes === "impairs"
                ? "Semestres impairs (1, 3, 5)"
                : e.semestresConcernes === "pairs"
                  ? "Semestres pairs (2, 4, 6)"
                  : "Tout l’établissement";
              return (
                <li key={e.id} className="grid gap-3 sm:grid-cols-[96px_minmax(0,1fr)]">
                  <div className="flex flex-row items-center justify-between gap-2 rounded-md border border-line bg-paper/60 px-3 py-2 sm:flex-col sm:justify-center sm:py-3">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{e.dateDebut.slice(0, 4)}</span>
                    <span className="tabular font-display text-xl font-medium text-ink">{formatDateCourte(e.dateDebut)}</span>
                    {e.dateDebut !== e.dateFin && <span className="text-[10px] text-ink-muted">au {formatDateCourte(e.dateFin)}</span>}
                  </div>
                  <article className="flex flex-col justify-between gap-3 rounded-md border border-line bg-surface p-3.5 transition-colors hover:border-border sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge tone={TONE_TYPE[e.type]}>{LIBELLE_TYPE_EVENEMENT[e.type]}</Badge>
                        <span className="rounded-md bg-paper px-2 py-1 text-[11px] text-ink-muted">{portee}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-ink">{e.libelle}</h3>
                      <p className="mt-1 text-xs text-ink-muted">
                        {e.dateDebut === e.dateFin
                          ? `${formatDateLongue(e.dateDebut)} ${e.dateDebut.slice(0, 4)}`
                          : `${formatDateLongue(e.dateDebut)} ${e.dateDebut.slice(0, 4)} → ${formatDateLongue(e.dateFin)} ${e.dateFin.slice(0, 4)}`}
                      </p>
                      {suspendLesCours && (
                        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-danger">
                          <AlertTriangle size={13} /> Suspend les cours
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-1 self-end sm:self-center">
                      <button
                        type="button"
                        aria-label={`Modifier ${e.libelle}`}
                        title={`Modifier ${e.libelle}`}
                        onClick={() =>
                          setEdition({
                            id: e.id,
                            valeurs: { anneeId: e.anneeId, type: e.type, libelle: e.libelle, dateDebut: e.dateDebut, dateFin: e.dateFin, semestresConcernes: e.semestresConcernes ?? "" },
                          })
                        }
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-accent-soft hover:text-accent"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Supprimer ${e.libelle}`}
                        title={`Supprimer ${e.libelle}`}
                        onClick={() => {
                          if (confirm(`Supprimer « ${e.libelle} » ?`)) supprimer(e.id);
                        }}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <Modal open={edition !== null} onClose={() => setEdition(null)} title={edition?.id ? "Modifier l'événement" : "Ajouter un événement"}>
        {edition && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FormField label="Année académique">
                  <Select value={edition.valeurs.anneeId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, anneeId: v } })} options={referentiel.annees.map((a) => ({ value: a.id, label: a.libelle }))} />
                </FormField>
              </div>
              <FormField label="Type">
                <Select
                  value={edition.valeurs.type}
                  onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, type: v as TypeEvenementAcademique } })}
                  options={TYPES_EVENEMENT_ACADEMIQUE.map((t) => ({ value: t, label: LIBELLE_TYPE_EVENEMENT[t] }))}
                />
              </FormField>
              <FormField label="Concerne">
                <Select
                  value={edition.valeurs.semestresConcernes}
                  onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, semestresConcernes: v as Form["semestresConcernes"] } })}
                  options={[
                    { value: "", label: "Tout le monde" },
                    { value: "impairs", label: "Semestres impairs (1, 3, 5)" },
                    { value: "pairs", label: "Semestres pairs (2, 4, 6)" },
                  ]}
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Libellé">
                  <input className={inputClasses} value={edition.valeurs.libelle} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, libelle: e.target.value } })} placeholder="Congés de Noël" />
                </FormField>
              </div>
              <FormField label="Début">
                <input type="date" className={inputClasses} value={edition.valeurs.dateDebut} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, dateDebut: e.target.value } })} />
              </FormField>
              <FormField label="Fin">
                <input type="date" className={inputClasses} value={edition.valeurs.dateFin} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, dateFin: e.target.value } })} />
              </FormField>
            </div>
            {TYPES_SUSPENDANT_COURS.includes(edition.valeurs.type) && (
              <p className="mt-3 text-xs text-ink-muted">Ce type d&apos;événement suspend les cours des classes concernées pendant la période indiquée.</p>
            )}
            <ModalFooter>
              <Bouton variante="secondaire" onClick={() => setEdition(null)}>
                Annuler
              </Bouton>
              <Bouton chargement={enCours} onClick={enregistrer}>
                Enregistrer
              </Bouton>
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
}
