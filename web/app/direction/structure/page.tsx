"use client";

import { useState, type ReactNode } from "react";
import { Building2, CalendarRange, DoorOpen, Pencil, Plus, School, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { NIVEAUX } from "@/lib/domain";
import { formatDate } from "@/lib/dates";

type Edition =
  | { type: "departement"; id?: string; valeurs: { nom: string } }
  | { type: "classe"; id?: string; valeurs: { nom: string; filiere: string; niveau: string; departementId: string } }
  | { type: "salle"; id?: string; valeurs: { nom: string; capacite: string; batiment: string } }
  | { type: "annee"; id?: string; valeurs: { libelle: string; dateDebut: string; dateFin: string } }
  | { type: "semestre"; id?: string; valeurs: { anneeId: string; libelle: string; cycle: string; ordre: string; dateDebut: string; dateFin: string } };

const RESSOURCE = { departement: "departements", classe: "classes", salle: "salles", annee: "annees", semestre: "semestres" } as const;
const LIBELLE = { departement: "département", classe: "classe", salle: "salle", annee: "année académique", semestre: "semestre" } as const;

function Section({ titre, icone, compteur, onAjouter, children }: { titre: string; icone: ReactNode; compteur: number; onAjouter: () => void; children: ReactNode }) {
  return (
    <Card className="flex h-full flex-col overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-soft">
            {icone}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-ink">{titre}</h2>
              <span className="rounded-sm bg-paper px-1.5 py-0.5 text-[11px] font-medium tabular text-ink-muted">{compteur}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">{compteur === 1 ? "élément" : "éléments"} configuré{compteur === 1 ? "" : "s"}</p>
          </div>
        </div>
        <Bouton taille="sm" variante="secondaire" className="shrink-0 rounded-md px-2.5" icone={<Plus size={13} />} onClick={onAjouter}>
          Ajouter
        </Bouton>
      </div>
      <ul className="flex flex-1 flex-col gap-2.5 p-3">{children}</ul>
    </Card>
  );
}

function Ligne({ titre, detail, onModifier, onSupprimer }: { titre: string; detail: string; onModifier: () => void; onSupprimer: () => void }) {
  return (
    <li className="flex min-h-[68px] items-center gap-2 rounded-md border border-line bg-surface px-3 py-2.5 transition-colors hover:border-border hover:bg-paper/50">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{titre}</p>
        <p className="mt-0.5 truncate text-xs text-ink-muted">{detail}</p>
      </div>
      <button type="button" onClick={onModifier} aria-label={`Modifier ${titre}`} title={`Modifier ${titre}`} className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-accent-soft hover:text-accent">
        <Pencil size={14} />
      </button>
      <button type="button" onClick={onSupprimer} aria-label={`Supprimer ${titre}`} title={`Supprimer ${titre}`} className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger">
        <Trash2 size={14} />
      </button>
    </li>
  );
}

function LigneVide({ message }: { message: string }) {
  return (
    <li className="rounded-md border border-dashed border-line px-3 py-6 text-center text-xs text-ink-muted">
      {message}
    </li>
  );
}

/** CU10 — Structure académique : départements, classes, salles, années académiques et semestres
 * (référentiel secondaire). L'`ordre` d'un semestre (1er/2e de l'année) sert à dériver son numéro LMD par
 * niveau (S1/S7/…, voir `lib/lmd.ts`), affiché sur la page Emploi du temps. */
export default function PageStructure() {
  const notifier = useToast();
  const { referentiel, rafraichir } = useReferentiel();
  const [edition, setEdition] = useState<Edition | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (!referentiel) return <Chargement />;

  const enregistrer = async () => {
    if (!edition) return;
    setEnCours(true);
    try {
      const corps =
        edition.type === "salle"
          ? { ...edition.valeurs, capacite: Number(edition.valeurs.capacite) }
          : edition.type === "semestre"
            ? { ...edition.valeurs, ordre: Number(edition.valeurs.ordre) }
            : edition.valeurs;
      await api(edition.id ? `${RESSOURCE[edition.type]}/${edition.id}` : RESSOURCE[edition.type], { methode: edition.id ? "PATCH" : "POST", corps });
      notifier(`${LIBELLE[edition.type].charAt(0).toUpperCase()}${LIBELLE[edition.type].slice(1)} ${edition.id ? "modifié(e)" : "créé(e)"}.`);
      setEdition(null);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const supprimer = async (type: Edition["type"], id: string) => {
    try {
      await api(`${RESSOURCE[type]}/${id}`, { methode: "DELETE" });
      notifier(`${LIBELLE[type]} supprimé(e).`);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    }
  };

  const nomDepartement = (id: string) => referentiel.departements.find((d) => d.id === id)?.nom ?? "—";

  return (
    <div>
      <PageHeader
        titre="Structure académique"
        cas="CU10"
        description="Départements, classes, salles, années académiques et semestres qui structurent l'offre pédagogique. Les UE, leurs chapitres et leurs titulaires se gèrent dans « UE et affectations »."
      />
      <div className="mt-8 flex flex-col gap-8">
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">01 · Périmètre</p>
              <h2 className="mt-1 text-lg font-semibold text-ink">Organisation pédagogique</h2>
              <p className="mt-1 text-sm text-ink-muted">Départements, classes et espaces d’enseignement.</p>
            </div>
            <span className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted">
              {referentiel.departements.length + referentiel.classes.length + referentiel.salles.length} éléments
            </span>
          </div>
          <div className="grid items-stretch gap-4 xl:grid-cols-3">
        <Section titre="Départements" icone={<Building2 size={17} className="text-accent" />} compteur={referentiel.departements.length} onAjouter={() => setEdition({ type: "departement", valeurs: { nom: "" } })}>
          {referentiel.departements.map((d) => (
            <Ligne
              key={d.id}
              titre={d.nom}
              detail={`${referentiel.classes.filter((c) => c.departementId === d.id).length} classe(s) · ${referentiel.ues.filter((u) => u.departementId === d.id).length} UE`}
              onModifier={() => setEdition({ type: "departement", id: d.id, valeurs: { nom: d.nom } })}
              onSupprimer={() => supprimer("departement", d.id)}
            />
          ))}
          {referentiel.departements.length === 0 && <LigneVide message="Aucun département configuré." />}
        </Section>
        <Section
          titre="Classes"
          icone={<School size={17} className="text-accent" />}
          compteur={referentiel.classes.length}
          onAjouter={() => setEdition({ type: "classe", valeurs: { nom: "", filiere: "", niveau: "L1", departementId: referentiel.departements[0]?.id ?? "" } })}
        >
          {referentiel.classes.map((c) => (
            <Ligne
              key={c.id}
              titre={c.nom}
              detail={`${c.niveau} · ${c.filiere} · ${nomDepartement(c.departementId)}`}
              onModifier={() => setEdition({ type: "classe", id: c.id, valeurs: { nom: c.nom, filiere: c.filiere, niveau: c.niveau, departementId: c.departementId } })}
              onSupprimer={() => supprimer("classe", c.id)}
            />
          ))}
          {referentiel.classes.length === 0 && <LigneVide message="Aucune classe configurée." />}
        </Section>
        <Section titre="Salles" icone={<DoorOpen size={17} className="text-accent" />} compteur={referentiel.salles.length} onAjouter={() => setEdition({ type: "salle", valeurs: { nom: "", capacite: "40", batiment: "" } })}>
          {referentiel.salles.map((s) => (
            <Ligne
              key={s.id}
              titre={s.nom}
              detail={`${s.capacite} places · ${s.batiment}`}
              onModifier={() => setEdition({ type: "salle", id: s.id, valeurs: { nom: s.nom, capacite: String(s.capacite), batiment: s.batiment } })}
              onSupprimer={() => supprimer("salle", s.id)}
            />
          ))}
          {referentiel.salles.length === 0 && <LigneVide message="Aucune salle configurée." />}
        </Section>
          </div>
        </section>
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">02 · Calendrier</p>
              <h2 className="mt-1 text-lg font-semibold text-ink">Périodes académiques</h2>
              <p className="mt-1 text-sm text-ink-muted">Années et semestres utilisés pour organiser les enseignements.</p>
            </div>
            <span className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted">
              {referentiel.annees.length + referentiel.semestres.length} éléments
            </span>
          </div>
          <div className="grid items-stretch gap-4 xl:grid-cols-2">
        <Section
          titre="Années académiques"
          icone={<CalendarRange size={17} className="text-accent" />}
          compteur={referentiel.annees.length}
          onAjouter={() => setEdition({ type: "annee", valeurs: { libelle: "", dateDebut: "", dateFin: "" } })}
        >
          {referentiel.annees.map((a) => (
            <Ligne
              key={a.id}
              titre={a.libelle}
              detail={`Du ${formatDate(a.dateDebut)} au ${formatDate(a.dateFin)}${a.id === referentiel.anneeCouranteId ? " · en cours" : ""}`}
              onModifier={() => setEdition({ type: "annee", id: a.id, valeurs: { libelle: a.libelle, dateDebut: a.dateDebut, dateFin: a.dateFin } })}
              onSupprimer={() => supprimer("annee", a.id)}
            />
          ))}
          {referentiel.annees.length === 0 && <LigneVide message="Aucune année académique configurée." />}
        </Section>
        <Section
          titre="Semestres"
          icone={<CalendarRange size={17} className="text-accent" />}
          compteur={referentiel.semestres.length}
          onAjouter={() => setEdition({ type: "semestre", valeurs: { anneeId: referentiel.anneeCouranteId ?? referentiel.annees[0]?.id ?? "", libelle: "", cycle: "licence", ordre: "1", dateDebut: "", dateFin: "" } })}
        >
          {referentiel.semestres.map((s) => (
            <Ligne
              key={s.id}
              titre={`${s.libelle} · ${s.cycle === "licence" ? "Licences" : "Masters"}`}
              detail={`${referentiel.annees.find((a) => a.id === s.anneeId)?.libelle ?? "—"} · ordre ${s.ordre} · du ${formatDate(s.dateDebut)} au ${formatDate(s.dateFin)}`}
              onModifier={() => setEdition({ type: "semestre", id: s.id, valeurs: { anneeId: s.anneeId, libelle: s.libelle, cycle: s.cycle, ordre: String(s.ordre), dateDebut: s.dateDebut, dateFin: s.dateFin } })}
              onSupprimer={() => supprimer("semestre", s.id)}
            />
          ))}
          {referentiel.semestres.length === 0 && <LigneVide message="Aucun semestre configuré." />}
        </Section>
          </div>
        </section>
      </div>

      <Modal open={edition !== null} onClose={() => setEdition(null)} title={edition ? `${edition.id ? "Modifier" : "Nouveau/nouvelle"} ${LIBELLE[edition.type]}` : ""}>
        {edition?.type === "departement" && (
          <div>
            <FormField label="Nom">
              <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} />
            </FormField>
          </div>
        )}
        {edition?.type === "classe" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="L3 Génie Logiciel" />
            </FormField>
            <FormField label="Filière">
              <input className={inputClasses} value={edition.valeurs.filiere} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, filiere: e.target.value } })} />
            </FormField>
            <FormField label="Niveau">
              <Select value={edition.valeurs.niveau} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, niveau: v } })} options={NIVEAUX.map((n) => ({ value: n, label: n }))} />
            </FormField>
            <FormField label="Département">
              <Select value={edition.valeurs.departementId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, departementId: v } })} options={referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))} />
            </FormField>
          </div>
        )}
        {edition?.type === "salle" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Nom">
              <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} />
            </FormField>
            <FormField label="Capacité">
              <input type="number" min={1} className={inputClasses} value={edition.valeurs.capacite} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, capacite: e.target.value } })} />
            </FormField>
            <FormField label="Bâtiment">
              <input className={inputClasses} value={edition.valeurs.batiment} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, batiment: e.target.value } })} />
            </FormField>
          </div>
        )}
        {edition?.type === "annee" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Libellé">
              <input className={inputClasses} value={edition.valeurs.libelle} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, libelle: e.target.value } })} placeholder="2026-2027" />
            </FormField>
            <FormField label="Début">
              <input type="date" className={inputClasses} value={edition.valeurs.dateDebut} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, dateDebut: e.target.value } })} />
            </FormField>
            <FormField label="Fin">
              <input type="date" className={inputClasses} value={edition.valeurs.dateFin} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, dateFin: e.target.value } })} />
            </FormField>
          </div>
        )}
        {edition?.type === "semestre" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FormField label="Année académique">
                <Select value={edition.valeurs.anneeId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, anneeId: v } })} options={referentiel.annees.map((a) => ({ value: a.id, label: a.libelle }))} />
              </FormField>
            </div>
            <FormField label="Libellé">
              <input className={inputClasses} value={edition.valeurs.libelle} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, libelle: e.target.value } })} placeholder="Semestre 1" />
            </FormField>
            <FormField label="Cycle">
              <Select
                value={edition.valeurs.cycle}
                onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, cycle: v } })}
                options={[
                  { value: "licence", label: "Licences (L1/L2/L3)" },
                  { value: "master", label: "Masters (M1/M2)" },
                ]}
              />
            </FormField>
            <FormField label="Ordre dans le cycle">
              <Select
                value={edition.valeurs.ordre}
                onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, ordre: v } })}
                options={[
                  { value: "1", label: "1er semestre du cycle" },
                  { value: "2", label: "2e semestre du cycle" },
                ]}
              />
            </FormField>
            <FormField label="Début">
              <input type="date" className={inputClasses} value={edition.valeurs.dateDebut} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, dateDebut: e.target.value } })} />
            </FormField>
            <FormField label="Fin">
              <input type="date" className={inputClasses} value={edition.valeurs.dateFin} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, dateFin: e.target.value } })} />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEdition(null)}>
            Annuler
          </Bouton>
          <Bouton chargement={enCours} onClick={enregistrer}>
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
