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
const ECHELLE = 0.9;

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
    const enseignant = referentiel.enseignants.find((e) => e.id === referentiel.ues.find((u) => u.id === formulaire.ueId)?.titulaireId);
    if (!enseignant) {
      setErreurFormulaire("Cette UE doit avoir un enseignant titulaire avant de créer un créneau.");
      return;
    }
    setEnCours(true);
    try {
      const { id, statut: _statut, ...corps } = formulaire;
      void _statut;
      await api(id ? `creneaux/${id}` : "creneaux", { methode: id ? "PATCH" : "POST", corps: { ...corps, enseignantId: enseignant.id, semestreId, classeId } });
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
      const r = await api<{ creneauxPublies: number; seancesCreees: number }>(`semestres/${semestreId}/publication`, { methode: "POST" });
      notifier(`${r.creneauxPublies} créneau(x) publié(s), ${r.seancesCreees} séance(s) générée(s).`);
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
      <section aria-label="Filtres de l’emploi du temps" className="mb-5 flex flex-col gap-4 rounded-2xl border border-[#e7ebef] bg-white p-4 sm:flex-row sm:items-end sm:justify-between sm:px-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Semestre</span>
            <Select className="w-full sm:min-w-[230px]" variant="field" value={semestreId} onChange={setSemestreChoisi} options={referentiel.semestres.map((s) => ({ value: s.id, label: `${s.libelle} (${formatDateCourte(s.dateDebut)} → ${formatDateCourte(s.dateFin)})` }))} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#697789]">Classe</span>
            <Select className="w-full sm:min-w-[190px]" variant="field" value={classeId} onChange={setClasseChoisie} options={referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))} />
          </div>
        </div>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#eef1f3] pt-3 text-[11px] text-[#697789] sm:border-0 sm:pt-0">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-dashed border-[#bf985d] align-middle" /> Brouillon</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] border border-[#526b84] bg-[#526b84] align-middle" /> Publié</span>
        </span>
      </section>

      {!creneaux ? (
        <Chargement />
      ) : (
        <Card className="overflow-x-auto p-0 shadow-[0_8px_28px_rgba(30,42,59,0.07)]">
          <div className="min-w-[960px]">
            <div className="sticky top-0 z-20 grid grid-cols-[72px_repeat(6,minmax(0,1fr))] border-b border-[#e1e7ec] bg-[#f8fafb]">
              <span className="flex items-center justify-center text-[9px] font-bold uppercase tracking-[0.13em] text-[#9aa6b4]">Heure</span>
              {JOURS.map((j) => (
                <p key={j} className="border-l border-[#e8edf0] py-3.5 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-[#24446c] sm:text-xs">
                  {j}
                </p>
              ))}
            </div>
            <div className="grid grid-cols-[72px_repeat(6,minmax(0,1fr))] bg-white">
              <div className="relative" style={{ height: hauteur }}>
                {heures.map((h) => (
                  <span key={h} className="tabular absolute right-3 -translate-y-1/2 bg-white px-1 text-[10px] font-medium tracking-tight text-[#8290a0]" style={{ top: (h * 60 - DEBUT) * ECHELLE }}>
                    {String(h).padStart(2, "0")}:00
                  </span>
                ))}
              </div>
              {JOURS.map((jour) => (
                <div key={jour} className="relative border-l border-[#e8edf0] bg-[linear-gradient(90deg,rgba(247,249,250,0.5),transparent_12px)]" style={{ height: hauteur }}>
                  {heures.map((h) => (
                    <span key={h} className={`absolute inset-x-0 border-t ${h % 2 === 0 ? "border-[#e5eaee]" : "border-dashed border-[#eef1f3]"}`} style={{ top: (h * 60 - DEBUT) * ECHELLE }} />
                  ))}
                  {deLaClasse
                    .filter((c) => c.jour === jour)
                    .map((c) => {
                      return (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setErreurFormulaire(null);
                              setFormulaire({ id: c.id, statut: c.statut, ueId: c.ueId, salleId: c.salleId, jour: c.jour, heureDebut: c.heureDebut, heureFin: c.heureFin });
                            }}
                            title={`${c.ue.nom} · ${c.heureDebut}–${c.heureFin} · ${c.enseignant.nom} · ${c.salle.nom}`}
                            className={`absolute inset-x-1.5 overflow-hidden rounded-[7px] border px-2.5 py-1.5 text-left transition-colors focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#315276] sm:px-3 ${
                              c.statut === "brouillon" ? "border-[#c6a66f] border-dashed bg-white hover:bg-[#fffdf8]" : "border-[#d9e0e7] bg-white hover:border-[#aab8c5] hover:bg-[#fbfcfd]"
                            }`}
                            style={{ top: (minutes(c.heureDebut) - DEBUT) * ECHELLE + 3, height: Math.max(60, (minutes(c.heureFin) - minutes(c.heureDebut)) * ECHELLE - 6) }}
                          >
                            <p className="tabular mb-0.5 flex items-center justify-between gap-1 text-[9px] font-semibold tracking-[0.06em] text-[#7b8794] sm:text-[10px]">
                              <span className="truncate">{c.ue.nom}</span>
                              <span className="shrink-0 tracking-normal">{c.heureDebut}–{c.heureFin}</span>
                            </p>
                            <p className="truncate text-[11px] font-semibold leading-4 text-[#26384c] sm:text-xs">{c.ue.nom}</p>
                            <p className="mt-0.5 truncate text-[10px] leading-4 text-[#7a8592] sm:text-[11px]">
                              {c.enseignant.nom} · {c.salle.nom}
                            </p>
                        </button>
                      );
                    })}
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
                options={referentiel.ues.map((u) => ({ value: u.id, label: `${u.nom}${u.titulaireId ? "" : " — sans titulaire"}`, disabled: !u.titulaireId }))}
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
            {conflitLocal && <Alerte ton="warning">Chevauchement probable avec {conflitLocal.ue.nom} ({conflitLocal.classe.nom}) le {conflitLocal.jour} {conflitLocal.heureDebut}-{conflitLocal.heureFin}.</Alerte>}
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
