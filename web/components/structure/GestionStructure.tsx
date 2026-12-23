"use client";

import { useState, type ReactNode } from "react";
import { DoorOpen, GitBranch, GraduationCap, Layers3, Pencil, Plus, School, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useConfirmation } from "@/components/ui/Confirmation";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { abregeNiveau, detailClasse, libelleNumero, niveauxTries, semestresDuParcours } from "@/lib/lmd";

type Edition =
  | { type: "cycle"; id?: string; valeurs: { nom: string } }
  | { type: "filiere"; id?: string; valeurs: { nom: string; code: string; cycleId: string } }
  | { type: "parcours"; id?: string; valeurs: { nom: string; filiereId: string; troncCommun: boolean; niveauIds: string[] } }
  | { type: "classe"; id?: string; valeurs: { nom: string; codeMatricule: string; parcoursId: string; niveauId: string; salleId: string } }
  | { type: "salle"; id?: string; valeurs: { nom: string; capacite: string; batiment: string } };

const RESSOURCE = { cycle: "cycles", filiere: "filieres", parcours: "parcours", classe: "classes", salle: "salles" } as const;
const NOUVEAU = { cycle: "Nouveau cycle", filiere: "Nouvelle filière", parcours: "Nouveau parcours", classe: "Nouvelle classe", salle: "Nouvelle salle" } as const;
const MODIFIER = { cycle: "Modifier le cycle", filiere: "Modifier la filière", parcours: "Modifier le parcours", classe: "Modifier la classe", salle: "Modifier la salle" } as const;
const ENREGISTRE = { cycle: "Cycle enregistré.", filiere: "Filière enregistrée.", parcours: "Parcours enregistré.", classe: "Classe enregistrée.", salle: "Salle enregistrée." } as const;
const SUPPRIME = { cycle: "Cycle supprimé.", filiere: "Filière supprimée.", parcours: "Parcours supprimé.", classe: "Classe supprimée.", salle: "Salle supprimée." } as const;

export type TypeElement = Edition["type"];

