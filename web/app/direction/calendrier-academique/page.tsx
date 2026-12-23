"use client";

import { libelleNumero, semestresDates, type SemestreDate } from "@/lib/lmd";
import { useState } from "react";
import { CalendarRange, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useConfirmation } from "@/components/ui/Confirmation";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { formatDateCourte, formatDateLongue, parseDate } from "@/lib/dates";
import type { AnneeAcademique } from "@/lib/domain";

/** Nouvelle année : ses dates, et celles des semestres impairs (S1, S3…) et pairs (S2, S4…) qui en découlent. */
type ValeursAnnee = { libelle: string; dateDebut: string; dateFin: string; impairsDu: string; impairsAu: string; pairsDu: string; pairsAu: string };
type EditionPeriode =
  | { type: "annee"; id?: string; valeurs: ValeursAnnee }
  | { type: "semestre"; id?: string; anneeId: string; valeurs: { semestreId: string; dateDebut: string; dateFin: string } };

const ANNEE_VIDE: ValeursAnnee = { libelle: "", dateDebut: "", dateFin: "", impairsDu: "", impairsAu: "", pairsDu: "", pairsAu: "" };

const MS_JOUR = 86_400_000;
const jours = (du: string, au: string) => Math.round((parseDate(au).getTime() - parseDate(du).getTime()) / MS_JOUR);

/** Semestres d'un même type qui partagent leurs dates : un seul bloc « S1 · S3 · S5 » sur la frise. */
function blocsDeType(semestres: SemestreDate[], type: "impair" | "pair") {
  const groupes = new Map<string, SemestreDate[]>();
  for (const s of semestres.filter((x) => x.type === type)) groupes.set(`${s.dateDebut}|${s.dateFin}`, [...(groupes.get(`${s.dateDebut}|${s.dateFin}`) ?? []), s]);
  return [...groupes.values()].map((liste) => ({ id: liste[0].id, libelle: liste.map((s) => s.libelle).join(" · "), dateDebut: liste[0].dateDebut, dateFin: liste[0].dateFin }));
}

