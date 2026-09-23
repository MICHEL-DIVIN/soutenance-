"use client";

import { useState } from "react";
import { Ban, CalendarClock, DoorOpen, UserRoundCog } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeSeance, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { NavigationSemaine } from "@/components/seances/GrilleEmploiDuTemps";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { EnseignantRef, SeanceVue } from "@/lib/api-types";
import { ajouterJours, dateISO, formatDateLongue, lundiDe } from "@/lib/dates";

type Action =
  | { type: "annulation"; seance: SeanceVue }
  | { type: "report"; seance: SeanceVue; date: string; heureDebut: string; heureFin: string; salleId: string }
  | { type: "salle"; seance: SeanceVue; salleId: string }
  | { type: "remplacant"; seance: SeanceVue; enseignantId: string };

/** CU12 — Séance exceptionnelle (annulation, report, salle) ; CU13 — Enseignant remplaçant. */
export default function PageSeancesDirection() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const [lundi, setLundi] = useState(() => lundiDe(dateISO()));
  const [classeId, setClasseId] = useState("");
  const [enseignantId, setEnseignantId] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const query = new URLSearchParams({ du: lundi, au: ajouterJours(lundi, 6), ...(classeId && { classeId }), ...(enseignantId && { enseignantId }) });
  const { donnees: seances, erreur: erreurChargement, recharger } = useDonnees<SeanceVue[]>(`seances?${query}`);
  const { donnees: remplacants } = useDonnees<(EnseignantRef & { disponible: boolean })[]>(action?.type === "remplacant" ? `seances/${action.seance.id}/remplacants` : null);

  const ouvrir = (a: Action) => {
    setErreur(null);
    setAction(a);
  };

  const confirmer = async () => {
    if (!action) return;
    setErreur(null);
    setEnCours(true);
    try {
      const { seance } = action;
      if (action.type === "annulation") await api(`seances/${seance.id}/annulation`, { methode: "POST" });
      if (action.type === "report") await api(`seances/${seance.id}/report`, { methode: "POST", corps: { date: action.date, heureDebut: action.heureDebut, heureFin: action.heureFin, salleId: action.salleId } });
      if (action.type === "salle") await api(`seances/${seance.id}/salle`, { methode: "POST", corps: { salleId: action.salleId } });
      if (action.type === "remplacant") await api(`seances/${seance.id}/remplacant`, { methode: "POST", corps: { enseignantId: action.enseignantId || null } });
      notifier(
        { annulation: "Séance annulée.", report: "Séance reportée : une nouvelle occurrence a été créée.", salle: "Salle modifiée pour cette séance.", remplacant: "Remplacement enregistré, créneau d'origine inchangé." }[action.type]
      );
      setAction(null);
      await recharger();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  if (!referentiel) return <Chargement />;
  const salles = referentiel.salles.map((s) => ({ value: s.id, label: `${s.nom} (${s.capacite} places)` }));

  return (
    <div>
      <PageHeader
        titre="Séances"
        cas="CU12 · CU13"
        description="Traiter une séance précise sans toucher au créneau récurrent : annulation, report, changement de salle exceptionnel ou désignation d'un remplaçant."
        actions={<NavigationSemaine lundi={lundi} onChange={setLundi} />}
      />
      <div className="mb-5 flex flex-wrap gap-2">
        <Select variant="pill" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))]} />
        <Select variant="pill" value={enseignantId} onChange={setEnseignantId} options={[{ value: "", label: "Tous les enseignants" }, ...referentiel.enseignants.map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom}` }))]} />
      </div>
      {erreurChargement && <Alerte>{erreurChargement}</Alerte>}
      {!seances && !erreurChargement && <Chargement />}
      {seances && seances.length === 0 && <EtatVide icone={<CalendarClock size={20} />} titre="Aucune séance sur cette période" />}
      {seances && seances.length > 0 && (
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {seances.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                <div className="tabular w-36 shrink-0 text-sm">
                  <p className="font-medium text-ink">{formatDateLongue(s.date).split(" ").slice(0, 3).join(" ")}</p>
                  <p className="text-xs text-ink-muted">
                    {s.heureDebut}–{s.heureFin}
                  </p>
                </div>
                <div className="min-w-[220px] flex-1">
                  <p className="text-sm font-semibold text-ink">
                    {s.ue.code} · {s.ue.nom} <span className="font-normal text-ink-muted">— {s.classe.nom}</span>
                  </p>
                  <p className="text-xs text-ink-muted">
                    {s.salle.nom}
                    {s.salle.exceptionnelle && " (exceptionnelle)"} · {s.remplacant ? `${s.remplacant.nom}, remplace ${s.titulaire.nom}` : s.enseignant.nom}
                    {s.reportDe && ` · report de la séance du ${s.reportDe.date}`}
                    {s.reporteeVers && ` · reportée au ${s.reporteeVers.date} ${s.reporteeVers.heureDebut}`}
                  </p>
                </div>
                <BadgeSeance statut={s.statut} />
                {s.statut === "prevue" && (
                  <div className="flex flex-wrap gap-1.5">
                    <Bouton taille="sm" variante="fantome" icone={<UserRoundCog size={13} />} onClick={() => ouvrir({ type: "remplacant", seance: s, enseignantId: s.remplacant?.id ?? "" })}>
                      Remplaçant
                    </Bouton>
                    <Bouton taille="sm" variante="fantome" icone={<DoorOpen size={13} />} onClick={() => ouvrir({ type: "salle", seance: s, salleId: s.salle.id })}>
                      Salle
                    </Bouton>
                    <Bouton
                      taille="sm"
                      variante="fantome"
                      icone={<CalendarClock size={13} />}
                      onClick={() => ouvrir({ type: "report", seance: s, date: ajouterJours(s.date, 7), heureDebut: s.heureDebut, heureFin: s.heureFin, salleId: s.salle.id })}
                    >
                      Reporter
                    </Bouton>
                    <Bouton taille="sm" variante="fantome" icone={<Ban size={13} />} className="text-danger" onClick={() => ouvrir({ type: "annulation", seance: s })}>
                      Annuler
                    </Bouton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title={action ? { annulation: "Annuler la séance", report: "Reporter la séance", salle: "Changer de salle", remplacant: "Affecter un remplaçant" }[action.type] : ""}
        description={action ? `${action.seance.ue.code} · ${action.seance.classe.nom} · ${formatDateLongue(action.seance.date)}, ${action.seance.heureDebut}–${action.seance.heureFin}` : undefined}
      >
        <div className="flex flex-col gap-4">
          {erreur && <Alerte>{erreur}</Alerte>}
          {action?.type === "annulation" && <p className="text-sm text-ink">La séance passera au statut « annulée » : elle ne produira ni pointage ni absence, et l&apos;emploi du temps consulté sera mis à jour.</p>}
          {action?.type === "report" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Nouvelle date">
                <input type="date" className={inputClasses} value={action.date} min={dateISO()} onChange={(e) => setAction({ ...action, date: e.target.value })} />
              </FormField>
              <FormField label="Début">
                <input type="time" className={inputClasses} value={action.heureDebut} onChange={(e) => setAction({ ...action, heureDebut: e.target.value })} />
              </FormField>
              <FormField label="Fin">
                <input type="time" className={inputClasses} value={action.heureFin} onChange={(e) => setAction({ ...action, heureFin: e.target.value })} />
              </FormField>
              <div className="sm:col-span-3">
                <FormField label="Salle">
                  <Select value={action.salleId} onChange={(v) => setAction({ ...action, salleId: v })} options={salles} />
                </FormField>
              </div>
            </div>
          )}
          {action?.type === "salle" && (
            <FormField label="Salle exceptionnelle">
              <Select value={action.salleId} onChange={(v) => setAction({ ...action, salleId: v })} options={salles} />
            </FormField>
          )}
          {action?.type === "remplacant" && (
            <FormField label={`Remplaçant de ${action.seance.titulaire.nom}`}>
              <Select
                value={action.enseignantId}
                onChange={(v) => setAction({ ...action, enseignantId: v })}
                placeholder={remplacants ? "Choisir un enseignant" : "Vérification des disponibilités…"}
                options={[
                  { value: "", label: "— Aucun (le titulaire assure la séance) —" },
                  ...(remplacants ?? []).map((r) => ({ value: r.id, label: `${r.prenom} ${r.nom} — ${r.specialite}${r.disponible ? "" : " (indisponible)"}`, disabled: !r.disponible })),
                ]}
              />
            </FormField>
          )}
        </div>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setAction(null)}>
            Fermer
          </Bouton>
          <Bouton variante={action?.type === "annulation" ? "danger" : "primaire"} chargement={enCours} onClick={confirmer}>
            Confirmer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
