"use client";

import { useState } from "react";
import { History, Users, Vote } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { EtudiantVue, MandatVue } from "@/lib/api-types";
import { LIBELLE_ROLE_BUREAU, type RoleBureau } from "@/lib/domain";
import { formatDate } from "@/lib/dates";

/** CU15 — Gérer le bureau de classe : enregistrer une élection, en conservant l'historique des mandats. */
export default function PageBureaux() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const { donnees: mandats, erreur, recharger } = useDonnees<MandatVue[]>("bureaux");
  const [classeElection, setClasseElection] = useState<string | null>(null);
  const [etudiantId, setEtudiantId] = useState("");
  const [role, setRole] = useState<RoleBureau>("delegue");
  const [dateElection, setDateElection] = useState("");
  const [enCours, setEnCours] = useState(false);
  const { donnees: inscrits } = useDonnees<EtudiantVue[]>(classeElection ? `etudiants?classeId=${classeElection}` : null);

  const annee = referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId);
  const classes = referentiel?.classes ?? [];
  const mandatsActuels = (mandats ?? []).filter((m) => m.enExercice).length;
  const postesVacants = Math.max(classes.length * 2 - mandatsActuels, 0);
  const mandatsPrecedents = (mandats ?? []).filter((m) => !m.enExercice).length;

  const enregistrer = async () => {
    if (!classeElection || !referentiel?.anneeCouranteId) {
      notifier("Aucune année académique courante n'est configurée.", "danger");
      return;
    }
    setEnCours(true);
    try {
      await api("bureaux", { methode: "POST", corps: { classeId: classeElection, anneeId: referentiel.anneeCouranteId, etudiantId, role, dateElection: dateElection || referentiel.aujourdhui } });
      notifier("Élection enregistrée. Le nouvel élu dispose des droits du délégué ; l'historique est conservé.");
      setClasseElection(null);
      setEtudiantId("");
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div>
      <PageHeader titre="Bureaux de classe" cas="CU15" description={`Délégués et sous-délégués élus pour l'année ${annee?.libelle ?? ""}. Le délégué en exercice rédige les fiches de cours de sa classe.`} />
      {erreur && <Alerte>{erreur}</Alerte>}
      {mandats && (
        <section aria-label="Résumé des bureaux" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: "Classes suivies", valeur: classes.length, ton: "text-ink" },
            { label: "Postes à pourvoir", valeur: postesVacants, ton: postesVacants ? "text-warning" : "text-success" },
            { label: "Mandats en exercice", valeur: mandatsActuels, ton: "text-accent" },
            { label: "Mandats précédents", valeur: mandatsPrecedents, ton: "text-ink-muted" },
          ].map((stat) => (
            <Card key={stat.label} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
              <p className="text-xs text-ink-muted">{stat.label}</p>
              <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.ton}`}>{stat.valeur}</p>
            </Card>
          ))}
        </section>
      )}
      {!mandats && !erreur && <Chargement />}
      {mandats && classes.length === 0 && <EtatVide icone={<Users size={20} />} titre="Aucune classe à gérer" />}
      {mandats && classes.length > 0 && (
        <section>
          <div className="mb-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Représentation étudiante</p>
            <h2 className="mt-1 text-lg font-semibold text-ink">Bureaux par classe</h2>
          </div>
          <div className="grid items-start gap-3 lg:grid-cols-2 2xl:grid-cols-3">
            {classes.map((classe) => {
              const duBureau = mandats.filter((m) => m.classeId === classe.id);
              const enExercice = duBureau.filter((m) => m.enExercice);
              const historique = duBureau.filter((m) => !m.enExercice);
              const postesPourvusClasse = enExercice.length;
              return (
                <Card key={classe.id} className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/50 px-4 py-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-ink">{classe.nom}</h3>
                      <p className="mt-0.5 text-xs text-ink-muted">{classe.niveau} · {classe.filiere}</p>
                    </div>
                    <span className={`rounded-sm border px-2 py-1 text-[10px] font-medium ${postesPourvusClasse === 2 ? "border-success/20 bg-success-soft text-success" : "border-warning/25 bg-warning-soft text-warning"}`}>
                      {postesPourvusClasse}/2 postes
                    </span>
                  </div>
                  <ul className="flex flex-col gap-2 p-3">
                    {(["delegue", "sous_delegue"] as RoleBureau[]).map((r) => {
                      const titulaire = enExercice.find((m) => m.role === r);
                      return (
                        <li key={r} className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-line p-3">
                          <div className="min-w-0">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{LIBELLE_ROLE_BUREAU[r]}</p>
                            <p className="mt-1 truncate text-sm font-medium text-ink">{titulaire ? `${titulaire.etudiant.prenom} ${titulaire.etudiant.nom}` : "Poste vacant"}</p>
                            {titulaire && <p className="mt-0.5 text-[11px] text-ink-muted">Élu le {titulaire.dateElection}</p>}
                          </div>
                          {titulaire ? <Badge tone="success">En fonction</Badge> : <Badge tone="warning">À pourvoir</Badge>}
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2.5">
                    <span className="text-[11px] text-ink-muted">
                      {historique.length} {historique.length === 1 ? "mandat précédent" : "mandats précédents"}
                    </span>
                    <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<Vote size={13} />} onClick={() => setClasseElection(classe.id)}>
                      Enregistrer une élection
                    </Bouton>
                  </div>
                  {historique.length > 0 && (
                    <details className="border-t border-line px-4 py-3">
                      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-medium text-ink-muted">
                        <History size={13} /> Voir l’historique des mandats
                      </summary>
                      <ul className="mt-3 flex flex-col gap-1.5">
                        {historique.map((m) => (
                          <li key={m.id} className="rounded-md bg-paper/60 px-3 py-2 text-xs text-ink-muted">
                            {LIBELLE_ROLE_BUREAU[m.role]} · {m.etudiant.prenom} {m.etudiant.nom} · élu le {m.dateElection}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </Card>
              );
            })}
          </div>
        </section>
      )}

      <Modal open={classeElection !== null} onClose={() => setClasseElection(null)} variant="flat" title="Enregistrer une élection" description={referentiel?.classes.find((c) => c.id === classeElection)?.nom}>
        <div className="flex flex-col gap-4">
          <FormField label="Rôle">
            <Select value={role} onChange={(v) => setRole(v as RoleBureau)} options={(["delegue", "sous_delegue"] as RoleBureau[]).map((r) => ({ value: r, label: LIBELLE_ROLE_BUREAU[r] }))} />
          </FormField>
          <FormField label="Étudiant élu (inscription active dans la classe)">
            <Select
              value={etudiantId}
              onChange={setEtudiantId}
              placeholder={inscrits ? "Choisir un étudiant" : "Chargement…"}
              options={(inscrits ?? []).filter((e) => e.inscription && (e.inscription.statut === "actif" || e.inscription.statut === "redoublant")).map((e) => ({ value: e.id, label: `${e.nom} ${e.prenom} (${e.matricule})` }))}
            />
          </FormField>
          <FormField label="Date de l'élection">
            <input type="date" className={inputClasses} value={dateElection || referentiel?.aujourdhui || ""} onChange={(e) => setDateElection(e.target.value)} />
          </FormField>
        </div>
        <ModalFooter>
          <Bouton className="rounded-md" variante="secondaire" onClick={() => setClasseElection(null)}>
            Annuler
          </Bouton>
          <Bouton className="rounded-md" icone={<Users size={15} />} chargement={enCours} disabled={!etudiantId} onClick={enregistrer}>
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