/** Frise de l'année : une ligne pour les semestres impairs, une pour les pairs, et le repère d'aujourd'hui. */
function FriseAnnee({ annee, semestres, aujourdhui }: { annee: AnneeAcademique; semestres: SemestreDate[]; aujourdhui: string }) {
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
  const types = (["impair", "pair"] as const).filter((t) => semestres.some((s) => s.type === t));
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
          {types.map((type) => (
            <div key={type} className="flex items-center gap-3">
              <span className="w-21 shrink-0 text-xs font-medium text-ink-muted">{type === "impair" ? "Impairs" : "Pairs"}</span>
              <div className={`${ligne} flex-1`}>
                {blocsDeType(semestres, type).map((s) => (
                    <div
                      key={s.id}
                      title={`${s.libelle} · ${formatDateCourte(s.dateDebut)} → ${formatDateCourte(s.dateFin)}`}
                      className="absolute inset-y-1 flex items-center overflow-hidden rounded-md border border-accent/30 bg-accent/10 px-2 text-[11px] font-semibold text-accent"
                      style={position(s.dateDebut, s.dateFin)}
                    >
                      <span className="truncate">{s.libelle}</span>
                    </div>
                  ))}
                {dansAnnee && <span className="absolute inset-y-0 w-0.5 bg-danger" style={{ left: position(aujourdhui, aujourdhui).left }} title="Aujourd'hui" />}
              </div>
            </div>
          ))}
        </div>
        <div className="ml-24 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-ink-muted">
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

/** Calendrier académique : l'année et les dates de ses semestres S1 à S10, qui bornent la génération des séances à la
 * publication de l'emploi du temps. */
export default function PageCalendrierAcademique() {
  const notifier = useToast();
  const confirmer = useConfirmation();
  const { referentiel, rafraichir } = useReferentiel();
  const [enCours, setEnCours] = useState(false);
  const [anneeChoisie, setAnneeChoisie] = useState("");
  const [editionPeriode, setEditionPeriode] = useState<EditionPeriode | null>(null);

  if (!referentiel) return <Chargement />;

  const annees = [...referentiel.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut));
  const annee = annees.find((a) => a.id === anneeChoisie) ?? annees.find((a) => a.id === referentiel.anneeCouranteId) ?? annees[0];
  const semestres = annee ? semestresDates(referentiel, annee.id).sort((a, b) => a.numero - b.numero) : [];
  const catalogue = [...referentiel.semestres].sort((a, b) => a.numero - b.numero);
  const enregistrerPeriode = async () => {
    if (!editionPeriode) return;
    setEnCours(true);
    try {
      if (editionPeriode.type === "annee") {
        const { libelle, dateDebut, dateFin, impairsDu, impairsAu, pairsDu, pairsAu } = editionPeriode.valeurs;
        if (editionPeriode.id) {
          await api(`annees/${editionPeriode.id}`, { methode: "PATCH", corps: { libelle, dateDebut, dateFin } });
          notifier("Année académique modifiée.");
        } else {
          // Les semestres impairs (S1, S3…) tournent ensemble, les pairs aussi : deux plages de dates suffisent.
          const semestresAnnee = catalogue.flatMap((s) => {
            const [du, au] = s.type === "impair" ? [impairsDu, impairsAu] : [pairsDu, pairsAu];
            return du && au ? [{ semestreId: s.id, dateDebut: du, dateFin: au }] : [];
          });
          const r = await api<{ id: string }>("annees", { methode: "POST", corps: { libelle, dateDebut, dateFin, semestres: semestresAnnee } });
          notifier(`Année académique créée${semestresAnnee.length ? ` avec ${semestresAnnee.length} semestre(s)` : ""}.`);
          if (r?.id) setAnneeChoisie(r.id);
        }
      } else if (editionPeriode.id) {
        await api(`semestres-annees/${editionPeriode.id}`, { methode: "PATCH", corps: { dateDebut: editionPeriode.valeurs.dateDebut, dateFin: editionPeriode.valeurs.dateFin } });
        notifier("Dates du semestre modifiées.");
      } else {
        await api(`annees/${editionPeriode.anneeId}/semestres`, { methode: "POST", corps: editionPeriode.valeurs });
        notifier("Semestre ouvert pour l'année.");
      }
      setEditionPeriode(null);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const retirerSemestre = async (s: SemestreDate) => {
    const ok = await confirmer({
      titre: `Retirer ${s.libelle} de l'année ?`,
      texte: <>Ses dates sont effacées. Le retrait est refusé si des séances ont déjà été générées pour ce semestre.</>,
      bouton: "Retirer",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`semestres-annees/${s.id}`, { methode: "DELETE" });
      notifier(`${s.libelle} retiré de l'année.`);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    }
  };
  const nonOuverts = catalogue.filter((c) => !semestres.some((s) => s.semestreId === c.id));

  return (
    <div>
      <PageHeader
        titre="Calendrier académique"
        description="L'année académique et les dates de ses semestres. Les dates d'un semestre bornent ses séances : à sa publication (emploi du temps), une séance est créée chaque semaine."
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
            <Bouton variante="secondaire" icone={<CalendarRange size={15} />} onClick={() => setEditionPeriode({ type: "annee", valeurs: ANNEE_VIDE })}>
              Nouvelle année
            </Bouton>
          </div>
        }
      />

      {!annee ? (
        <EtatVide icone={<CalendarRange size={20} />} titre="Aucune année académique" texte="Créez d'abord l'année (ex. 2026-2027) et les dates de ses semestres : sans elles, aucun emploi du temps ne peut être publié." />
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
                <Bouton taille="sm" variante="fantome" icone={<Pencil size={13} />} onClick={() => setEditionPeriode({ type: "annee", id: annee.id, valeurs: { ...ANNEE_VIDE, libelle: annee.libelle, dateDebut: annee.dateDebut, dateFin: annee.dateFin } })}>
                  Modifier l&apos;année
                </Bouton>
                {nonOuverts.length > 0 && (
                  <Bouton
                    taille="sm"
                    variante="secondaire"
                    icone={<Plus size={13} />}
                    onClick={() => setEditionPeriode({ type: "semestre", anneeId: annee.id, valeurs: { semestreId: nonOuverts[0].id, dateDebut: "", dateFin: "" } })}
                  >
                    Ajouter un semestre
                  </Bouton>
                )}
              </div>
            </div>

            {semestres.length === 0 ? (
              <Alerte ton="warning">Aucun semestre n&apos;est daté pour cette année : les emplois du temps ne peuvent pas être publiés tant que les semestres n&apos;ont pas leurs dates.</Alerte>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                {semestres.map((sem) => (
                  <li key={sem.id} className="flex items-center justify-between gap-1 rounded-2xl border border-line px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {sem.libelle} <span className="font-normal text-ink-muted">· {sem.type === "pair" ? "pair" : "impair"}</span>
                      </p>
                      <p className="text-xs text-ink-muted">
                        {formatDateCourte(sem.dateDebut)} → {formatDateCourte(sem.dateFin)}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <Bouton
                        taille="sm"
                        variante="fantome"
                        icone={<Pencil size={13} />}
                        aria-label={`Modifier les dates de ${sem.libelle}`}
                        onClick={() => setEditionPeriode({ type: "semestre", id: sem.id, anneeId: sem.anneeId, valeurs: { semestreId: sem.semestreId, dateDebut: sem.dateDebut, dateFin: sem.dateFin } })}
                      />
                      <Bouton taille="sm" variante="fantome" icone={<Trash2 size={13} />} aria-label={`Retirer ${sem.libelle}`} onClick={() => retirerSemestre(sem)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <FriseAnnee annee={annee} semestres={semestres} aujourdhui={referentiel.aujourdhui} />
          </Card>

        </>
      )}
      <Modal
        open={editionPeriode !== null}
        onClose={() => setEditionPeriode(null)}
        title={editionPeriode?.type === "annee" ? (editionPeriode.id ? "Modifier l'année académique" : "Nouvelle année académique") : editionPeriode?.id ? "Modifier les dates du semestre" : "Ajouter un semestre à l'année"}
        description={editionPeriode?.type === "semestre" ? "Chaque semestre du catalogue (S1 à S10) a ses propres dates dans l'année." : undefined}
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
            {!editionPeriode.id && (
              <>
                <p className="text-xs text-ink-muted sm:col-span-3">
                  Facultatif : les dates des semestres impairs (S1, S3, S5, S7, S9) et pairs (S2, S4, S6, S8, S10). Chaque semestre reste modifiable ensuite.
                </p>
                <FormField label="Impairs, du">
                  <input type="date" className={inputClasses} value={editionPeriode.valeurs.impairsDu} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, impairsDu: e.target.value } })} />
                </FormField>
                <FormField label="au">
                  <input type="date" className={inputClasses} value={editionPeriode.valeurs.impairsAu} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, impairsAu: e.target.value } })} />
                </FormField>
                <div className="hidden sm:block" />
                <FormField label="Pairs, du">
                  <input type="date" className={inputClasses} value={editionPeriode.valeurs.pairsDu} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, pairsDu: e.target.value } })} />
                </FormField>
                <FormField label="au">
                  <input type="date" className={inputClasses} value={editionPeriode.valeurs.pairsAu} onChange={(e) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, pairsAu: e.target.value } })} />
                </FormField>
              </>
            )}
          </div>
        )}
        {editionPeriode?.type === "semestre" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FormField label="Semestre">
                {editionPeriode.id ? (
                  <p className="text-sm font-semibold text-ink">{libelleNumero(catalogue.find((c) => c.id === editionPeriode.valeurs.semestreId)?.numero ?? 0)}</p>
                ) : (
                  <Select
                    value={editionPeriode.valeurs.semestreId}
                    onChange={(v) => setEditionPeriode({ ...editionPeriode, valeurs: { ...editionPeriode.valeurs, semestreId: v } })}
                    options={nonOuverts.map((c) => ({ value: c.id, label: `${libelleNumero(c.numero)} (${c.type === "pair" ? "pair" : "impair"})` }))}
                  />
                )}
              </FormField>
            </div>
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
