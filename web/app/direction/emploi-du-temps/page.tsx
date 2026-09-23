"use client";

import { useMemo, useState } from "react";
import { CalendarPlus, Send, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { CreneauVue } from "@/lib/api-types";
import { JOURS, type Jour } from "@/lib/domain";
import { chevauche, formatDateCourte, minutes } from "@/lib/dates";

type Formulaire = { id?: string; statut?: string; ueId: string; salleId: string; jour: Jour; heureDebut: string; heureFin: string };

const DEBUT = 7 * 60 + 30;
const FIN = 19 * 60 + 30;
const ECHELLE = 0.8;

/** CU11 — Planifier puis publier l'emploi du temps, à partir des affectations actées par CU10. */
export default function PageEmploiDuTempsDirection() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const [semestreChoisi, setSemestreChoisi] = useState("");
  const [classeChoisie, setClasseChoisie] = useState("");
  const [formulaire, setFormulaire] = useState<Formulaire | null>(null);
  const [publication, setPublication] = useState(false);
  const [erreurFormulaire, setErreurFormulaire] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const semestreId = semestreChoisi || referentiel?.semestreCourantId || "";
  const classeId = classeChoisie || referentiel?.classes[0]?.id || "";
  const { donnees: creneaux, recharger } = useDonnees<CreneauVue[]>(semestreId ? `creneaux?semestreId=${semestreId}` : null);

  const duSemestre = useMemo(() => creneaux ?? [], [creneaux]);
  const deLaClasse = duSemestre.filter((c) => c.classeId === classeId);
  const brouillons = duSemestre.filter((c) => c.statut === "brouillon");
  const semestre = referentiel?.semestres.find((s) => s.id === semestreId);

  if (!referentiel) return <Chargement />;

  const ue = referentiel.ues.find((u) => u.id === formulaire?.ueId);
  const titulaire = referentiel.enseignants.find((e) => e.id === ue?.titulaireId);
  const occupationsTitulaire = formulaire
    ? duSemestre.filter((c) => c.enseignantId === titulaire?.id && c.jour === formulaire.jour && c.id !== formulaire.id)
    : [];
  const conflitLocal =
    formulaire &&
    duSemestre.find(
      (c) =>
        c.id !== formulaire.id &&
        c.jour === formulaire.jour &&
        chevauche(c.heureDebut, c.heureFin, formulaire.heureDebut, formulaire.heureFin) &&
        (c.enseignantId === titulaire?.id || c.salleId === formulaire.salleId || c.classeId === classeId)
    );

  const enregistrer = async () => {
    if (!formulaire) return;
    setErreurFormulaire(null);
    setEnCours(true);
    try {
      const { id, statut: _statut, ...corps } = formulaire;
      void _statut;
      await api(id ? `creneaux/${id}` : "creneaux", { methode: id ? "PATCH" : "POST", corps: { ...corps, semestreId, classeId } });
      notifier(id ? "Créneau modifié." : "Créneau ajouté au brouillon.");
      setFormulaire(null);
      await recharger();
    } catch (e) {
      setErreurFormulaire(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const supprimer = async () => {
    if (!formulaire?.id) return;
    setEnCours(true);
    try {
      await api(`creneaux/${formulaire.id}`, { methode: "DELETE" });
      notifier("Créneau supprimé du brouillon.");
      setFormulaire(null);
      await recharger();
    } catch (e) {
      setErreurFormulaire(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const publier = async () => {
    setEnCours(true);
    try {
      const r = await api<{ creneauxPublies: number; seancesGenerees: number }>(`semestres/${semestreId}/publication`, { methode: "POST" });
      notifier(`${r.creneauxPublies} créneau(x) publié(s), ${r.seancesGenerees} séance(s) générée(s).`);
      setPublication(false);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const heures = Array.from({ length: 12 }, (_, i) => 8 + i);
  const hauteur = (FIN - DEBUT) * ECHELLE;

  return (
    <div>
      <PageHeader
        titre="Emploi du temps"
        cas="CU11"
        description="Les créneaux sont saisis au brouillon, invisibles des étudiants et des enseignants, puis publiés en une fois : la publication génère les séances de chaque semaine du semestre."
        actions={
          <>
            <Bouton variante="secondaire" icone={<CalendarPlus size={15} />} onClick={() => setFormulaire({ ueId: "", salleId: referentiel.salles[0]?.id ?? "", jour: "lundi", heureDebut: "08:00", heureFin: "10:00" })}>
              Nouveau créneau
            </Bouton>
            <Bouton icone={<Send size={15} />} disabled={brouillons.length === 0} onClick={() => setPublication(true)}>
              Publier ({brouillons.length})
            </Bouton>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Select variant="pill" value={semestreId} onChange={setSemestreChoisi} options={referentiel.semestres.map((s) => ({ value: s.id, label: `${s.libelle} (${formatDateCourte(s.dateDebut)} → ${formatDateCourte(s.dateFin)})` }))} />
        <Select variant="pill" value={classeId} onChange={setClasseChoisie} options={referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))} />
        <span className="text-xs text-ink-muted">
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-dashed border-warning bg-warning-soft align-middle" /> brouillon ·{" "}
          <span className="mx-1 inline-block h-2.5 w-2.5 rounded-sm bg-accent-soft align-middle ring-1 ring-accent/40" /> publié
        </span>
      </div>

      {!creneaux ? (
        <Chargement />
      ) : (
        <Card className="overflow-x-auto p-0">
          <div className="min-w-[860px]">
            <div className="grid grid-cols-[56px_repeat(6,minmax(0,1fr))] border-b border-line">
              <span />
              {JOURS.map((j) => (
                <p key={j} className="py-3 text-center text-xs font-semibold uppercase tracking-wide text-ink">
                  {j}
                </p>
              ))}
            </div>
            <div className="grid grid-cols-[56px_repeat(6,minmax(0,1fr))]">
              <div className="relative" style={{ height: hauteur }}>
                {heures.map((h) => (
                  <span key={h} className="tabular absolute right-2 -translate-y-1/2 text-[11px] text-ink-muted" style={{ top: (h * 60 - DEBUT) * ECHELLE }}>
                    {h}h
                  </span>
                ))}
              </div>
              {JOURS.map((jour) => (
                <div key={jour} className="relative border-l border-line" style={{ height: hauteur }}>
                  {heures.map((h) => (
                    <span key={h} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: (h * 60 - DEBUT) * ECHELLE }} />
                  ))}
                  {deLaClasse
                    .filter((c) => c.jour === jour)
                    .map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setErreurFormulaire(null);
                          setFormulaire({ id: c.id, statut: c.statut, ueId: c.ueId, salleId: c.salleId, jour: c.jour, heureDebut: c.heureDebut, heureFin: c.heureFin });
                        }}
                        className={`absolute inset-x-1 overflow-hidden rounded-xl px-2 py-1.5 text-left text-xs ${
                          c.statut === "brouillon" ? "border border-dashed border-warning bg-warning-soft" : "bg-accent-soft ring-1 ring-accent/30"
                        }`}
                        style={{ top: (minutes(c.heureDebut) - DEBUT) * ECHELLE, height: (minutes(c.heureFin) - minutes(c.heureDebut)) * ECHELLE - 3 }}
                      >
                        <p className="tabular text-[10px] text-ink-muted">
                          {c.heureDebut}–{c.heureFin}
                        </p>
                        <p className="truncate font-semibold text-ink">{c.ue.nom}</p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {c.enseignant.nom} · {c.salle.nom}
                        </p>
                      </button>
                    ))}
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      <Modal
        open={formulaire !== null}
        onClose={() => setFormulaire(null)}
        width="max-w-xl"
        title={formulaire?.id ? "Modifier le créneau" : "Nouveau créneau"}
        description={`${referentiel.classes.find((c) => c.id === classeId)?.nom} · ${semestre?.libelle}${formulaire?.statut === "publie" ? " · créneau publié : seules les séances à venir seront régénérées" : ""}`}
      >
        {formulaire && (
          <div className="flex flex-col gap-4">
            {erreurFormulaire && <Alerte>{erreurFormulaire}</Alerte>}
            <FormField label="UE">
              <Select
                value={formulaire.ueId}
                disabled={Boolean(formulaire.id)}
                onChange={(v) => setFormulaire({ ...formulaire, ueId: v })}
                options={referentiel.ues.map((u) => ({ value: u.id, label: `${u.code} ${u.nom}${u.titulaireId ? "" : " — sans titulaire"}`, disabled: !u.titulaireId }))}
              />
            </FormField>
            {ue && (
              <p className="-mt-2 text-xs text-ink-muted">
                Enseignant hérité de l&apos;affectation : <span className="font-medium text-ink">{titulaire ? `${titulaire.prenom} ${titulaire.nom}` : "aucun"}</span>
                {occupationsTitulaire.length > 0 && ` · déjà occupé le ${formulaire.jour} : ${occupationsTitulaire.map((c) => `${c.heureDebut}-${c.heureFin}`).join(", ")}`}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Jour">
                <Select value={formulaire.jour} onChange={(v) => setFormulaire({ ...formulaire, jour: v as Jour })} options={JOURS.map((j) => ({ value: j, label: j }))} />
              </FormField>
              <FormField label="Début">
                <input type="time" className={inputClasses} value={formulaire.heureDebut} onChange={(e) => setFormulaire({ ...formulaire, heureDebut: e.target.value })} />
              </FormField>
              <FormField label="Fin">
                <input type="time" className={inputClasses} value={formulaire.heureFin} onChange={(e) => setFormulaire({ ...formulaire, heureFin: e.target.value })} />
              </FormField>
            </div>
            <FormField label="Salle">
              <Select value={formulaire.salleId} onChange={(v) => setFormulaire({ ...formulaire, salleId: v })} options={referentiel.salles.map((s) => ({ value: s.id, label: `${s.nom} (${s.capacite} places, ${s.batiment})` }))} />
            </FormField>
            {conflitLocal && <Alerte ton="warning">Chevauchement probable avec {conflitLocal.ue.code} ({conflitLocal.classe.nom}) le {conflitLocal.jour} {conflitLocal.heureDebut}-{conflitLocal.heureFin}.</Alerte>}
            <div className="flex items-center justify-between">
              {formulaire.statut && <Badge tone={formulaire.statut === "publie" ? "success" : "warning"}>{formulaire.statut === "publie" ? "Publié" : "Brouillon"}</Badge>}
            </div>
          </div>
        )}
        <ModalFooter>
          {formulaire?.id && formulaire.statut === "brouillon" && (
            <Bouton variante="fantome" icone={<Trash2 size={14} />} onClick={supprimer} className="mr-auto text-danger">
              Supprimer
            </Bouton>
          )}
          <Bouton variante="secondaire" onClick={() => setFormulaire(null)}>
            Annuler
          </Bouton>
          <Bouton chargement={enCours} disabled={!formulaire?.ueId} onClick={enregistrer}>
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={publication} onClose={() => setPublication(false)} title={`Publier le ${semestre?.libelle.toLowerCase()} ?`}>
        <p className="text-sm text-ink">
          {brouillons.length} créneau(x) au brouillon deviendront visibles des étudiants et des enseignants, et les séances correspondantes seront générées pour chaque
          semaine du semestre.
        </p>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setPublication(false)}>
            Annuler
          </Bouton>
          <Bouton icone={<Send size={15} />} chargement={enCours} onClick={publier}>
            Publier
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
