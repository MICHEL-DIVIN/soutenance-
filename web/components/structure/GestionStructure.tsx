"use client";

import { useState, type ReactNode } from "react";
import { CalendarRange, DoorOpen, GitBranch, GraduationCap, Layers3, ListOrdered, Pencil, Plus, School, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useConfirmation } from "@/components/ui/Confirmation";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import { abregeNiveau, detailClasse, libelleNumero, niveauxTries } from "@/lib/lmd";

/** Valeurs des formulaires, en texte comme les champs de saisie ; une référence vide vaut « aucune ». */
type Edition =
  | { type: "cycle"; id?: string; valeurs: { nom: string; code: string; nbAnnees: string } }
  | { type: "filiere"; id?: string; valeurs: { nom: string; code: string } }
  | { type: "parcours"; id?: string; valeurs: { nom: string; code: string; filiereId: string; cycleId: string; troncCommun: boolean } }
  | { type: "semestre"; id?: string; valeurs: { filiereId: string; cycleId: string; niveauId: string; parcoursId: string; numero: string; code: string; libelle: string } }
  | { type: "classe"; id?: string; valeurs: { nom: string; codeMatricule: string; filiereId: string; cycleId: string; parcoursId: string; niveauId: string } }
  | { type: "classeAnnee"; id?: string; valeurs: { classeId: string; anneeId: string; salleId: string; effectifMax: string; itinerante: boolean } }
  | { type: "salle"; id?: string; valeurs: { code: string; nom: string; capacite: string; commentaire: string } };

const RESSOURCE = { cycle: "cycles", filiere: "filieres", parcours: "parcours", semestre: "semestres", classe: "classes", classeAnnee: "classes-annees", salle: "salles" } as const;
const NOUVEAU = { cycle: "Nouveau cycle", filiere: "Nouvelle filière", parcours: "Nouveau parcours", semestre: "Nouveau semestre", classe: "Nouvelle classe", classeAnnee: "Ouvrir une classe pour l'année", salle: "Nouvelle salle" } as const;
const MODIFIER = { cycle: "Modifier le cycle", filiere: "Modifier la filière", parcours: "Modifier le parcours", semestre: "Modifier le semestre", classe: "Modifier la classe", classeAnnee: "Modifier la classe de l'année", salle: "Modifier la salle" } as const;
const ENREGISTRE = { cycle: "Cycle enregistré.", filiere: "Filière enregistrée.", parcours: "Parcours enregistré.", semestre: "Semestre enregistré.", classe: "Classe enregistrée.", classeAnnee: "Classe de l'année enregistrée.", salle: "Salle enregistrée." } as const;
const SUPPRIME = { cycle: "Cycle supprimé.", filiere: "Filière supprimée.", parcours: "Parcours supprimé.", semestre: "Semestre supprimé.", classe: "Classe supprimée.", classeAnnee: "Classe retirée de l'année.", salle: "Salle supprimée." } as const;

export type TypeElement = Edition["type"];

