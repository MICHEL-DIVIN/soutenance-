"use client";

import { nomSemestre } from "@/lib/lmd";
import { useState, type ReactNode } from "react";
import { Building2, CalendarRange, DoorOpen, Pencil, Plus, School, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { LIBELLE_NIVEAU, NIVEAUX } from "@/lib/domain";
import { formatDate } from "@/lib/dates";

type Edition =
  | { type: "departement"; id?: string; valeurs: { nom: string; chefId: string } }
  | { type: "classe"; id?: string; valeurs: { nom: string; filiere: string; niveau: string; departementId: string; codeMatricule: string } }
  | { type: "salle"; id?: string; valeurs: { nom: string; capacite: string; batiment: string } }
  | { type: "annee"; id?: string; valeurs: { libelle: string; dateDebut: string; dateFin: string } }
  | { type: "semestre"; id?: string; valeurs: { anneeId: string; libelle: string; cycle: string; ordre: string; dateDebut: string; dateFin: string } };

const RESSOURCE = { departement: "departements", classe: "classes", salle: "salles", annee: "annees", semestre: "semestres" } as const;
const LIBELLE = { departement: "département", classe: "classe", salle: "salle", annee: "année académique", semestre: "semestre" } as const;

export type TypeElement = Edition["type"];

function Section({ titre, icone, onAjouter, children }: { titre: string; icone: ReactNode; onAjouter?: () => void; children: ReactNode }) {
  return (
    <Card className="flex flex-col p-0">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
        <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold text-ink">
          {icone} {titre}
        </h2>
        {onAjouter && (
          <Bouton taille="sm" variante="secondaire" icone={<Plus size={13} />} onClick={onAjouter}>
            Ajouter
          </Bouton>
        )}
      </div>
      <ul className="divide-y divide-line">{children}</ul>
    </Card>
  );
}

function Ligne({ titre, detail, onModifier, onSupprimer }: { titre: string; detail: string; onModifier?: () => void; onSupprimer?: () => void }) {
  return (
    <li className="flex items-center gap-2 px-4 py-3 sm:gap-3 sm:px-5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{titre}</p>
        <p className="truncate text-xs text-ink-muted">{detail}</p>
      </div>
      {onModifier && (
        <button type="button" onClick={onModifier} aria-label={`Modifier ${titre}`} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
          <Pencil size={14} />
        </button>
      )}
      {onSupprimer && (
        <button type="button" onClick={onSupprimer} aria-label={`Supprimer ${titre}`} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger">
          <Trash2 size={14} />
        </button>
      )}
    </li>
  );
}

/**
 * Structure académique : départements, classes, salles, années académiques et semestres. Partagée
 * par deux espaces (RG14) : la division des affaires pédagogiques gère départements, années et semestres et consulte
 * les classes et les salles ; la division de la scolarité et des examens gère les classes et les salles.
 * `sections` : ce qui s'affiche ; `modifiables` : ce que cet espace peut ajouter, modifier ou supprimer.
 * L'`ordre` d'un semestre (1er/2e de l'année) sert à dériver son numéro LMD par niveau (S1/S7/…, voir `lib/lmd.ts`).
 */
export function GestionStructure({
  titre,
  cas,
  description,
  sections,
  modifiables,
}: {
  titre: string;
  cas?: string;
  description: string;
  sections: TypeElement[];
  modifiables: TypeElement[];
}) {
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
            : edition.type === "departement"
              ? edition.id
                ? { nom: edition.valeurs.nom, chefId: edition.valeurs.chefId || null }
                : { nom: edition.valeurs.nom }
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

  const nomDepartement = (id: string) => referentiel.departements.find((d) => d.id === id)?.nom ?? "-";
  const nomChef = (id?: string | null) => {
    const e = id ? referentiel.enseignants.find((x) => x.id === id) : undefined;
    return e ? `${e.prenom} ${e.nom}` : null;
  };

  const voit = (t: TypeElement) => sections.includes(t);
  /** Actions d'une section : `undefined` en lecture seule (aucun bouton). */
  const actions = (t: TypeElement) => modifiables.includes(t);

  return (
    <div>
      <PageHeader titre={titre} cas={cas} description={description} />
      {/* `grid-cols-1` (= minmax(0, 1fr)) : sans lui, une ligne au texte long élargissait la carte au-delà de l'écran. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {voit("departement") && (
        <Section titre="Départements" icone={<Building2 size={17} className="text-accent" />} onAjouter={actions("departement") ? () => setEdition({ type: "departement", valeurs: { nom: "", chefId: "" } }) : undefined}>
          {referentiel.departements.map((d) => (
            <Ligne
              key={d.id}
              titre={d.nom}
              detail={`${nomChef(d.chefId) ? `Chef : ${nomChef(d.chefId)} · ` : ""}${referentiel.enseignants.filter((e) => e.departementId === d.id).length} enseignant(s) · ${referentiel.classes.filter((c) => c.departementId === d.id).length} classe(s) · ${(referentiel.unites ?? []).filter((u) => u.departementId === d.id).length} UE · ${referentiel.ues.filter((u) => u.departementId === d.id).length} ECUE`}
              onModifier={actions("departement") ? () => setEdition({ type: "departement", id: d.id, valeurs: { nom: d.nom, chefId: d.chefId ?? "" } }) : undefined}
              onSupprimer={actions("departement") ? () => supprimer("departement", d.id) : undefined}
            />
          ))}
        </Section>
        )}
        {voit("classe") && (
        <Section
          titre="Classes"
          icone={<School size={17} className="text-accent" />}
          onAjouter={actions("classe") ? () => setEdition({ type: "classe", valeurs: { nom: "", filiere: "", niveau: "L1", departementId: referentiel.departements[0]?.id ?? "", codeMatricule: "" } }) : undefined}
        >
          {referentiel.classes.map((c) => (
            <Ligne
              key={c.id}
              titre={c.nom}
              detail={`${c.niveau} · ${c.filiere} · ${nomDepartement(c.departementId)}`}
              onModifier={actions("classe") ? () => setEdition({ type: "classe", id: c.id, valeurs: { nom: c.nom, filiere: c.filiere, niveau: c.niveau, departementId: c.departementId, codeMatricule: c.codeMatricule ?? "" } }) : undefined}
              onSupprimer={actions("classe") ? () => supprimer("classe", c.id) : undefined}
            />
          ))}
        </Section>
        )}
        {voit("salle") && (
        <Section titre="Salles" icone={<DoorOpen size={17} className="text-accent" />} onAjouter={actions("salle") ? () => setEdition({ type: "salle", valeurs: { nom: "", capacite: "40", batiment: "" } }) : undefined}>
          {referentiel.salles.map((s) => (
            <Ligne
              key={s.id}
              titre={s.nom}
              detail={`${s.capacite} places · ${s.batiment}`}
              onModifier={actions("salle") ? () => setEdition({ type: "salle", id: s.id, valeurs: { nom: s.nom, capacite: String(s.capacite), batiment: s.batiment } }) : undefined}
              onSupprimer={actions("salle") ? () => supprimer("salle", s.id) : undefined}
            />
          ))}
        </Section>
        )}
        {voit("annee") && (
        <Section
          titre="Années académiques"
          icone={<CalendarRange size={17} className="text-accent" />}
          onAjouter={actions("annee") ? () => setEdition({ type: "annee", valeurs: { libelle: "", dateDebut: "", dateFin: "" } }) : undefined}
        >
          {referentiel.annees.map((a) => (
            <Ligne
              key={a.id}
              titre={a.libelle}
              detail={`Du ${formatDate(a.dateDebut)} au ${formatDate(a.dateFin)}${a.id === referentiel.anneeCouranteId ? " · en cours" : ""}`}
              onModifier={actions("annee") ? () => setEdition({ type: "annee", id: a.id, valeurs: { libelle: a.libelle, dateDebut: a.dateDebut, dateFin: a.dateFin } }) : undefined}
              onSupprimer={actions("annee") ? () => supprimer("annee", a.id) : undefined}
            />
          ))}
        </Section>
        )}
        {voit("semestre") && (
        <Section
          titre="Semestres"
          icone={<CalendarRange size={17} className="text-accent" />}
          onAjouter={actions("semestre") ? () => setEdition({ type: "semestre", valeurs: { anneeId: referentiel.anneeCouranteId ?? referentiel.annees[0]?.id ?? "", libelle: "", cycle: "licence", ordre: "1", dateDebut: "", dateFin: "" } }) : undefined}
        >
          {referentiel.semestres.map((s) => (
            <Ligne
              key={s.id}
              titre={nomSemestre(s)}
              detail={`${referentiel.annees.find((a) => a.id === s.anneeId)?.libelle ?? "-"} · ordre ${s.ordre} · du ${formatDate(s.dateDebut)} au ${formatDate(s.dateFin)}`}
              onModifier={actions("semestre") ? () => setEdition({ type: "semestre", id: s.id, valeurs: { anneeId: s.anneeId, libelle: s.libelle, cycle: s.cycle, ordre: String(s.ordre), dateDebut: s.dateDebut, dateFin: s.dateFin } }) : undefined}
              onSupprimer={actions("semestre") ? () => supprimer("semestre", s.id) : undefined}
            />
          ))}
        </Section>
        )}
      </div>

      <Modal open={edition !== null} onClose={() => setEdition(null)} title={edition ? `${edition.id ? "Modifier" : "Nouveau/nouvelle"} ${LIBELLE[edition.type]}` : ""}>
        {edition?.type === "departement" && (
          <div>
            <FormField label="Nom">
              <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} />
            </FormField>
            {edition.id && (
              <FormField label="Chef de département" className="mt-4">
                <Select
                  value={edition.valeurs.chefId}
                  onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, chefId: v } })}
                  options={[
                    { value: "", label: "- Aucun -" },
                    ...referentiel.enseignants.filter((e) => e.departementId === edition.id).map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom}` })),
                  ]}
                />
                <p className="text-xs text-ink-muted">Seuls les enseignants rattachés à ce département sont proposés (rattachement depuis la page Enseignants).</p>
              </FormField>
            )}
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
              <Select value={edition.valeurs.niveau} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, niveau: v } })} options={NIVEAUX.map((n) => ({ value: n, label: LIBELLE_NIVEAU[n] }))} />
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
