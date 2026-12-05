"use client";

import { useState } from "react";
import { CalendarOff, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { LIBELLE_TYPE_EVENEMENT, TYPES_EVENEMENT_ACADEMIQUE, TYPES_SUSPENDANT_COURS, type TypeEvenementAcademique } from "@/lib/domain";
import { formatDateLongue } from "@/lib/dates";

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

  return (
    <div>
      <PageHeader
        titre="Calendrier académique"
        cas="CU37"
        description="Congés, sessions d'examens, conseils pédagogiques, soutenances, concours d'entrée — les grandes dates de l'année, communes à l'école ou à un groupe de semestres. Distinct de l'emploi du temps, propre à chaque classe."
        actions={
          <Bouton icone={<Plus size={15} />} onClick={nouveau}>
            Ajouter un événement
          </Bouton>
        }
      />
      {evenements.length === 0 ? (
        <EtatVide icone={<CalendarOff size={20} />} titre="Aucun événement académique" texte="Ajoute la rentrée, les congés, les sessions d'examens..." />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="data-table table-cartes w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-3 font-medium">Période</th>
                <th className="px-3 py-3 font-medium">Type</th>
                <th className="px-3 py-3 font-medium">Événement</th>
                <th className="px-3 py-3 font-medium">Concerne</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {evenements.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="whitespace-nowrap px-5 py-3 text-ink-muted">
                    {e.dateDebut === e.dateFin ? formatDateLongue(e.dateDebut) : `${formatDateLongue(e.dateDebut)} → ${formatDateLongue(e.dateFin)}`}
                  </td>
                  <td data-label="Type" className="px-3 py-3">
                    <Badge tone={TONE_TYPE[e.type]}>{LIBELLE_TYPE_EVENEMENT[e.type]}</Badge>
                  </td>
                  <td data-label="Événement" className="px-3 py-3 font-medium text-ink">
                    {e.libelle}
                    {TYPES_SUSPENDANT_COURS.includes(e.type) && <span className="ml-2 text-xs font-normal text-danger">· suspend les cours</span>}
                  </td>
                  <td data-label="Concerne" className="px-3 py-3 text-ink-muted">{e.semestresConcernes === "impairs" ? "Semestres impairs (1,3,5)" : e.semestresConcernes === "pairs" ? "Semestres pairs (2,4,6)" : "Tout le monde"}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      <Bouton
                        taille="sm"
                        variante="fantome"
                        icone={<Pencil size={13} />}
                        aria-label="Modifier"
                        onClick={() =>
                          setEdition({
                            id: e.id,
                            valeurs: { anneeId: e.anneeId, type: e.type, libelle: e.libelle, dateDebut: e.dateDebut, dateFin: e.dateFin, semestresConcernes: e.semestresConcernes ?? "" },
                          })
                        }
                      />
                      <Bouton
                        taille="sm"
                        variante="fantome"
                        icone={<Trash2 size={13} />}
                        aria-label="Supprimer"
                        onClick={() => {
                          if (confirm(`Supprimer « ${e.libelle} » ?`)) supprimer(e.id);
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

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
