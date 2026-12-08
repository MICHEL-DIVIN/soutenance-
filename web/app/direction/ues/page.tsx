"use client";

import { Fragment, useState } from "react";
import { ArrowDown, ArrowUp, BookOpenCheck, CornerDownRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useReferentiel } from "@/lib/client/api";
import type { Chapitre, UE } from "@/lib/domain";
import { OPTIONS_SEMESTRE_LMD, niveauDuSemestreLmd } from "@/lib/lmd";

type EditionUE = { id?: string; nom: string; volumeHoraire: string; semestreLmd: string; departementId: string; titulaireId: string };
type EditionChapitre = { id?: string; ueId: string; parentId: string | null; titre: string; objectifPedagogique: string };

/** CU10 - UE, découpage en chapitres et affectation des enseignants titulaires (« qui enseigne quoi »). */
export default function PageUEs() {
  const notifier = useToast();
  const { referentiel, rafraichir } = useReferentiel();
  const [ueSelectionnee, setUeSelectionnee] = useState<string | null>(null);
  const [filtreSemestre, setFiltreSemestre] = useState("");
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
  const enseignants = referentiel.enseignants.map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom} - ${e.specialite}` }));
  const sansTitulaire = referentiel.ues.filter((u) => !u.titulaireId).length;
  const aClasser = referentiel.ues.filter((u) => !u.semestreLmd).length;
  const correspondAuFiltre = (u: UE) => !filtreSemestre || (filtreSemestre === "aucun" ? !u.semestreLmd : u.semestreLmd === Number(filtreSemestre));

  const ligneChapitre = (c: Chapitre, sous = false) => (
    <li key={c.id} className={`flex items-center gap-2 py-2.5 ${sous ? "pl-8" : ""}`}>
      {sous && <CornerDownRight size={14} className="shrink-0 text-ink-muted" />}
      <div className="min-w-0 flex-1">
        <p className={`text-sm ${sous ? "text-ink" : "font-semibold text-ink"}`}>{c.titre}</p>
        {c.objectifPedagogique && <p className="text-xs text-ink-muted">{c.objectifPedagogique}</p>}
      </div>
      <div className="flex shrink-0 items-center">
        {!sous && (
          <button type="button" title="Ajouter un sous-chapitre" onClick={() => setEditionChapitre({ ueId: c.ueId, parentId: c.id, titre: "", objectifPedagogique: "" })} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-accent">
            <Plus size={13} />
          </button>
        )}
        <button type="button" aria-label="Monter" onClick={() => executer(() => api(`chapitres/${c.id}/deplacement`, { methode: "POST", corps: { ordre: c.ordre - 1 } }), "Ordre mis à jour.")} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
          <ArrowUp size={13} />
        </button>
        <button type="button" aria-label="Descendre" onClick={() => executer(() => api(`chapitres/${c.id}/deplacement`, { methode: "POST", corps: { ordre: c.ordre + 1 } }), "Ordre mis à jour.")} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
          <ArrowDown size={13} />
        </button>
        <button type="button" aria-label="Modifier" onClick={() => setEditionChapitre({ id: c.id, ueId: c.ueId, parentId: c.parentId, titre: c.titre, objectifPedagogique: c.objectifPedagogique })} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
          <Pencil size={13} />
        </button>
        <button type="button" aria-label="Supprimer" onClick={() => executer(() => api(`chapitres/${c.id}`, { methode: "DELETE" }), "Chapitre supprimé.")} className="flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-danger-soft hover:text-danger">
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
          <Bouton icone={<Plus size={15} />} onClick={() => setEditionUE({ nom: "", volumeHoraire: "30", semestreLmd: "", departementId: referentiel.departements[0]?.id ?? "", titulaireId: "" })}>
            Nouvelle UE
          </Bouton>
        }
      />
      {sansTitulaire > 0 && (
        <div className="mb-5">
          <Alerte ton="warning">{sansTitulaire} UE sans titulaire : elles ne peuvent pas encore être planifiées.</Alerte>
        </div>
      )}
      {aClasser > 0 && (
        <div className="mb-5">
          <Alerte ton="warning">{aClasser} UE sans semestre : indiquez leur semestre (S1 à S10) pour qu&apos;elles ne soient proposées qu&apos;aux bonnes classes.</Alerte>
        </div>
      )}
      <div className="mb-5 w-full sm:w-60">
        <Select
          variant="pill"
          value={filtreSemestre}
          onChange={setFiltreSemestre}
          options={[{ value: "", label: "Tous les semestres" }, ...OPTIONS_SEMESTRE_LMD, { value: "aucun", label: "À classer" }]}
        />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          {referentiel.departements.map((d) => (
            <Card key={d.id} className="p-0">
              <p className="border-b border-line px-5 py-3 text-sm font-semibold text-ink">
                {d.nom}
              </p>
              <ul className="divide-y divide-line">
                {referentiel.ues
                  .filter((u) => u.departementId === d.id && correspondAuFiltre(u))
                  .sort((a, b) => (a.semestreLmd ?? 99) - (b.semestreLmd ?? 99) || a.nom.localeCompare(b.nom))
                  .map((u) => (
                    <li key={u.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${u.id === ueSelectionnee ? "bg-accent-soft/50" : ""}`}>
                      <button type="button" onClick={() => setUeSelectionnee(u.id)} className="min-w-[180px] flex-1 text-left">
                        <p className="flex items-center gap-2 text-sm font-semibold text-ink hover:text-accent">
                          {u.semestreLmd ? (
                            <span className="tabular rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent" title={`Semestre ${u.semestreLmd} · ${niveauDuSemestreLmd(u.semestreLmd)}`}>
                              S{u.semestreLmd}
                            </span>
                          ) : (
                            <span className="rounded-md bg-warning/10 px-1.5 py-0.5 text-[11px] font-semibold text-warning">À classer</span>
                          )}
                          {u.nom}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {u.volumeHoraire} h · {referentiel.chapitres.filter((c) => c.ueId === u.id && !c.parentId).length} chapitre(s)
                        </p>
                      </button>
                      <div className="w-60">
                        <Select value={u.titulaireId ?? ""} onChange={(v) => affecter(u, v)} options={[{ value: "", label: "- Sans titulaire -" }, ...enseignants]} error={!u.titulaireId} />
                      </div>
                      <button type="button" aria-label="Modifier l'UE" onClick={() => setEditionUE({ id: u.id, nom: u.nom, volumeHoraire: String(u.volumeHoraire), semestreLmd: u.semestreLmd ? String(u.semestreLmd) : "", departementId: u.departementId, titulaireId: u.titulaireId ?? "" })} className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink">
                        <Pencil size={14} />
                      </button>
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
        </div>

        <Card className="self-start">
          {!ue ? (
            <div className="flex flex-col items-center gap-2 py-12 text-center text-sm text-ink-muted">
              <BookOpenCheck size={22} />
              Sélectionnez une UE pour découper son programme en chapitres.
            </div>
          ) : (
            <>
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-ink">
                    {ue.nom}
                  </p>
                  <p className="text-xs text-ink-muted">Programme prévu, référence de l&apos;avancement (CU8, CU30, CU33)</p>
                </div>
                <Badge tone={ue.titulaireId ? "success" : "warning"}>{ue.titulaireId ? "Titulaire affecté" : "Sans titulaire"}</Badge>
              </div>
              <ul className="divide-y divide-line">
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
              <Bouton className="mt-4" taille="sm" variante="secondaire" icone={<Plus size={13} />} onClick={() => setEditionChapitre({ ueId: ue.id, parentId: null, titre: "", objectifPedagogique: "" })}>
                Ajouter un chapitre
              </Bouton>
            </>
          )}
        </Card>
      </div>

      <Modal open={editionUE !== null} onClose={() => setEditionUE(null)} title={editionUE?.id ? "Modifier l'UE" : "Nouvelle UE"}>
        {editionUE && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FormField label="Intitulé">
                <input className={inputClasses} value={editionUE.nom} onChange={(e) => setEditionUE({ ...editionUE, nom: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Département">
              <Select value={editionUE.departementId} onChange={(v) => setEditionUE({ ...editionUE, departementId: v })} options={referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))} />
            </FormField>
            <FormField label="Enseignant titulaire">
              <Select value={editionUE.titulaireId} onChange={(v) => setEditionUE({ ...editionUE, titulaireId: v })} options={[{ value: "", label: "- Sans titulaire -" }, ...enseignants]} />
            </FormField>
            <FormField label="Semestre">
              <Select value={editionUE.semestreLmd} onChange={(v) => setEditionUE({ ...editionUE, semestreLmd: v })} options={[{ value: "", label: "- Choisir -" }, ...OPTIONS_SEMESTRE_LMD]} />
              {!editionUE.semestreLmd && <span className="mt-1 block text-xs text-ink-muted">Obligatoire : seules les classes de ce semestre pourront suivre l&apos;UE.</span>}
            </FormField>
            <FormField label="Volume horaire (h)">
              <input type="number" min={1} className={inputClasses} value={editionUE.volumeHoraire} onChange={(e) => setEditionUE({ ...editionUE, volumeHoraire: e.target.value })} />
            </FormField>
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setEditionUE(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            disabled={!editionUE?.semestreLmd || !editionUE?.departementId}
            onClick={async () => {
              if (!editionUE || !editionUE.semestreLmd) return;
              const corps = { ...editionUE, volumeHoraire: Number(editionUE.volumeHoraire), semestreLmd: Number(editionUE.semestreLmd), titulaireId: editionUE.titulaireId || null };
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
