"use client";

import { nomSemestre } from "@/lib/lmd";
import { useState } from "react";
import { CalendarOff, CalendarRange, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useConfirmation } from "@/components/ui/Confirmation";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { LIBELLE_TYPE_EVENEMENT, TYPES_EVENEMENT_ACADEMIQUE, TYPES_SUSPENDANT_COURS, type TypeEvenementAcademique } from "@/lib/domain";
import { formatDateCourte, formatDateLongue, parseDate } from "@/lib/dates";
import type { AnneeAcademique, EvenementAcademique, Semestre } from "@/lib/domain";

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
type EditionPeriode =
  | { type: "annee"; id?: string; valeurs: { libelle: string; dateDebut: string; dateFin: string } }
  | { type: "semestre"; id?: string; valeurs: { anneeId: string; libelle: string; cycle: string; ordre: string; dateDebut: string; dateFin: string } };

/** Couleur d'un événement sur la frise : les périodes sans cours ressortent, le reste reste discret. */
const COULEUR_TYPE: Record<TypeEvenementAcademique, string> = {
  conge: "var(--tone-blue)",
  session_examens: "var(--tone-orange)",
  session_rattrapage: "var(--tone-purple)",
  soutenances: "var(--tone-teal)",
  conseil_pedagogique: "var(--tone-green)",
  concours_entree: "var(--tone-green)",
  resultats: "var(--tone-teal)",
  autre: "#94a3b8",
};

const MS_JOUR = 86_400_000;
const jours = (du: string, au: string) => Math.round((parseDate(au).getTime() - parseDate(du).getTime()) / MS_JOUR);