const ouNull = (v: string) => (v.trim() ? v.trim() : null);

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
 * Structure académique et locaux, partagée par deux espaces :
 *  - la division des affaires pédagogiques saisit les cycles, les filières, les parcours et les semestres (propres à
 *    une filière, un cycle et un niveau, et au besoin à un parcours), et consulte les classes et les salles ;
 *  - la division de la scolarité et des examens crée les classes du catalogue, les ouvre pour une année (salle,
 *    effectif maximal, classe itinérante) et gère les salles.
 * `sections` : ce qui s'affiche ; `modifiables` : ce que cet espace peut ajouter, modifier ou supprimer.
 * Les niveaux (Licence 1 à Master 2) forment un catalogue fixe.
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
  const annees = [...referentiel.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut));
  const anneeParDefaut = referentiel.anneeCouranteId ?? annees[0]?.id ?? "";

  const corpsDe = (e: Edition): Record<string, unknown> => {
    switch (e.type) {
      case "cycle":
        return { nom: e.valeurs.nom.trim(), code: e.valeurs.code.trim(), nbAnnees: Number(e.valeurs.nbAnnees) };
      case "filiere":
        return { nom: e.valeurs.nom.trim(), code: e.valeurs.code.trim() };
      case "parcours":
        return { nom: e.valeurs.nom.trim(), code: e.valeurs.code.trim(), filiereId: e.valeurs.filiereId, cycleId: ouNull(e.valeurs.cycleId), troncCommun: e.valeurs.troncCommun };
      case "semestre":
        return {
          filiereId: e.valeurs.filiereId,
          cycleId: e.valeurs.cycleId,
          niveauId: e.valeurs.niveauId,
          parcoursId: ouNull(e.valeurs.parcoursId),
          numero: Number(e.valeurs.numero),
          ...(e.valeurs.code.trim() && { code: e.valeurs.code.trim() }),
          ...(e.valeurs.libelle.trim() && { libelle: e.valeurs.libelle.trim() }),
        };
      case "classe":
        return {
          nom: e.valeurs.nom.trim(),
          codeMatricule: ouNull(e.valeurs.codeMatricule),
          filiereId: ouNull(e.valeurs.filiereId),
          cycleId: ouNull(e.valeurs.cycleId),
          parcoursId: ouNull(e.valeurs.parcoursId),
          niveauId: ouNull(e.valeurs.niveauId),
        };
      case "classeAnnee": {
        const commun = { salleId: e.valeurs.itinerante ? null : ouNull(e.valeurs.salleId), effectifMax: Number(e.valeurs.effectifMax), itinerante: e.valeurs.itinerante };
        // La classe et l'année ne changent plus une fois la classe ouverte.
        return e.id ? commun : { ...commun, classeId: e.valeurs.classeId, anneeId: e.valeurs.anneeId };
      }
      case "salle":
        return { code: ouNull(e.valeurs.code) ?? undefined, nom: e.valeurs.nom.trim(), capacite: Number(e.valeurs.capacite), commentaire: ouNull(e.valeurs.commentaire) };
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
  const nomCycle = (id: string | null | undefined) => referentiel.cycles.find((c) => c.id === id)?.nom;
  const nomFiliere = (id: string | null | undefined) => referentiel.filieres.find((f) => f.id === id)?.nom ?? "-";
  const nomParcours = (id: string | null | undefined) => referentiel.parcours.find((p) => p.id === id)?.nom;
  const nomAnnee = (id: string) => referentiel.annees.find((a) => a.id === id)?.libelle ?? "-";
  const nomClasse = (id: string) => referentiel.classes.find((c) => c.id === id)?.nom ?? "-";
  const salle = (id: string | null | undefined) => referentiel.salles.find((s) => s.id === id);
  const classesAnnees = referentiel.classesAnnees ?? [];
  const classesDeLaSalle = (id: string) => classesAnnees.filter((ca) => ca.salleId === id && ca.anneeId === anneeParDefaut).length;
  const parcoursTries = [...referentiel.parcours].sort((a, b) => nomFiliere(a.filiereId).localeCompare(nomFiliere(b.filiereId), "fr") || a.nom.localeCompare(b.nom, "fr"));
  const semestresTries = [...referentiel.semestres].sort((a, b) => a.numero - b.numero || a.code.localeCompare(b.code, "fr"));
  const optionsCycles = referentiel.cycles.map((c) => ({ value: c.id, label: c.nom }));
  const optionsFilieres = referentiel.filieres.map((f) => ({ value: f.id, label: `${f.nom} (${f.code})` }));
  /** Parcours d'une filière (et du cycle choisi, quand le parcours en indique un), avec l'option « aucun ». */
  const optionsParcoursDe = (filiereId: string, cycleId: string, aucun: string) => [
    { value: "", label: aucun },
    ...parcoursTries.filter((p) => p.filiereId === filiereId && (!cycleId || !p.cycleId || p.cycleId === cycleId)).map((p) => ({ value: p.id, label: p.nom })),
  ];
  /** Numéros possibles d'un semestre à un niveau : S5 et S6 pour la Licence 3 (ordre 3). */
  const numerosDuNiveau = (niveauId: string) => {
    const n = niveaux.find((x) => x.id === niveauId);
    return n ? [2 * n.ordre - 1, 2 * n.ordre] : [];
  };
  const effectifParDefaut = (salleId: string) => String(salle(salleId)?.capacite ?? 30);

  return (
    <div>
      <PageHeader titre={titre} cas={cas} description={description} />
      {/* `grid-cols-1` (= minmax(0, 1fr)) : sans lui, une ligne au texte long élargissait la carte au-delà de l'écran. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {voit("cycle") && (
          <Section
            titre="Cycles"
            icone={<Layers3 size={17} className="text-accent" />}
            vide="Aucun cycle : commencez par Licence et Master."
            onAjouter={peut("cycle") ? () => setEdition({ type: "cycle", valeurs: { nom: "", code: "", nbAnnees: "3" } }) : undefined}
          >
            {referentiel.cycles.map((c) => (
              <Ligne
                key={c.id}
                titre={`${c.nom} (${c.code})`}
                detail={`${c.nbAnnees} année(s) · ${referentiel.parcours.filter((p) => p.cycleId === c.id).length} parcours`}
                onModifier={peut("cycle") ? () => setEdition({ type: "cycle", id: c.id, valeurs: { nom: c.nom, code: c.code, nbAnnees: String(c.nbAnnees) } }) : undefined}
                onSupprimer={peut("cycle") ? () => supprimer("cycle", c.id, c.nom) : undefined}
              />
            ))}
          </Section>
        )}
        {voit("filiere") && (
          <Section titre="Filières" icone={<GraduationCap size={17} className="text-accent" />} vide="Aucune filière." onAjouter={peut("filiere") ? () => setEdition({ type: "filiere", valeurs: { nom: "", code: "" } }) : undefined}>
            {referentiel.filieres.map((f) => (
              <Ligne
                key={f.id}
                titre={`${f.nom} (${f.code})`}
                detail={`${referentiel.parcours.filter((p) => p.filiereId === f.id).length} parcours · ${referentiel.semestres.filter((s) => s.filiereId === f.id).length} semestre(s)`}
                onModifier={peut("filiere") ? () => setEdition({ type: "filiere", id: f.id, valeurs: { nom: f.nom, code: f.code } }) : undefined}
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
            onAjouter={peut("parcours") ? () => setEdition({ type: "parcours", valeurs: { nom: "", code: "", filiereId: referentiel.filieres[0]?.id ?? "", cycleId: "", troncCommun: false } }) : undefined}
          >
            {parcoursTries.map((p) => (
              <Ligne
                key={p.id}
                titre={`${p.nom} (${p.code})`}
                detail={`${nomFiliere(p.filiereId)} · ${nomCycle(p.cycleId) ?? "tous cycles"}${p.troncCommun ? " · tronc commun" : ""}`}
                onModifier={
                  peut("parcours") ? () => setEdition({ type: "parcours", id: p.id, valeurs: { nom: p.nom, code: p.code, filiereId: p.filiereId, cycleId: p.cycleId ?? "", troncCommun: p.troncCommun } }) : undefined
                }
                onSupprimer={peut("parcours") ? () => supprimer("parcours", p.id, p.nom) : undefined}
              />
            ))}
          </Section>
        )}
        {voit("semestre") && (
          <Section
            titre="Semestres"
            icone={<ListOrdered size={17} className="text-accent" />}
            vide="Aucun semestre."
            onAjouter={
              peut("semestre")
                ? () => {
                    const niveauId = niveaux[0]?.id ?? "";
                    setEdition({
                      type: "semestre",
                      valeurs: { filiereId: referentiel.filieres[0]?.id ?? "", cycleId: referentiel.cycles[0]?.id ?? "", niveauId, parcoursId: "", numero: String(numerosDuNiveau(niveauId)[0] ?? 1), code: "", libelle: "" },
                    });
                  }
                : undefined
            }
          >
            {semestresTries.map((s) => (
              <Ligne
                key={s.id}
                titre={`${s.code} · ${s.libelle}`}
                detail={`${libelleNumero(s.numero)} · ${abregeNiveau(niveaux.find((n) => n.id === s.niveauId))} · ${nomFiliere(s.filiereId)} · ${nomParcours(s.parcoursId) ?? "commun à la filière"}`}
                onModifier={
                  peut("semestre")
                    ? () =>
                        setEdition({
                          type: "semestre",
                          id: s.id,
                          valeurs: { filiereId: s.filiereId, cycleId: s.cycleId, niveauId: s.niveauId, parcoursId: s.parcoursId ?? "", numero: String(s.numero), code: s.code, libelle: s.libelle },
                        })
                    : undefined
                }
                onSupprimer={peut("semestre") ? () => supprimer("semestre", s.id, s.code) : undefined}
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
                ? () => setEdition({ type: "classe", valeurs: { nom: "", codeMatricule: "", filiereId: referentiel.filieres[0]?.id ?? "", cycleId: referentiel.cycles[0]?.id ?? "", parcoursId: "", niveauId: niveaux[0]?.id ?? "" } })
                : undefined
            }
          >
            {[...referentiel.classes]
              .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
              .map((c) => (
                <Ligne
                  key={c.id}
                  titre={c.nom}
                  detail={`${nomFiliere(c.filiereId)} · ${detailClasse(referentiel, c)}${c.codeMatricule ? ` · code ${c.codeMatricule}` : ""}`}
                  onModifier={
                    peut("classe")
                      ? () =>
                          setEdition({
                            type: "classe",
                            id: c.id,
                            valeurs: { nom: c.nom, codeMatricule: c.codeMatricule ?? "", filiereId: c.filiereId ?? "", cycleId: c.cycleId ?? "", parcoursId: c.parcoursId ?? "", niveauId: c.niveauId ?? "" },
                          })
                      : undefined
                  }
                  onSupprimer={peut("classe") ? () => supprimer("classe", c.id, c.nom) : undefined}
                />
              ))}
          </Section>
        )}
        {voit("classeAnnee") && (
          <Section
            titre="Classes de l'année"
            icone={<CalendarRange size={17} className="text-accent" />}
            vide="Aucune classe ouverte."
            onAjouter={
              peut("classeAnnee")
                ? () => setEdition({ type: "classeAnnee", valeurs: { classeId: referentiel.classes[0]?.id ?? "", anneeId: anneeParDefaut, salleId: "", effectifMax: "30", itinerante: false } })
                : undefined
            }
          >
            {[...classesAnnees]
              .sort((a, b) => b.anneeId.localeCompare(a.anneeId) || a.libelle.localeCompare(b.libelle, "fr"))
              .map((ca) => {
                const s = salle(ca.salleId);
                return (
                  <Ligne
                    key={ca.id}
                    titre={`${ca.libelle} · ${nomAnnee(ca.anneeId)}`}
                    detail={`${s ? `salle ${s.nom}` : ca.itinerante ? "itinérante" : "salle à attribuer"} · ${ca.effectifMax} place(s)${ca.actif ? "" : " · fermée"}`}
                    onModifier={
                      peut("classeAnnee")
                        ? () => setEdition({ type: "classeAnnee", id: ca.id, valeurs: { classeId: ca.classeId, anneeId: ca.anneeId, salleId: ca.salleId ?? "", effectifMax: String(ca.effectifMax), itinerante: ca.itinerante } })
                        : undefined
                    }
                    onSupprimer={peut("classeAnnee") ? () => supprimer("classeAnnee", ca.id, `${ca.libelle} (${nomAnnee(ca.anneeId)})`) : undefined}
                  />
                );
              })}
          </Section>
        )}
        {voit("salle") && (
          <Section titre="Salles" icone={<DoorOpen size={17} className="text-accent" />} vide="Aucune salle." onAjouter={peut("salle") ? () => setEdition({ type: "salle", valeurs: { code: "", nom: "", capacite: "40", commentaire: "" } }) : undefined}>
            {referentiel.salles.map((s) => (
              <Ligne
                key={s.id}
                titre={`${s.nom} (${s.code})`}
                detail={`${s.capacite} places${s.commentaire ? ` · ${s.commentaire}` : ""}${classesDeLaSalle(s.id) ? ` · ${classesDeLaSalle(s.id)} classe(s) cette année` : ""}`}
                onModifier={peut("salle") ? () => setEdition({ type: "salle", id: s.id, valeurs: { code: s.code, nom: s.nom, capacite: String(s.capacite), commentaire: s.commentaire ?? "" } }) : undefined}
                onSupprimer={peut("salle") ? () => supprimer("salle", s.id, s.nom) : undefined}
              />
            ))}
          </Section>
        )}
      </div>

      <Modal open={edition !== null} onClose={() => setEdition(null)} title={edition ? (edition.id ? MODIFIER[edition.type] : NOUVEAU[edition.type]) : ""}>
        {edition?.type === "cycle" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="Licence" />
            </FormField>
            <FormField label="Code">
              <input maxLength={30} className={inputClasses} value={edition.valeurs.code} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, code: e.target.value } })} placeholder="LIC" />
            </FormField>
            <FormField label="Nombre d'années">
              <input type="number" min={1} max={8} className={inputClasses} value={edition.valeurs.nbAnnees} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nbAnnees: e.target.value } })} />
            </FormField>
          </div>
        )}
        {edition?.type === "filiere" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="Informatique" />
            </FormField>
            <FormField label="Code">
              <input maxLength={30} className={inputClasses} value={edition.valeurs.code} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, code: e.target.value } })} placeholder="INFO" />
            </FormField>
          </div>
        )}
        {edition?.type === "parcours" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="Génie logiciel" />
            </FormField>
            <FormField label="Code">
              <input maxLength={30} className={inputClasses} value={edition.valeurs.code} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, code: e.target.value } })} placeholder="GL-LIC" />
            </FormField>
            <FormField label="Filière">
              <Select value={edition.valeurs.filiereId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, filiereId: v } })} placeholder="Choisir la filière" options={optionsFilieres} />
            </FormField>
            <FormField label="Cycle">
              <Select value={edition.valeurs.cycleId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, cycleId: v } })} options={[{ value: "", label: "Tous les cycles" }, ...optionsCycles]} />
            </FormField>
            <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
              <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={edition.valeurs.troncCommun} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, troncCommun: e.target.checked } })} />
              Tronc commun de la filière
            </label>
          </div>
        )}
        {edition?.type === "semestre" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Filière">
              <Select value={edition.valeurs.filiereId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, filiereId: v, parcoursId: "" } })} placeholder="Choisir la filière" options={optionsFilieres} />
            </FormField>
            <FormField label="Cycle">
              <Select value={edition.valeurs.cycleId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, cycleId: v } })} placeholder="Choisir le cycle" options={optionsCycles} />
            </FormField>
            <FormField label="Niveau">
              <Select
                value={edition.valeurs.niveauId}
                onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, niveauId: v, numero: String(numerosDuNiveau(v)[0] ?? edition.valeurs.numero) } })}
                placeholder="Choisir le niveau"
                options={niveaux.map((n) => ({ value: n.id, label: n.libelle }))}
              />
            </FormField>
            <FormField label="Numéro">
              <Select
                value={edition.valeurs.numero}
                onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, numero: v } })}
                options={numerosDuNiveau(edition.valeurs.niveauId).map((n) => ({ value: String(n), label: libelleNumero(n) }))}
              />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Parcours">
                <Select
                  value={edition.valeurs.parcoursId}
                  onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, parcoursId: v } })}
                  options={optionsParcoursDe(edition.valeurs.filiereId, edition.valeurs.cycleId, "Commun à la filière")}
                />
              </FormField>
            </div>
            <FormField label="Code (facultatif)">
              <input maxLength={30} className={inputClasses} value={edition.valeurs.code} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, code: e.target.value } })} placeholder="Calculé s'il est vide" />
            </FormField>
            <FormField label="Libellé (facultatif)">
              <input maxLength={120} className={inputClasses} value={edition.valeurs.libelle} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, libelle: e.target.value } })} placeholder="Semestre 5" />
            </FormField>
          </div>
        )}
        {edition?.type === "classe" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} placeholder="L3 Génie logiciel" />
            </FormField>
            <FormField label="Code matricule">
              <input maxLength={2} className={inputClasses} value={edition.valeurs.codeMatricule} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, codeMatricule: e.target.value } })} placeholder="INFO3A" />
            </FormField>
            <FormField label="Filière">
              <Select value={edition.valeurs.filiereId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, filiereId: v, parcoursId: "" } })} options={[{ value: "", label: "Aucune" }, ...optionsFilieres]} />
            </FormField>
            <FormField label="Cycle">
              <Select value={edition.valeurs.cycleId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, cycleId: v } })} options={[{ value: "", label: "Aucun" }, ...optionsCycles]} />
            </FormField>
            <FormField label="Niveau">
              <Select value={edition.valeurs.niveauId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, niveauId: v } })} options={[{ value: "", label: "Aucun" }, ...niveaux.map((n) => ({ value: n.id, label: n.libelle }))]} />
            </FormField>
            <FormField label="Parcours">
              <Select
                value={edition.valeurs.parcoursId}
                onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, parcoursId: v } })}
                options={optionsParcoursDe(edition.valeurs.filiereId, edition.valeurs.cycleId, "Aucun")}
              />
            </FormField>
            <span className="text-xs text-ink-muted sm:col-span-2">La salle et l&apos;effectif se fixent chaque année, en ouvrant la classe pour l&apos;année.</span>
          </div>
        )}
        {edition?.type === "classeAnnee" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Classe">
              {edition.id ? (
                <input className={inputClasses} value={nomClasse(edition.valeurs.classeId)} disabled />
              ) : (
                <Select value={edition.valeurs.classeId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, classeId: v } })} placeholder="Choisir la classe" options={referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))} />
              )}
            </FormField>
            <FormField label="Année">
              {edition.id ? (
                <input className={inputClasses} value={nomAnnee(edition.valeurs.anneeId)} disabled />
              ) : (
                <Select value={edition.valeurs.anneeId} onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, anneeId: v } })} options={annees.map((a) => ({ value: a.id, label: a.libelle }))} />
              )}
            </FormField>
            <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
              <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={edition.valeurs.itinerante} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, itinerante: e.target.checked } })} />
              Classe itinérante (sans salle attitrée)
            </label>
            {!edition.valeurs.itinerante && (
              <FormField label="Salle">
                <Select
                  value={edition.valeurs.salleId}
                  onChange={(v) => setEdition({ ...edition, valeurs: { ...edition.valeurs, salleId: v, effectifMax: edition.id ? edition.valeurs.effectifMax : effectifParDefaut(v) } })}
                  options={[{ value: "", label: "À attribuer" }, ...referentiel.salles.map((s) => ({ value: s.id, label: `${s.nom} (${s.capacite} places)` }))]}
                />
              </FormField>
            )}
            <FormField label="Effectif maximal">
              <input type="number" min={0} className={inputClasses} value={edition.valeurs.effectifMax} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, effectifMax: e.target.value } })} />
            </FormField>
            <span className="text-xs text-ink-muted sm:col-span-2">Les séances de la classe ont lieu dans sa salle de l&apos;année ; les inscriptions, l&apos;emploi du temps et le bureau de classe s&apos;y rattachent.</span>
          </div>
        )}
        {edition?.type === "salle" && (
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Code">
              <input maxLength={30} className={inputClasses} value={edition.valeurs.code} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, code: e.target.value } })} placeholder="A101" />
            </FormField>
            <FormField label="Nom">
              <input maxLength={120} className={inputClasses} value={edition.valeurs.nom} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, nom: e.target.value } })} />
            </FormField>
            <FormField label="Capacité">
              <input type="number" min={1} className={inputClasses} value={edition.valeurs.capacite} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, capacite: e.target.value } })} />
            </FormField>
            <div className="sm:col-span-3">
              <FormField label="Commentaire">
                <input maxLength={500} className={inputClasses} value={edition.valeurs.commentaire} onChange={(e) => setEdition({ ...edition, valeurs: { ...edition.valeurs, commentaire: e.target.value } })} placeholder="Bâtiment, étage, équipement" />
              </FormField>
            </div>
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
              (edition.type === "cycle" && (!edition.valeurs.nom.trim() || !edition.valeurs.code.trim() || !(Number(edition.valeurs.nbAnnees) >= 1))) ||
              (edition.type === "filiere" && (!edition.valeurs.nom.trim() || !edition.valeurs.code.trim())) ||
              (edition.type === "parcours" && (!edition.valeurs.nom.trim() || !edition.valeurs.code.trim() || !edition.valeurs.filiereId)) ||
              (edition.type === "semestre" && (!edition.valeurs.filiereId || !edition.valeurs.cycleId || !edition.valeurs.niveauId || !edition.valeurs.numero)) ||
              (edition.type === "classe" && !edition.valeurs.nom.trim()) ||
              (edition.type === "classeAnnee" && (!edition.valeurs.classeId || !edition.valeurs.anneeId || !(Number(edition.valeurs.effectifMax) >= 0) || edition.valeurs.effectifMax === "")) ||
              (edition.type === "salle" && (!edition.valeurs.nom.trim() || !(Number(edition.valeurs.capacite) >= 1)))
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
