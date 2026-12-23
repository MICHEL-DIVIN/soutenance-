"use client";

import { useState } from "react";
import { History, Users, Vote } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { EtudiantVue, MandatVue } from "@/lib/api-types";
import { LIBELLE_ROLE_BUREAU, type RoleBureau } from "@/lib/domain";
import { formatDate } from "@/lib/dates";
import { detailClasse } from "@/lib/lmd";
import { ErreurChargement } from "@/components/ui/EcranErreur";

/** CU7 - Désigner le bureau de classe : enregistrer une élection, en conservant l'historique des mandats. L'élu est
 * choisi parmi les étudiants inscrits ; le mandat est rattaché à l'étudiant, et son inscription de l'année de
 * l'élection en donne la classe. */
export default function PageBureaux() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const { donnees: mandats, erreur, nature, recharger } = useDonnees<MandatVue[]>("bureaux");
  const [classeElection, setClasseElection] = useState<string | null>(null);
  const [etudiantId, setEtudiantId] = useState("");
  const [role, setRole] = useState<RoleBureau>("delegue");
  const [dateElection, setDateElection] = useState("");
  const [enCours, setEnCours] = useState(false);
  const { donnees: inscrits } = useDonnees<EtudiantVue[]>(classeElection ? `etudiants?classeId=${classeElection}` : null);

  const annee = referentiel?.annees.find((a) => a.id === referentiel.anneeCouranteId);

  const enregistrer = async () => {
    if (!classeElection || !referentiel?.anneeCouranteId) {
      notifier("Aucune année académique courante n'est configurée.", "danger");
      return;
    }
    setEnCours(true);
    try {
      await api("bureaux", { methode: "POST", corps: { etudiantId, role, dateElection: dateElection || referentiel.aujourdhui } });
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
      <PageHeader titre="Bureaux de classe" cas="CU7" description={`Délégués et sous-délégués élus pour l'année ${annee?.libelle ?? ""}. Le délégué en exercice rédige les fiches de cours de sa classe.`} />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={mandats !== null} onReessayer={recharger} accueil="/scolarite" />
      {!mandats && !erreur && <Chargement />}
      <div className="grid gap-4 xl:grid-cols-3">
        {(referentiel?.classes ?? []).map((classe) => {
          const duBureau = (mandats ?? []).filter((m) => m.classeId === classe.id);
          const enExercice = duBureau.filter((m) => m.enExercice);
          const historique = duBureau.filter((m) => !m.enExercice);
          return (
            <Card key={classe.id} className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-ink">{classe.nom}</p>
                  <p className="text-xs text-ink-muted">{referentiel ? detailClasse(referentiel, classe) : ""}</p>
                </div>
                <Bouton taille="sm" variante="secondaire" icone={<Vote size={13} />} onClick={() => { setEtudiantId(""); setClasseElection(classe.id); }}>
                  Élection
                </Bouton>
              </div>
              <ul className="divide-y divide-line">
                {(["delegue", "sous_delegue"] as RoleBureau[]).map((r) => {
                  const titulaire = enExercice.find((m) => m.role === r);
                  return (
                    <li key={r} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="text-xs text-ink-muted">{LIBELLE_ROLE_BUREAU[r]}</p>
                        <p className="text-sm font-medium text-ink">{titulaire ? `${titulaire.etudiant.prenom} ${titulaire.etudiant.nom}` : "Poste vacant"}</p>
                      </div>
                      {titulaire ? <span className="text-xs text-ink-muted">élu le {formatDate(titulaire.dateElection)}</span> : <Badge tone="warning">À pourvoir</Badge>}
                    </li>
                  );
                })}
              </ul>
              {historique.length > 0 && (
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
                    <History size={12} /> Mandats précédents
                  </p>
                  {historique.map((m) => (
                    <p key={m.id} className="text-xs text-ink-muted">
                      {LIBELLE_ROLE_BUREAU[m.role]} : {m.etudiant.prenom} {m.etudiant.nom} (élu le {formatDate(m.dateElection)})
                    </p>
                  ))}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <Modal open={classeElection !== null} onClose={() => setClasseElection(null)} title="Enregistrer une élection" description={referentiel?.classes.find((c) => c.id === classeElection)?.nom}>
        <div className="flex flex-col gap-4">
          <FormField label="Rôle">
            <Select value={role} onChange={(v) => setRole(v as RoleBureau)} options={(["delegue", "sous_delegue"] as RoleBureau[]).map((r) => ({ value: r, label: LIBELLE_ROLE_BUREAU[r] }))} />
          </FormField>
          <FormField label="Étudiant élu (inscription active dans la classe)">
            <Select
              value={etudiantId}
              onChange={setEtudiantId}
              placeholder={inscrits ? "Choisir un étudiant" : "Chargement…"}
              options={(inscrits ?? [])
                .filter((e) => e.inscription && e.inscription.classeId === classeElection && (e.inscription.statut === "actif" || e.inscription.statut === "redoublant"))
                .map((e) => ({ value: e.id, label: `${e.nom} ${e.prenom} (${e.matricule})` }))}
            />
          </FormField>
          <FormField label="Date de l'élection">
            <input type="date" className={inputClasses} value={dateElection || referentiel?.aujourdhui || ""} onChange={(e) => setDateElection(e.target.value)} />
          </FormField>
        </div>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setClasseElection(null)}>
            Annuler
          </Bouton>
          <Bouton icone={<Users size={15} />} chargement={enCours} disabled={!etudiantId} onClick={enregistrer}>
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