/** Frise de l'année : une ligne par cycle (semestres), une ligne pour les événements, et le repère d'aujourd'hui. */
function FriseAnnee({ annee, semestres, evenements, aujourdhui }: { annee: AnneeAcademique; semestres: Semestre[]; evenements: EvenementAcademique[]; aujourdhui: string }) {
  const total = Math.max(1, jours(annee.dateDebut, annee.dateFin) + 1);
  const position = (du: string, au: string) => {
    const debut = du < annee.dateDebut ? annee.dateDebut : du;
    const fin = au > annee.dateFin ? annee.dateFin : au;
    return { left: `${(jours(annee.dateDebut, debut) / total) * 100}%`, width: `${Math.max(0.8, ((jours(debut, fin) + 1) / total) * 100)}%` };
  };
  // Un repère par mois, à son premier jour.
  const mois: { date: string; libelle: string }[] = [];
  const d = parseDate(annee.dateDebut);
  if (d.getDate() !== 1) d.setMonth(d.getMonth() + 1, 1);
  for (let i = 0; i < 14; i++) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
    if (iso > annee.dateFin) break;
    mois.push({ date: iso, libelle: d.toLocaleDateString("fr-FR", { month: "short" }) });
    d.setMonth(d.getMonth() + 1, 1);
  }
  const cycles = (["licence", "master"] as const).filter((c) => semestres.some((s) => s.cycle === c));
  const dansAnnee = annee.dateDebut <= aujourdhui && aujourdhui <= annee.dateFin;
  const ligne = "relative h-8 rounded-lg bg-paper";

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[680px]">
        <div className="relative ml-24 h-5 text-[11px] text-ink-muted">
          {mois.map((m) => (
            <span key={m.date} className="absolute -translate-x-1/2 capitalize" style={{ left: position(m.date, m.date).left }}>
              {m.libelle}
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          {cycles.map((cycle) => (
            <div key={cycle} className="flex items-center gap-3">
              <span className="w-21 shrink-0 text-xs font-medium text-ink-muted">{cycle === "licence" ? "Licences" : "Masters"}</span>
              <div className={`${ligne} flex-1`}>
                {semestres
                  .filter((s) => s.cycle === cycle)
                  .map((s) => (
                    <div
                      key={s.id}
                      title={`${nomSemestre(s)} · ${formatDateCourte(s.dateDebut)} → ${formatDateCourte(s.dateFin)}`}
                      className="absolute inset-y-1 flex items-center overflow-hidden rounded-md border border-accent/30 bg-accent/10 px-2 text-[11px] font-semibold text-accent"
                      style={position(s.dateDebut, s.dateFin)}
                    >
                      <span className="truncate">{nomSemestre(s)}</span>
                    </div>
                  ))}
                {dansAnnee && <span className="absolute inset-y-0 w-0.5 bg-danger" style={{ left: position(aujourdhui, aujourdhui).left }} title="Aujourd'hui" />}
              </div>
            </div>
          ))}
          <div className="flex items-center gap-3">
            <span className="w-21 shrink-0 text-xs font-medium text-ink-muted">Événements</span>
            <div className={`${ligne} flex-1`}>
              {evenements.map((e) => (
                <div
                  key={e.id}
                  title={`${e.libelle} · ${formatDateCourte(e.dateDebut)}${e.dateFin !== e.dateDebut ? ` → ${formatDateCourte(e.dateFin)}` : ""}`}
                  className="absolute inset-y-1.5 rounded-md opacity-80"
                  style={{ ...position(e.dateDebut, e.dateFin), backgroundColor: COULEUR_TYPE[e.type] }}
                />
              ))}
              {dansAnnee && <span className="absolute inset-y-0 w-0.5 bg-danger" style={{ left: position(aujourdhui, aujourdhui).left }} title="Aujourd'hui" />}
            </div>
          </div>
        </div>
        <div className="ml-24 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-muted">
          {(["conge", "session_examens", "session_rattrapage", "soutenances", "conseil_pedagogique"] as const).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: COULEUR_TYPE[t] }} /> {LIBELLE_TYPE_EVENEMENT[t]}
            </span>
          ))}
          {dansAnnee && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-0.5 bg-danger" /> Aujourd&apos;hui
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** CU37 (et CU10 pour l'année et ses semestres) - Calendrier académique : l'année, ses semestres (qui bornent les
 * emplois du temps, CU11) et ses événements - congés, sessions d'examens, conseils pédagogiques, soutenances,
 * concours d'entrée. Les années et semestres restent aussi modifiables dans « Structure ». */
export default function PageCalendrierAcademique() {
  const notifier = useToast();
  const confirmer = useConfirmation();
  const { referentiel, rafraichir } = useReferentiel();
  const [edition, setEdition] = useState<Edition | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [anneeChoisie, setAnneeChoisie] = useState("");
  const [editionPeriode, setEditionPeriode] = useState<EditionPeriode | null>(null);

  if (!referentiel) return <Chargement />;

  const annees = [...referentiel.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut));
  const annee = annees.find((a) => a.id === anneeChoisie) ?? annees.find((a) => a.id === referentiel.anneeCouranteId) ?? annees[0];
  const semestres = annee ? referentiel.semestres.filter((s) => s.anneeId === annee.id).sort((a, b) => a.cycle.localeCompare(b.cycle) || a.ordre - b.ordre) : [];
  const enregistrerPeriode = async () => {
    if (!editionPeriode) return;
    setEnCours(true);
    try {
      const ressource = editionPeriode.type === "annee" ? "annees" : "semestres";
      const corps = editionPeriode.type === "semestre" ? { ...editionPeriode.valeurs, ordre: Number(editionPeriode.valeurs.ordre) } : editionPeriode.valeurs;
      const r = await api<{ id: string }>(editionPeriode.id ? `${ressource}/${editionPeriode.id}` : ressource, { methode: editionPeriode.id ? "PATCH" : "POST", corps });
      notifier(`${editionPeriode.type === "annee" ? "Année académique" : "Semestre"} ${editionPeriode.id ? "modifié(e)" : "créé(e)"}.`);
      if (editionPeriode.type === "annee" && !editionPeriode.id && r?.id) setAnneeChoisie(r.id);
      setEditionPeriode(null);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const nouveau = () =>
    setEdition({ valeurs: { anneeId: annee?.id ?? "", type: "conge", libelle: "", dateDebut: "", dateFin: "", semestresConcernes: "" } });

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

  const evenements = referentiel.evenementsAcademiques.filter((e) => e.anneeId === annee?.id).sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  // Sans congés ni examens saisis, la publication d'un semestre génère des séances toutes les semaines, vacances comprises.
  const anneeAVenirOuEnCours = annee ? annee.dateFin >= referentiel.aujourdhui : false;
  const manque = (["conge", "session_examens"] as const).filter((t) => !evenements.some((e) => e.type === t));

  return (
    <div>
      <PageHeader
        titre="Calendrier académique"
        cas="CU37"
        description="L'année académique, ses semestres et ses grandes dates. Les dates des semestres bornent les emplois du temps : à la publication, une séance est créée chaque semaine du semestre, sauf les jours de congé ou d'examens saisis ici."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {annees.length > 0 && (
              <Select
                variant="pill"
                value={annee?.id ?? ""}
                onChange={setAnneeChoisie}
                options={annees.map((a) => ({ value: a.id, label: a.id === referentiel.anneeCouranteId ? `${a.libelle} (en cours)` : a.libelle }))}
              />
            )}
            <Bouton variante="secondaire" icone={<CalendarRange size={15} />} onClick={() => setEditionPeriode({ type: "annee", valeurs: { libelle: "", dateDebut: "", dateFin: "" } })}>
              Nouvelle année
            </Bouton>
            {annee && (
              <Bouton icone={<Plus size={15} />} onClick={nouveau}>
                Ajouter un événement
              </Bouton>
            )}
          </div>
        }
      />

      {!annee ? (
        <EtatVide icone={<CalendarRange size={20} />} titre="Aucune année académique" texte="Crée d'abord l'année (ex. 2026-2027) et ses semestres : sans eux, aucun emploi du temps ne peut être publié." />
      ) : (
        <>
          <Card className="mb-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">Année {annee.libelle}</h2>
                <p className="text-sm text-ink-muted">
                  Du {formatDateLongue(annee.dateDebut)} au {formatDateLongue(annee.dateFin)}
                  {annee.id === referentiel.anneeCouranteId && " · en cours"}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Bouton taille="sm" variante="fantome" icone={<Pencil size={13} />} onClick={() => setEditionPeriode({ type: "annee", id: annee.id, valeurs: { libelle: annee.libelle, dateDebut: annee.dateDebut, dateFin: annee.dateFin } })}>
                  Modifier l&apos;année
                </Bouton>
                <Bouton
                  taille="sm"
                  variante="secondaire"
                  icone={<Plus size={13} />}
                  onClick={() => setEditionPeriode({ type: "semestre", valeurs: { anneeId: annee.id, libelle: "", cycle: "licence", ordre: "1", dateDebut: "", dateFin: "" } })}
                >
                  Ajouter un semestre
                </Bouton>
              </div>
            </div>

            {semestres.length === 0 ? (
              <Alerte ton="warning">Aucun semestre pour cette année : les emplois du temps ne peuvent pas être créés ni publiés tant qu&apos;il manque les semestres (licences et masters ont chacun les leurs).</Alerte>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {semestres.map((sem) => (
                  <li key={sem.id} className="flex items-center justify-between gap-2 rounded-2xl border border-line px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {nomSemestre(sem)} <span className="font-normal text-ink-muted">· {sem.cycle === "licence" ? "Licences" : "Masters"}</span>
                      </p>
                      <p className="text-xs text-ink-muted">
                        {formatDateCourte(sem.dateDebut)} → {formatDateCourte(sem.dateFin)}
                      </p>
                    </div>
                    <Bouton
                      taille="sm"
                      variante="fantome"
                      icone={<Pencil size={13} />}
                      aria-label={`Modifier ${sem.libelle}`}
                      onClick={() => setEditionPeriode({ type: "semestre", id: sem.id, valeurs: { anneeId: sem.anneeId, libelle: sem.libelle, cycle: sem.cycle, ordre: String(sem.ordre), dateDebut: sem.dateDebut, dateFin: sem.dateFin } })}
                    />
                  </li>
                ))}
              </ul>
            )}

            <FriseAnnee annee={annee} semestres={semestres} evenements={evenements} aujourdhui={referentiel.aujourdhui} />
          </Card>

          {anneeAVenirOuEnCours && semestres.length > 0 && manque.length > 0 && (
            <div className="mb-6">
              <Alerte ton="warning">
                {manque.length === 2 ? "Aucun congé ni aucune session d'examens" : manque[0] === "conge" ? "Aucun congé" : "Aucune session d'examens"} saisi pour {annee.libelle} : à la publication d&apos;un
                semestre, des séances seront générées aussi pendant ces périodes. Ajoutez-les ci-dessous avant de publier (les séances déjà générées sur ces dates sont annulées automatiquement).
              </Alerte>
            </div>
          )}

          <h2 className="mb-3 text-base font-semibold text-ink">Événements de l&apos;année</h2>
        </>
      )}
      {!annee ? null : evenements.length === 0 ? (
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
                        onClick={async () => {
                          const ok = await confirmer({
                            titre: "Supprimer cet événement ?",
                            texte: <>« {e.libelle} » sera retiré du calendrier académique. Cette action est définitive.</>,
                            bouton: "Supprimer",
                            danger: true,
                          });
                          if (ok) supprimer(e.id);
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

      <Modal
        open={editionPeriode !== null}
        onClose={() => setEditionPeriode(null)}
        title={editionPeriode?.type === "annee" ? (editionPeriode.id ? "Modifier l'année académique" : "Nouvelle année académique") : editionPeriode?.id ? "Modifier le semestre" : "Ajouter un semestre"}
        description={editionPeriode?.type === "semestre" ? "Les licences et les masters ont chacun leurs semestres, avec leurs propres dates." : undefined}
      >
        {editionPeriode?.type === "annee" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Libellé">
              <input className={inputClasses} value={editionPeriode.valeurs.libelle} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, libelle: e.target.value } })} placeholder="2026-2027" />
            </FormField>
            <FormField label="Début">
              <input type="date" className={inputClasses} value={editionPeriode.valeurs.dateDebut} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, dateDebut: e.target.value } })} />
            </FormField>
            <FormField label="Fin">
              <input type="date" className={inputClasses} value={editionPeriode.valeurs.dateFin} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, dateFin: e.target.value } })} />
            </FormField>
          </div>
        )}
        {editionPeriode?.type === "semestre" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Libellé">
              <input className={inputClasses} value={editionPeriode.valeurs.libelle} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, libelle: e.target.value } })} placeholder="Semestre 1" />
            </FormField>
            <FormField label="Cycle">
              <Select
                value={editionPeriode.valeurs.cycle}
                onChange={(v) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, cycle: v } })}
                options={[
                  { value: "licence", label: "Licences (L1/L2/L3)" },
                  { value: "master", label: "Masters (M1/M2)" },
                ]}
              />
            </FormField>
            <FormField label="Ordre dans le cycle">
              <Select
                value={editionPeriode.valeurs.ordre}
                onChange={(v) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, ordre: v } })}
                options={[
                  { value: "1", label: "1er semestre du cycle" },
                  { value: "2", label: "2e semestre du cycle" },
                ]}
              />
            </FormField>
            <div />
            <FormField label="Début">
              <input type="date" className={inputClasses} value={editionPeriode.valeurs.dateDebut} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, dateDebut: e.target.value } })} />
            </FormField>
            <FormField label="Fin">
              <input type="date" className={inputClasses} value={editionPeriode.valeurs.dateFin} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, dateFin: e.target.value } })} />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionPeriode(null)}>
            Annuler
          </Bouton>
          <Bouton chargement={enCours} onClick={enregistrerPeriode}>
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
