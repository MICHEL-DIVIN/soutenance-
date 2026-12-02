"use client";

import { Fragment, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, BookOpenCheck, ChevronRight, CornerDownRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import type { Chapitre, UE } from "@/lib/domain";

type EditionUE = { id?: string; nom: string; volumeHoraire: string; departementId: string; titulaireId: string };
type EditionChapitre = { id?: string; ueId: string; parentId: string | null; titre: string; objectifPedagogique: string };

/** CU10 — UE, découpage en chapitres et affectation des enseignants titulaires (« qui enseigne quoi »). */
export default function PageUEs() {
  const notifier = useToast();
  const { referentiel, rafraichir } = useReferentiel();
  const [ueSelectionnee, setUeSelectionnee] = useState<string | null>(null);
  const [editionUE, setEditionUE] = useState<EditionUE | null>(null);
  const [editionChapitre, setEditionChapitre] = useState<EditionChapitre | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (!referentiel) return <Chargement />;

  const executer = async (fn: () => Promise<unknown>, message: string) => {
    setEnCours(true);
    try {
      await fn();
      notifier(message);
      rafraichir();
      return true;
    } catch (e) {
      notifier(messageErreur(e), "danger");
      return false;
    } finally {
      setEnCours(false);
    }
  };

  const affecter = (ue: UE, titulaireId: string) =>
    executer(() => api(`ues/${ue.id}`, { methode: "PATCH", corps: { titulaireId: titulaireId || null } }), titulaireId ? `Titulaire affecté à ${ue.nom}.` : `${ue.nom} n'a plus de titulaire.`);

  const ue = referentiel.ues.find((u) => u.id === ueSelectionnee) ?? null;
  const chapitres = referentiel.chapitres.filter((c) => c.ueId === ue?.id);
  const racines = chapitres.filter((c) => !c.parentId).sort((a, b) => a.ordre - b.ordre);
  const enseignants = referentiel.enseignants.map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom} — ${e.specialite}` }));
  const sansTitulaire = referentiel.ues.filter((u) => !u.titulaireId).length;
  const avecTitulaire = referentiel.ues.length - sansTitulaire;
  const ligneChapitre = (c: Chapitre, sous = false) => (
    <li key={c.id} className={`flex items-center gap-2 rounded-md border border-line px-3 py-2.5 ${sous ? "ml-5 border-l-2 border-l-accent/30 bg-paper/50" : "bg-surface"}`}>
      {sous && <CornerDownRight size={14} className="shrink-0 text-ink-muted" />}
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${sous ? "text-ink" : "font-semibold text-ink"}`}>{c.titre}</p>
        {c.objectifPedagogique && <p className="text-xs text-ink-muted">{c.objectifPedagogique}</p>}
      </div>
      <div className="flex shrink-0 items-center">
        {!sous && (
          <button type="button" title="Ajouter un sous-chapitre" aria-label={`Ajouter un sous-chapitre à ${c.titre}`} onClick={() => setEditionChapitre({ ueId: c.ueId, parentId: c.id, titre: "", objectifPedagogique: "" })} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-accent-soft hover:text-accent">
            <Plus size={13} />
          </button>
        )}
        <button type="button" aria-label={`Monter ${c.titre}`} onClick={() => executer(() => api(`chapitres/${c.id}/deplacement`, { methode: "POST", corps: { ordre: c.ordre - 1 } }), "Ordre mis à jour.")} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-paper hover:text-ink">
          <ArrowUp size={13} />
        </button>
        <button type="button" aria-label={`Descendre ${c.titre}`} onClick={() => executer(() => api(`chapitres/${c.id}/deplacement`, { methode: "POST", corps: { ordre: c.ordre + 1 } }), "Ordre mis à jour.")} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-paper hover:text-ink">
          <ArrowDown size={13} />
        </button>
        <button type="button" aria-label={`Modifier ${c.titre}`} onClick={() => setEditionChapitre({ id: c.id, ueId: c.ueId, parentId: c.parentId, titre: c.titre, objectifPedagogique: c.objectifPedagogique })} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-paper hover:text-ink">
          <Pencil size={13} />
        </button>
        <button type="button" aria-label={`Supprimer ${c.titre}`} onClick={() => executer(() => api(`chapitres/${c.id}`, { methode: "DELETE" }), "Chapitre supprimé.")} className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger">
          <Trash2 size={13} />
        </button>
      </div>
    </li>
  );

  return (
    <div>
      <PageHeader
        titre="UE et affectations"
        cas="CU10"
        description="Chaque UE est découpée en chapitres et reçoit un enseignant titulaire : cette affectation est la condition préalable à sa planification dans l'emploi du temps."
        actions={
          <Bouton className="rounded-md" icone={<Plus size={15} />} onClick={() => setEditionUE({ nom: "", volumeHoraire: "30", departementId: referentiel.departements[0]?.id ?? "", titulaireId: "" })}>
            Nouvelle UE
          </Bouton>
        }
      />
      {sansTitulaire > 0 && (
        <div className="mb-5 flex items-start gap-3 rounded-md border border-warning/25 bg-warning-soft px-4 py-3">
          <AlertTriangle size={17} className="mt-0.5 shrink-0 text-warning" />
          <div>
            <p className="text-sm font-semibold text-warning">{sansTitulaire} UE sans titulaire</p>
            <p className="mt-0.5 text-xs leading-5 text-ink-muted">Affectez un enseignant titulaire avant de planifier ces unités dans l’emploi du temps.</p>
          </div>
        </div>
      )}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { libelle: "UE au catalogue", valeur: referentiel.ues.length, classe: "text-ink" },
          { libelle: "Avec titulaire", valeur: avecTitulaire, classe: "text-success" },
          { libelle: "À affecter", valeur: sansTitulaire, classe: sansTitulaire ? "text-warning" : "text-ink-muted" },
          { libelle: "Chapitres", valeur: referentiel.chapitres.length, classe: "text-ink" },
        ].map((stat) => (
          <Card key={stat.libelle} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
            <p className="text-xs text-ink-muted">{stat.libelle}</p>
            <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.classe}`}>{stat.valeur}</p>
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)]">
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Référentiel pédagogique</p>
              <h2 className="mt-1 text-lg font-semibold text-ink">Catalogue des UE</h2>
            </div>
            <span className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-ink-muted">{referentiel.ues.length} unités</span>
          </div>
          <div className="flex flex-col gap-3">
            {referentiel.departements.map((d) => {
              const uesDuDepartement = referentiel.ues.filter((u) => u.departementId === d.id);
              const uesSansTitulaire = uesDuDepartement.filter((u) => !u.titulaireId).length;
              return (
                <Card key={d.id} className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/50 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent">
                        <BookOpenCheck size={15} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-ink">{d.nom}</h3>
                        <p className="text-[11px] text-ink-muted">{uesDuDepartement.length} {uesDuDepartement.length === 1 ? "unité" : "unités"}</p>
                      </div>
                    </div>
                    <span className={`rounded-sm border px-2 py-1 text-[11px] ${uesSansTitulaire ? "border-warning/25 bg-warning-soft text-warning" : "border-border bg-surface text-ink-muted"}`}>
                      {uesSansTitulaire} à affecter
                    </span>
                  </div>
                  <ul className="flex flex-col gap-2 p-3">
                    {uesDuDepartement.map((u) => {
                      const nombreChapitres = referentiel.chapitres.filter((c) => c.ueId === u.id && !c.parentId).length;
                      const selectionnee = u.id === ueSelectionnee;
                      return (
                        <li key={u.id} className={`rounded-md border p-3 transition-colors ${selectionnee ? "border-accent/40 bg-accent-soft/30" : "border-line bg-surface hover:border-border"}`}>
                          <div className="flex items-start gap-2">
                            <button
                              type="button"
                              aria-pressed={selectionnee}
                              onClick={() => setUeSelectionnee(u.id)}
                              className="group min-w-0 flex-1 cursor-pointer text-left"
                            >
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-ink group-hover:text-accent">{u.nom}</span>
                                <ChevronRight size={14} className={`shrink-0 text-ink-muted transition-transform ${selectionnee ? "translate-x-0.5 text-accent" : "group-hover:translate-x-0.5"}`} />
                              </span>
                              <span className="mt-1 block text-xs text-ink-muted">{u.volumeHoraire} h · {nombreChapitres} {nombreChapitres === 1 ? "chapitre" : "chapitres"}</span>
                            </button>
                            <Badge tone={u.titulaireId ? "success" : "warning"}>{u.titulaireId ? "Affectée" : "À affecter"}</Badge>
                            <button
                              type="button"
                              aria-label={`Modifier ${u.nom}`}
                              title={`Modifier ${u.nom}`}
                              onClick={() => setEditionUE({ id: u.id, nom: u.nom, volumeHoraire: String(u.volumeHoraire), departementId: u.departementId, titulaireId: u.titulaireId ?? "" })}
                              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-paper hover:text-ink"
                            >
                              <Pencil size={14} />
                            </button>
                          </div>
                          <div className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-[90px_minmax(0,1fr)] sm:items-center">
                            <span className="text-xs font-medium text-ink-muted">Titulaire</span>
                            <Select
                              className="w-full"
                              variant="filter"
                              value={u.titulaireId ?? ""}
                              onChange={(v) => affecter(u, v)}
                              options={[{ value: "", label: "— Sans titulaire —" }, ...enseignants]}
                              error={!u.titulaireId}
                            />
                          </div>
                        </li>
                      );
                    })}
                    {uesDuDepartement.length === 0 && (
                      <li className="rounded-md border border-dashed border-line px-3 py-6 text-center text-xs text-ink-muted">
                        Aucune UE dans ce département.
                      </li>
                    )}
                  </ul>
                </Card>
              );
            })}
            {referentiel.departements.length === 0 && (
              <Card className="rounded-lg border border-dashed border-border p-8 text-center shadow-none" style={{ boxShadow: "none" }}>
                <BookOpenCheck size={22} className="mx-auto text-ink-muted" />
                <p className="mt-2 text-sm font-medium text-ink">Aucun département configuré</p>
                <p className="mt-1 text-xs text-ink-muted">Ajoutez d’abord un département dans la structure académique.</p>
              </Card>
            )}
          </div>
        </section>

        <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
          {!ue ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-md bg-accent-soft text-accent">
                <BookOpenCheck size={22} />
              </span>
              <h2 className="mt-4 text-base font-semibold text-ink">Programme de l’UE</h2>
              <p className="mt-1 max-w-xs text-sm leading-5 text-ink-muted">Sélectionnez une unité dans le catalogue pour organiser ses chapitres et objectifs pédagogiques.</p>
            </div>
          ) : (
            <>
              <div className="border-b border-line px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Programme de l’UE</p>
                    <h2 className="mt-1 truncate text-base font-semibold text-ink">{ue.nom}</h2>
                    <p className="mt-1 text-xs text-ink-muted">{referentiel.departements.find((d) => d.id === ue.departementId)?.nom ?? "Département"} · {ue.volumeHoraire} h</p>
                  </div>
                  <Badge tone={ue.titulaireId ? "success" : "warning"}>{ue.titulaireId ? "Titulaire affecté" : "Sans titulaire"}</Badge>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    { label: "Volume", value: `${ue.volumeHoraire} h` },
                    { label: "Chapitres", value: racines.length },
                    { label: "Sous-chapitres", value: chapitres.filter((c) => c.parentId).length },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-md border border-line bg-paper/50 px-2.5 py-2">
                      <p className="text-[10px] text-ink-muted">{stat.label}</p>
                      <p className="tabular mt-0.5 text-sm font-semibold text-ink">{stat.value}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-ink">Chapitres prévus</h3>
                    <p className="mt-0.5 text-xs text-ink-muted">Définissez l’ordre et les objectifs du programme.</p>
                  </div>
                  <Bouton className="shrink-0 rounded-md px-2.5" taille="sm" variante="secondaire" icone={<Plus size={13} />} onClick={() => setEditionChapitre({ ueId: ue.id, parentId: null, titre: "", objectifPedagogique: "" })}>
                    Ajouter
                  </Bouton>
                </div>
                {racines.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {racines.map((r) => (
                      <Fragment key={r.id}>
                        {ligneChapitre(r)}
                        {chapitres
                          .filter((c) => c.parentId === r.id)
                          .sort((a, b) => a.ordre - b.ordre)
                          .map((s) => ligneChapitre(s, true))}
                      </Fragment>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-md border border-dashed border-line px-4 py-8 text-center">
                    <p className="text-sm font-medium text-ink">Aucun chapitre pour cette UE</p>
                    <p className="mt-1 text-xs text-ink-muted">Ajoutez le premier chapitre pour structurer le programme.</p>
                  </div>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      <Modal open={editionUE !== null} onClose={() => setEditionUE(null)} title={editionUE?.id ? "Modifier l'UE" : "Nouvelle UE"}>
        {editionUE && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Volume horaire (h)">
              <input type="number" min={1} className={inputClasses} value={editionUE.volumeHoraire} onChange={(e) => setEditionUE({ ...editionUE, volumeHoraire: e.target.value })} />
            </FormField>
            <div className="sm:col-span-2">
              <FormField label="Intitulé">
                <input className={inputClasses} value={editionUE.nom} onChange={(e) => setEditionUE({ ...editionUE, nom: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Département">
              <Select value={editionUE.departementId} onChange={(v) => setEditionUE({ ...editionUE, departementId: v })} options={referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))} />
            </FormField>
            <FormField label="Enseignant titulaire">
              <Select value={editionUE.titulaireId} onChange={(v) => setEditionUE({ ...editionUE, titulaireId: v })} options={[{ value: "", label: "— Sans titulaire —" }, ...enseignants]} />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionUE(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            onClick={async () => {
              if (!editionUE) return;
              const corps = { ...editionUE, volumeHoraire: Number(editionUE.volumeHoraire), titulaireId: editionUE.titulaireId || null };
              const ok = await executer(() => api(editionUE.id ? `ues/${editionUE.id}` : "ues", { methode: editionUE.id ? "PATCH" : "POST", corps }), editionUE.id ? "UE modifiée." : "UE créée.");
              if (ok) setEditionUE(null);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={editionChapitre !== null} onClose={() => setEditionChapitre(null)} title={editionChapitre?.id ? "Modifier le chapitre" : editionChapitre?.parentId ? "Nouveau sous-chapitre" : "Nouveau chapitre"}>
        {editionChapitre && (
          <div className="flex flex-col gap-4">
            <FormField label="Titre">
              <input className={inputClasses} value={editionChapitre.titre} onChange={(e) => setEditionChapitre({ ...editionChapitre, titre: e.target.value })} />
            </FormField>
            <FormField label="Objectif pédagogique">
              <input className={inputClasses} value={editionChapitre.objectifPedagogique} onChange={(e) => setEditionChapitre({ ...editionChapitre, objectifPedagogique: e.target.value })} />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionChapitre(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            onClick={async () => {
              if (!editionChapitre) return;
              const { id, ...corps } = editionChapitre;
              const freres = referentiel.chapitres.filter((c) => c.ueId === editionChapitre.ueId && c.parentId === editionChapitre.parentId && c.id !== id);
              const ordre = id ? undefined : Math.max(0, ...freres.map((c) => c.ordre)) + 1;
              const ok = await executer(() => api(id ? `chapitres/${id}` : "chapitres", { methode: id ? "PATCH" : "POST", corps: { ...corps, ...(ordre !== undefined && { ordre }) } }), id ? "Chapitre modifié." : "Chapitre ajouté.");
              if (ok) setEditionChapitre(null);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
