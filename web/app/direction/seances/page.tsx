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
import { LibelleFiltre } from "@/components/ui/BarreFiltres";

type Action =
  | { type: "annulation"; seance: SeanceVue }
  | { type: "report"; seance: SeanceVue; date: string }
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
  // `perimetre=etablissement` : toutes les séances, même pour un enseignant qui cumule le rôle Direction (sans
  // ce paramètre, le serveur ne lui renverrait que les siennes, comme dans son espace Enseignant).
  const query = new URLSearchParams({ du: lundi, au: ajouterJours(lundi, 6), perimetre: "etablissement", ...(classeId && { classeId }), ...(enseignantId && { enseignantId }) });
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
      if (action.type === "report") await api(`seances/${seance.id}/report`, { methode: "POST", corps: { date: action.date } });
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
  const seancesTriees = [...(seances ?? [])].sort((a, b) => a.date.localeCompare(b.date) || a.heureDebut.localeCompare(b.heureDebut));
  const joursAvecSeances = [...new Set(seancesTriees.map((s) => s.date))];
  const seancesPrevues = (seances ?? []).filter((s) => s.statut === "prevue").length;
  const seancesExceptionnelles = (seances ?? []).filter((s) => s.statut === "annulee" || s.statut === "reportee").length;

  return (
    <div>
      <PageHeader
        titre="Séances"
        cas="CU12 · CU13"
        description="Traiter une séance précise sans toucher au créneau récurrent : annulation, report, changement de salle exceptionnel ou désignation d'un remplaçant."
        actions={<NavigationSemaine lundi={lundi} onChange={setLundi} />}
      />
      <Card className="mb-4 rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Affiner l’affichage</p>
            <h2 className="mt-1 text-sm font-semibold text-ink">Filtres de séance</h2>
          </div>
          <div className="grid min-w-0 flex-1 gap-3 sm:max-w-2xl sm:grid-cols-2">
            <div className="min-w-0"><LibelleFiltre>Classe</LibelleFiltre><Select className="w-full" variant="filter" value={classeId} onChange={setClasseId} options={[{ value: "", label: "Toutes les classes" }, ...referentiel.classes.map((c) => ({ value: c.id, label: c.nom }))]} /></div>
            <div className="min-w-0"><LibelleFiltre>Enseignant</LibelleFiltre><Select className="w-full" variant="filter" value={enseignantId} onChange={setEnseignantId} options={[{ value: "", label: "Tous les enseignants" }, ...referentiel.enseignants.map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom}` }))]} /></div>
          </div>
        </div>
      </Card>
      {erreurChargement && <Alerte>{erreurChargement}</Alerte>}
      {!seances && !erreurChargement && <Chargement />}
      {seances && seances.length === 0 && <EtatVide icone={<CalendarClock size={20} />} titre="Aucune séance sur cette période" />}
      {seances && seances.length > 0 && (
        <>
          <section aria-label="Résumé des séances" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Séances cette semaine", valeur: seances.length, ton: "text-ink" },
              { label: "À venir", valeur: seancesPrevues, ton: "text-accent" },
              { label: "Annulées ou reportées", valeur: seancesExceptionnelles, ton: seancesExceptionnelles ? "text-warning" : "text-ink-muted" },
            ].map((stat) => (
              <Card key={stat.label} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
                <p className="text-xs text-ink-muted">{stat.label}</p>
                <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.ton}`}>{stat.valeur}</p>
              </Card>
            ))}
          </section>
          <div className="mb-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Vue chronologique</p>
            <h2 className="mt-1 text-lg font-semibold text-ink">Séances par journée</h2>
          </div>
          <div className="flex flex-col gap-4">
            {joursAvecSeances.map((date) => {
              const seancesDuJour = seancesTriees.filter((s) => s.date === date);
              return (
                <Card key={date} className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/50 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-soft text-accent">
                        <CalendarClock size={16} />
                      </span>
                      <h3 className="text-sm font-semibold text-ink">{formatDateLongue(date)}</h3>
                    </div>
                    <span className="rounded-sm border border-border bg-surface px-2 py-1 text-[11px] text-ink-muted">
                      {seancesDuJour.length} {seancesDuJour.length === 1 ? "séance" : "séances"}
                    </span>
                  </div>
                  <ul className="flex flex-col gap-2 p-3">
                    {seancesDuJour.map((s) => (
                      <li key={s.id} className={`flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center ${s.statut === "annulee" ? "border-danger/20 bg-danger-soft/20" : s.statut === "reportee" ? "border-warning/25 bg-warning-soft/20" : "border-line bg-surface"}`}>
                        <div className="flex shrink-0 items-center gap-2 rounded-md bg-paper px-3 py-2 sm:w-28 sm:flex-col sm:items-start sm:gap-0">
                          <span className="tabular text-sm font-semibold text-ink">{s.heureDebut}</span>
                          <span className="text-xs text-ink-muted">jusqu’à {s.heureFin}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold text-ink">{s.ue.nom}</h4>
                            <span className="text-xs text-ink-muted">{s.classe.nom}</span>
                            <BadgeSeance statut={s.statut} />
                          </div>
                          <p className="mt-1 text-xs text-ink-muted">
                            {s.salle.nom}{s.salle.exceptionnelle && " · salle exceptionnelle"} · {s.remplacant ? `${s.remplacant.nom}, remplace ${s.titulaire.nom}` : s.enseignant.nom}
                          </p>
                          {(s.reportDe || s.reporteeVers) && (
                            <p className="mt-1 text-xs font-medium text-warning">
                              {s.reportDe && `Report de la séance du ${s.reportDe.date}`}
                              {s.reportDe && s.reporteeVers && " · "}
                              {s.reporteeVers && `Nouvelle date : ${s.reporteeVers.date} à ${s.reporteeVers.heureDebut}`}
                            </p>
                          )}
                        </div>
                        {s.statut === "prevue" && (
                          <div className="flex flex-wrap gap-1 sm:justify-end">
                            <Bouton className="rounded-md px-2.5" taille="sm" variante="fantome" icone={<UserRoundCog size={13} />} onClick={() => ouvrir({ type: "remplacant", seance: s, enseignantId: s.remplacant?.id ?? "" })}>
                              Remplaçant
                            </Bouton>
                            <Bouton className="rounded-md px-2.5" taille="sm" variante="fantome" icone={<DoorOpen size={13} />} onClick={() => ouvrir({ type: "salle", seance: s, salleId: s.salle.id })}>
                              Salle
                            </Bouton>
                            <Bouton
                              className="rounded-md px-2.5"
                              taille="sm"
                              variante="fantome"
                              icone={<CalendarClock size={13} />}
                              onClick={() => ouvrir({ type: "report", seance: s, date: ajouterJours(s.date, 7) })}
                            >
                              Reporter
                            </Bouton>
                            <Bouton className="rounded-md px-2.5 text-danger" taille="sm" variante="fantome" icone={<Ban size={13} />} onClick={() => ouvrir({ type: "annulation", seance: s })}>
                              Annuler
                            </Bouton>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title={action ? { annulation: "Annuler la séance", report: "Reporter la séance", salle: "Changer de salle", remplacant: "Affecter un remplaçant" }[action.type] : ""}
        description={action ? `${action.seance.ue.nom} · ${action.seance.classe.nom} · ${formatDateLongue(action.seance.date)}, ${action.seance.heureDebut}–${action.seance.heureFin}` : undefined}
      >
        <div className="flex flex-col gap-4">
          {erreur && <Alerte>{erreur}</Alerte>}
          {action?.type === "annulation" && <p className="text-sm text-ink">La séance passera au statut « annulée » : elle ne produira ni pointage ni absence, et l&apos;emploi du temps consulté sera mis à jour.</p>}
          {action?.type === "report" && (
            <div className="grid gap-4">
              <FormField label="Nouvelle date">
                <input type="date" className={inputClasses} value={action.date} min={dateISO()} onChange={(e) => setAction({ ...action, date: e.target.value })} />
              </FormField>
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