function Section({ titre, icone, onAjouter, vide, children }: { titre: string; icone: ReactNode; onAjouter?: () => void; vide: string; children: ReactNode[] }) {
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
      <ul className="divide-y divide-line">{children.length > 0 ? children : <li className="px-4 py-3 text-sm text-ink-muted sm:px-5">{vide}</li>}</ul>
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
 * Structure LMD et locaux, partagée par deux espaces :
 *  - la division des affaires pédagogiques saisit les cycles, les filières et les parcours (avec les niveaux que
 *    chacun couvre : l'API crée les semestres du parcours pour ces niveaux) et consulte les classes et les salles ;
 *  - la division de la scolarité et des examens crée les classes (un parcours à un niveau, dans sa salle) et les salles.
 * `sections` : ce qui s'affiche ; `modifiables` : ce que cet espace peut ajouter, modifier ou supprimer.
 * Les niveaux (Licence 1 à Master 2) forment un catalogue fixe ; les semestres appartiennent chacun à un parcours et
 * se créent avec lui : ils ne se saisissent pas un par un.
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
  const confirmer = useConfirmation();
  const { referentiel, rafraichir } = useReferentiel();
  const [edition, setEdition] = useState<Edition | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (!referentiel) return <Chargement />;
  const niveaux = niveauxTries(referentiel);

  const corpsDe = (e: Edition): Record<string, unknown> => {
    switch (e.type) {
      case "salle":
        return { ...e.valeurs, capacite: Number(e.valeurs.capacite) };
      case "classe":
        return { ...e.valeurs, codeMatricule: e.valeurs.codeMatricule.trim() || null };
      default:
        return e.valeurs;
    }
  };

  const enregistrer = async () => {
    if (!edition) return;
    setEnCours(true);
    try {
      await api(edition.id ? `${RESSOURCE[edition.type]}/${edition.id}` : RESSOURCE[edition.type], { methode: edition.id ? "PATCH" : "POST", corps: corpsDe(edition) });
      notifier(ENREGISTRE[edition.type]);
      setEdition(null);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const supprimer = async (type: TypeElement, id: string, nom: string) => {
    const ok = await confirmer({ titre: `Supprimer « ${nom} » ?`, texte: <>La suppression est refusée tant que des éléments en dépendent.</>, bouton: "Supprimer", danger: true });
    if (!ok) return;
    try {
      await api(`${RESSOURCE[type]}/${id}`, { methode: "DELETE" });
      notifier(SUPPRIME[type]);
      rafraichir();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    }
  };

  const voit = (t: TypeElement) => sections.includes(t);
  const peut = (t: TypeElement) => modifiables.includes(t);
  const nomCycle = (id: string) => referentiel.cycles.find((c) => c.id === id)?.nom ?? "-";
  const nomFiliere = (id: string) => referentiel.filieres.find((f) => f.id === id)?.nom ?? "-";
  const niveauxCouverts = (ids: string[]) =>
    niveaux
      .filter((n) => ids.includes(n.id))
      .map((n) => abregeNiveau(n))
      .join(", ") || "aucun niveau";
  /** « S1 à S6 » : les semestres propres au parcours. */
  const semestresCouverts = (parcoursId: string) => {
    const liste = semestresDuParcours(referentiel, parcoursId);
    if (liste.length === 0) return "aucun semestre";
    return liste.length === 1 ? libelleNumero(liste[0].numero) : `${libelleNumero(liste[0].numero)} à ${libelleNumero(liste[liste.length - 1].numero)}`;
  };
  const nomSalle = (id: string | null | undefined) => referentiel.salles.find((s) => s.id === id)?.nom;
  const classesDeLaSalle = (id: string) => referentiel.classes.filter((c) => c.salleId === id).length;
  const parcoursTries = [...referentiel.parcours].sort((a, b) => nomFiliere(a.filiereId).localeCompare(nomFiliere(b.filiereId), "fr") || a.nom.localeCompare(b.nom, "fr"));
  const optionsParcours = parcoursTries.map((p) => ({ value: p.id, label: `${nomFiliere(p.filiereId)} · ${p.nom}` }));

  /** Niveaux proposés pour une classe : ceux que couvre son parcours (règle de gestion). */
  const niveauxDuParcours = (parcoursId: string) => {
    const p = referentiel.parcours.find((x) => x.id === parcoursId);
    return niveaux.filter((n) => p?.niveauIds.includes(n.id));
  };

  return (
    <div>
      <PageHeader titre={titre} cas={cas} description={description} />
      {/* `grid-cols-1` (= minmax(0, 1fr)) : sans lui, une ligne au texte long élargissait la carte au-delà de l'écran. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {voit("cycle") && (
          <Section titre="Cycles" icone={<Layers3 size={17} className="text-accent" />} vide="Aucun cycle : commencez par Licence et Master." onAjouter={peut("cycle") ? () => setEdition({ type: "cycle", valeurs: { nom: "" } }) : undefined}>
            {referentiel.cycles.map((c) => (
              <Ligne
                key={c.id}
                titre={c.nom}
                detail={`${referentiel.filieres.filter((f) => f.cycleId === c.id).length} filière(s)`}
                onModifier={peut("cycle") ? () => setEdition({ type: "cycle", id: c.id, valeurs: { nom: c.nom } }) : undefined}
                onSupprimer={peut("cycle") ? () => supprimer("cycle", c.id, c.nom) : undefined}
              />
            ))}
          </Section>
        )}
        {voit("filiere") && (
          <Section
            titre="Filières"
            icone={<GraduationCap size={17} className="text-accent" />}
            vide="Aucune filière."
            onAjouter={peut("filiere") ? () => setEdition({ type: "filiere", valeurs: { nom: "", code: "", cycleId: referentiel.cycles[0]?.id ?? "" } }) : undefined}
          >
            {referentiel.filieres.map((f) => (
              <Ligne
                key={f.id}
                titre={`${f.nom} (${f.code})`}
                detail={`${nomCycle(f.cycleId)} · ${referentiel.parcours.filter((p) => p.filiereId === f.id).length} parcours`}
                onModifier={peut("filiere") ? () => setEdition({ type: "filiere", id: f.id, valeurs: { nom: f.nom, code: f.code, cycleId: f.cycleId } }) : undefined}
                onSupprimer={peut("filiere") ? () => supprimer("filiere", f.id, f.nom) : undefined}
              />
            ))}
          </Section>
        )}
        {voit("parcours") && (
          <Section
            titre="Parcours"
            icone={<GitBranch size={17} className="text-accent" />}
            vide="Aucun parcours."
            onAjouter={peut("parcours") ? () => setEdition({ type: "parcours", valeurs: { nom: "", filiereId: referentiel.filieres[0]?.id ?? "", troncCommun: false, niveauIds: [] } }) : undefined}
          >
            {parcoursTries.map((p) => (
              <Ligne
                key={p.id}
                titre={p.nom}
                detail={`${nomFiliere(p.filiereId)}${p.troncCommun ? " · tronc commun" : ""} · ${niveauxCouverts(p.niveauIds)} · ${semestresCouverts(p.id)}`}
                onModifier={peut("parcours") ? () => setEdition({ type: "parcours", id: p.id, valeurs: { nom: p.nom, filiereId: p.filiereId, troncCommun: p.troncCommun, niveauIds: [...p.niveauIds] } }) : undefined}
                onSupprimer={peut("parcours") ? () => supprimer("parcours", p.id, p.nom) : undefined}
              />
            ))}
          </Section>
        )}
        {voit("classe") && (
          <Section
            titre="Classes"
            icone={<School size={17} className="text-accent" />}
            vide="Aucune classe."
            onAjouter={
              peut("classe")
                ? () => {
                    const parcoursId = parcoursTries[0]?.id ?? "";
                    setEdition({ type: "classe", valeurs: { nom: "", codeMatricule: "", parcoursId, niveauId: niveauxDuParcours(parcoursId)[0]?.id ?? "", salleId: "" } });
                  }
                : undefined
            }
          >
            {[...referentiel.classes]
              .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
              .map((c) => (
                <Ligne
                  key={c.id}
                  titre={c.nom}
                  detail={`${detailClasse(referentiel, c)} · ${nomSalle(c.salleId) ?? "salle à attribuer"}${c.codeMatricule ? ` · code ${c.codeMatricule}` : ""}`}
                  onModifier={peut("classe") ? () => setEdition({ type: "classe", id: c.id, valeurs: { nom: c.nom, codeMatricule: c.codeMatricule ?? "", parcoursId: c.parcoursId, niveauId: c.niveauId, salleId: c.salleId ?? "" } }) : undefined}
                  onSupprimer={peut("classe") ? () => supprimer("classe", c.id, c.nom) : undefined}
                />
              ))}
          </Section>
        )}
        {voit("salle") && (
          <Section titre="Salles" icone={<DoorOpen size={17} className="text-accent" />} vide="Aucune salle." onAjouter={peut("salle") ? () => setEdition({ type: "salle", valeurs: { nom: "", capacite: "40", batiment: "" } }) : undefined}>
            {referentiel.salles.map((s) => (
              <Ligne
                key={s.id}
                titre={s.nom}
                detail={`${s.capacite} places · ${s.batiment}${classesDeLaSalle(s.id) ? ` · ${classesDeLaSalle(s.id)} classe(s)` : ""}`}
                onModifier={peut("salle") ? () => setEdition({ type: "salle", id: s.id, valeurs: { nom: s.nom, capacite: String(s.capacite), batiment: s.batiment } }) : undefined}
                onSupprimer={peut("salle") ? () => supprimer("salle", s.id, s.nom) : undefined}
              />
            ))}
          </Section>
        )}
      </div>

      <Modal open={edition !== null} onClose={() => setEdition(null)} title={edition ? (edition.id ? MODIFIER[edition.type] : NOUVEAU[edition.type]) : ""}>
        {edition?.type === "cycle" && (
          <FormField label="Nom">
            <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { nom: e.target.value } })} placeholder="Licence" />
          </FormField>
        )}
        {edition?.type === "filiere" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FormField label="Nom">
                <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="Informatique" />
              </FormField>
            </div>
            <FormField label="Code">
              <input className={inputClasses} value={edition.valeurs.code} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, code: e.target.value } })} placeholder="INFO" />
            </FormField>
            <FormField label="Cycle">
              <Select value={edition.valeurs.cycleId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, cycleId: v } })} placeholder="Choisir le cycle" options={referentiel.cycles.map((c) => ({ value: c.id, label: c.nom }))} />
            </FormField>
          </div>
        )}
        {edition?.type === "parcours" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="Génie logiciel" />
            </FormField>
            <FormField label="Filière">
              <Select value={edition.valeurs.filiereId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, filiereId: v } })} placeholder="Choisir la filière" options={referentiel.filieres.map((f) => ({ value: f.id, label: `${f.nom} · ${nomCycle(f.cycleId)}` }))} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Niveaux couverts">
                <div className="flex flex-wrap gap-2">
                  {niveaux.map((n) => {
                    const coche = edition.valeurs.niveauIds.includes(n.id);
                    return (
                      <label key={n.id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${coche ? "border-accent bg-accent-soft text-accent" : "border-border text-ink"}`}>
                        <input
                          type="checkbox"
                          className="accent-[var(--color-accent)]"
                          checked={coche}
                          onChange={() =>
                            setEdition({ ...edition, valeurs: { ...edition.valeurs, niveauIds: coche ? edition.valeurs.niveauIds.filter((x) => x !== n.id) : [...edition.valeurs.niveauIds, n.id] } })
                          }
                        />
                        {n.libelle}
                      </label>
                    );
                  })}
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  Chaque niveau coché donne au parcours ses deux semestres (S1 et S2 pour la Licence 1, ..., S9 et S10 pour le Master 2). Une classe de ce parcours ne peut être
                  ouverte qu&apos;à un niveau coché ici ; décocher un niveau est refusé tant qu&apos;une classe, une UE ou un semestre daté en dépend.
                </p>
              </FormField>
            </div>
            <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
              <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={edition.valeurs.troncCommun} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, troncCommun: e.target.checked } })} />
              Tronc commun de la filière
            </label>
          </div>
        )}
        {edition?.type === "classe" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="L3 Génie logiciel" />
            </FormField>
            <FormField label="Code matricule">
              <input className={inputClasses} value={edition.valeurs.codeMatricule} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, codeMatricule: e.target.value } })} placeholder="INFO3A" />
            </FormField>
            <FormField label="Parcours">
              <Select
                value={edition.valeurs.parcoursId}
                onChange={(v) => {
                  const couverts = niveauxDuParcours(v);
                  setEdition({ ...edition, valeurs: { ...edition.valeurs, parcoursId: v, niveauId: couverts.some((n) => n.id === edition.valeurs.niveauId) ? edition.valeurs.niveauId : (couverts[0]?.id ?? "") } });
                }}
                placeholder="Choisir le parcours"
                options={optionsParcours}
              />
            </FormField>
            <FormField label="Niveau">
              <Select
                value={edition.valeurs.niveauId}
                onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, niveauId: v } })}
                placeholder={edition.valeurs.parcoursId ? "Choisir le niveau" : "Choisir d'abord le parcours"}
                options={niveauxDuParcours(edition.valeurs.parcoursId).map((n) => ({ value: n.id, label: n.libelle }))}
              />
              {edition.valeurs.parcoursId && niveauxDuParcours(edition.valeurs.parcoursId).length === 0 && (
                <span className="mt-1 block text-xs text-warning">Ce parcours ne couvre encore aucun niveau : la division des affaires pédagogiques doit les indiquer.</span>
              )}
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Salle de la classe">
                <Select
                  value={edition.valeurs.salleId}
                  onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, salleId: v } })}
                  placeholder="Choisir la salle"
                  options={referentiel.salles.map((s) => ({ value: s.id, label: `${s.nom} (${s.capacite} places, ${s.batiment})` }))}
                />
                <span className="mt-1 block text-xs text-ink-muted">Toutes les séances de la classe ont lieu dans cette salle.</span>
              </FormField>
            </div>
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
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEdition(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            disabled={
              !edition ||
              (edition.type === "classe" && (!edition.valeurs.nom.trim() || !edition.valeurs.parcoursId || !edition.valeurs.niveauId || !edition.valeurs.salleId)) ||
              (edition.type === "parcours" && (!edition.valeurs.nom.trim() || !edition.valeurs.filiereId || edition.valeurs.niveauIds.length === 0)) ||
              (edition.type === "filiere" && (!edition.valeurs.nom.trim() || !edition.valeurs.code.trim() || !edition.valeurs.cycleId)) ||
              (edition.type === "cycle" && !edition.valeurs.nom.trim())
            }
            onClick={enregistrer}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
