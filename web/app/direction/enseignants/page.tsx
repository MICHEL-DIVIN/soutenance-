"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatutSms } from "@/components/auth/StatutSms";
import { Alerte, BadgeCompte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { ChargeEnseignant, EnseignantRef, ReponseSms } from "@/lib/api-types";
import { JOURS } from "@/lib/domain";
import { minutes } from "@/lib/dates";

const PLAGES = [
  { libelle: "8h", debut: "08:00", fin: "10:00" },
  { libelle: "10h", debut: "10:15", fin: "12:15" },
  { libelle: "13h30", debut: "13:30", fin: "15:30" },
  { libelle: "15h45", debut: "15:45", fin: "17:45" },
];

function GrilleDisponibilite({ charge }: { charge: ChargeEnseignant }) {
  return (
    <div className="grid grid-cols-[36px_repeat(6,minmax(0,1fr))] gap-0.5 text-[10px]">
      <span />
      {JOURS.map((j) => (
        <span key={j} className="text-center font-medium uppercase text-ink-muted">
          {j.slice(0, 3)}
        </span>
      ))}
      {PLAGES.map((p) => (
        <div key={p.libelle} className="contents">
          <span className="tabular self-center text-ink-muted">{p.libelle}</span>
          {JOURS.map((j) => {
            const occupe = charge.creneaux.find((c) => c.jour === j && minutes(c.heureDebut) < minutes(p.fin) && minutes(p.debut) < minutes(c.heureFin));
            return (
              <span
                key={j}
                title={occupe ? `${occupe.ue.code} · ${occupe.classe.nom} · ${occupe.heureDebut}-${occupe.heureFin}${occupe.statut === "brouillon" ? " (brouillon)" : ""}` : "Libre"}
                className={`h-5 rounded ${occupe ? (occupe.statut === "brouillon" ? "border border-dashed border-warning bg-warning-soft" : "bg-accent") : "bg-paper"}`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** CU32 — Charge et disponibilité des enseignants ; CU21 — Créer le compte d'un enseignant recruté. */
export default function PageEnseignants() {
  const notifier = useToast();
  const { referentiel, rafraichir } = useReferentiel();
  const [semestreChoisi, setSemestreChoisi] = useState("");
  const [departementId, setDepartementId] = useState("");
  const [recrutement, setRecrutement] = useState(false);
  const [form, setForm] = useState({ nom: "", prenom: "", specialite: "", contact: "" });
  const [resultat, setResultat] = useState<({ enseignant: EnseignantRef } & ReponseSms) | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const semestreId = semestreChoisi || referentiel?.semestreCourantId || "";
  const { donnees: charges, recharger } = useDonnees<ChargeEnseignant[]>(semestreId ? `enseignants/charge?semestreId=${semestreId}${departementId ? `&departementId=${departementId}` : ""}` : null);

  if (!referentiel) return <Chargement />;

  const recruter = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      const r = await api<{ enseignant: EnseignantRef } & ReponseSms>("enseignants", { methode: "POST", corps: form });
      setResultat(r);
      notifier(`Compte créé pour ${r.enseignant.prenom} ${r.enseignant.nom} (${r.enseignant.matricule}).`);
      rafraichir();
      await recharger();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const fermer = () => {
    setRecrutement(false);
    setResultat(null);
    setErreur(null);
    setForm({ nom: "", prenom: "", specialite: "", contact: "" });
  };

  return (
    <div>
      <PageHeader
        titre="Enseignants"
        cas="CU32 · CU21"
        description="UE dont chacun est titulaire, volume horaire et créneaux occupés : l'information de disponibilité qui éclaire l'affectation, la planification et le choix d'un remplaçant."
        actions={
          <Bouton icone={<UserPlus size={15} />} onClick={() => setRecrutement(true)}>
            Enregistrer un recrutement
          </Bouton>
        }
      />
      <div className="mb-5 flex flex-wrap gap-2">
        <Select variant="pill" value={semestreId} onChange={setSemestreChoisi} options={referentiel.semestres.map((s) => ({ value: s.id, label: s.libelle }))} />
        <Select variant="pill" value={departementId} onChange={setDepartementId} options={[{ value: "", label: "Tous les départements" }, ...referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))]} />
      </div>
      {!charges ? (
        <Chargement />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {charges.map((c) => (
            <Card key={c.enseignant.id} className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-ink">
                    {c.enseignant.prenom} {c.enseignant.nom}
                  </p>
                  <p className="text-xs text-ink-muted">
                    <span className="font-mono">{c.enseignant.matricule}</span> · {c.enseignant.specialite}
                  </p>
                </div>
                {c.ues.length === 0 && c.creneaux.length === 0 ? <Badge tone="success">Disponible</Badge> : <BadgeCompte statut={c.enseignant.statutCompte} />}
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-paper py-2">
                  <p className="tabular text-lg font-semibold text-ink">{c.volumePrevu} h</p>
                  <p className="text-[11px] text-ink-muted">volume des UE</p>
                </div>
                <div className="rounded-xl bg-paper py-2">
                  <p className="tabular text-lg font-semibold text-ink">{c.heuresHebdo} h</p>
                  <p className="text-[11px] text-ink-muted">par semaine</p>
                </div>
                <div className="rounded-xl bg-paper py-2">
                  <p className="tabular text-lg font-semibold text-warning">{c.heuresHebdoProvisoires} h</p>
                  <p className="text-[11px] text-ink-muted">provisoires</p>
                </div>
              </div>
              <p className="flex flex-wrap gap-1.5">
                {c.ues.length === 0 && <span className="text-xs text-ink-muted">Aucune UE affectée</span>}
                {c.ues.map((u) => (
                  <span key={u.id} className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent" title={u.nom}>
                    {u.code} · {u.volumeHoraire} h
                  </span>
                ))}
              </p>
              <GrilleDisponibilite charge={c} />
            </Card>
          ))}
        </div>
      )}

      <Modal open={recrutement} onClose={fermer} title="Créer le compte d'un enseignant recruté" description="Un matricule et un mot de passe temporaire sont générés ; ce dernier est envoyé par SMS et devra être changé à la première connexion.">
        {resultat ? (
          <div className="flex flex-col gap-4">
            <Alerte ton="success">
              Compte actif : identifiant <span className="font-mono">{resultat.enseignant.matricule}</span>.
            </Alerte>
            <StatutSms sms={resultat.sms} />
            <ModalFooter>
              <Bouton onClick={fermer}>Terminer</Bouton>
            </ModalFooter>
          </div>
        ) : (
          <>
            {erreur && (
              <div className="mb-4">
                <Alerte>{erreur}</Alerte>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nom">
                <input className={inputClasses} value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
              </FormField>
              <FormField label="Prénom">
                <input className={inputClasses} value={form.prenom} onChange={(e) => setForm({ ...form, prenom: e.target.value })} />
              </FormField>
              <FormField label="Spécialité">
                <input className={inputClasses} value={form.specialite} onChange={(e) => setForm({ ...form, specialite: e.target.value })} />
              </FormField>
              <FormField label="Téléphone">
                <input className={inputClasses} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="+242 06 …" inputMode="tel" />
              </FormField>
            </div>
            <ModalFooter>
              <Bouton variante="secondaire" onClick={fermer}>
                Annuler
              </Bouton>
              <Bouton icone={<UserPlus size={15} />} chargement={enCours} onClick={recruter}>
                Créer le compte
              </Bouton>
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
}
