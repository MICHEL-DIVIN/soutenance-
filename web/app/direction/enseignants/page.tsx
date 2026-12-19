"use client";

import { useState } from "react";
import { ArrowRightLeft, Ban, Pencil, RotateCcw, Smartphone, Trash2, UserMinus, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatutSms } from "@/components/auth/StatutSms";
import { Alerte, BadgeCompte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { ChargeEnseignant, CompteEnseignantVue, EnseignantRef, ReponseSms } from "@/lib/api-types";
import { JOURS } from "@/lib/domain";
import { formatHeures, minutes } from "@/lib/dates";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";
import { FenetreRetrait, FenetreTransfert } from "@/components/enseignants/FenetresAffectation";

type ActionCompte = { enseignant: EnseignantRef; type: "suspension" | "reactivation" | "reinitialisation-appareil" | "suppression" };

const TEXTES_ACTION: Record<ActionCompte["type"], { titre: string; texte: string; bouton: string; succes: string }> = {
  suspension: { titre: "Suspendre le compte ?", texte: "L'enseignant ne pourra plus se connecter. Ses fiches de cours déjà signées restent intactes.", bouton: "Suspendre", succes: "Compte suspendu." },
  reactivation: { titre: "Réactiver le compte ?", texte: "L'enseignant pourra de nouveau se connecter.", bouton: "Réactiver", succes: "Compte réactivé." },
  suppression: {
    titre: "Supprimer définitivement le compte ?",
    texte: "Réservé à un compte créé par erreur ou en double, sans aucun cours. Un enseignant qui a déjà enseigné se retire (son historique reste) : utilisez « Retirer ».",
    bouton: "Supprimer",
    succes: "Compte supprimé.",
  },
  "reinitialisation-appareil": {
    titre: "Réinitialiser l'appareil ?",
    texte: "À utiliser en cas de changement de téléphone. La prochaine connexion associera le nouvel appareil.",
    bouton: "Réinitialiser",
    succes: "Appareil réinitialisé.",
  },
};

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
                title={occupe ? `${occupe.ue.nom} · ${occupe.classe.nom} · ${occupe.heureDebut}-${occupe.heureFin}${occupe.statut === "brouillon" ? " (brouillon)" : ""}` : "Libre"}
                className={`h-5 rounded ${occupe ? (occupe.statut === "brouillon" ? "border border-dashed border-warning bg-warning-soft" : "bg-accent") : "bg-paper"}`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** CU32 - Charge et disponibilité des enseignants ; CU21 - Créer le compte d'un enseignant recruté. */
export default function PageEnseignants() {
  const notifier = useToast();
  const { referentiel, rafraichir } = useReferentiel();
  const [anneeChoisie, setAnneeChoisie] = useState("");
  const [ordreChoisi, setOrdreChoisi] = useState("");
  const [departementId, setDepartementId] = useState("");
  const [recrutement, setRecrutement] = useState(false);
  const [form, setForm] = useState({ nom: "", prenom: "", specialite: "", contact: "", departementId: "" });
  const [resultat, setResultat] = useState<({ enseignant: EnseignantRef } & ReponseSms) | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [actionCompte, setActionCompte] = useState<ActionCompte | null>(null);
  const [enCoursAction, setEnCoursAction] = useState(false);
  const [enEdition, setEnEdition] = useState<{ id: string; nom: string; prenom: string; contact: string; specialite: string; roleAdministratif: string; departementId: string } | null>(null);
  const [chargementEditionId, setChargementEditionId] = useState<string | null>(null);
  const [enregistrementEdition, setEnregistrementEdition] = useState(false);
  const [erreurEdition, setErreurEdition] = useState<string | null>(null);
  const [transfert, setTransfert] = useState<ChargeEnseignant | null>(null);
  const [retrait, setRetrait] = useState<ChargeEnseignant | null>(null);
  // Période consultée = une année + 1re ou 2e période : licence et master y sont réunis (un enseignant peut
  // faire cours en L3 et en M1 la même semaine). Par défaut, l'année et la période en cours.
  const semestreCourant = referentiel?.semestres.find((s) => s.id === referentiel.semestreCourantId);
  const anneeId = anneeChoisie || referentiel?.anneeCouranteId || semestreCourant?.anneeId || referentiel?.annees[0]?.id || "";
  const ordre = ordreChoisi || (semestreCourant && semestreCourant.anneeId === anneeId ? String(semestreCourant.ordre) : "1");
  const { donnees: charges, recharger } = useDonnees<ChargeEnseignant[]>(anneeId ? `enseignants/charge?anneeId=${anneeId}&ordre=${ordre}${departementId ? `&departementId=${departementId}` : ""}` : null);

  if (!referentiel) return <Chargement />;

  const recruter = async () => {
    setErreur(null);
    if (!form.departementId) {
      setErreur("Choisissez le département de l'enseignant.");
      return;
    }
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
    setForm({ nom: "", prenom: "", specialite: "", contact: "", departementId: "" });
  };

  const confirmerAction = async () => {
    if (!actionCompte) return;
    setEnCoursAction(true);
    try {
      if (actionCompte.type === "suppression") await api(`enseignants/${actionCompte.enseignant.id}`, { methode: "DELETE" });
      else await api(`enseignants/${actionCompte.enseignant.id}/${actionCompte.type}`, { methode: "POST" });
      notifier(TEXTES_ACTION[actionCompte.type].succes);
      setActionCompte(null);
      if (actionCompte.type === "suppression") rafraichir();
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCoursAction(false);
    }
  };

  const ouvrirEdition = async (id: string) => {
    setErreurEdition(null);
    setChargementEditionId(id);
    try {
      const c = await api<CompteEnseignantVue>(`enseignants/${id}`);
      setEnEdition({ id: c.id, nom: c.nom, prenom: c.prenom, contact: c.contact, specialite: c.specialite, roleAdministratif: c.roleAdministratif ?? "", departementId: c.departementId ?? "" });
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setChargementEditionId(null);
    }
  };

  const enregistrerEdition = async () => {
    if (!enEdition) return;
    setErreurEdition(null);
    setEnregistrementEdition(true);
    try {
      await api(`enseignants/${enEdition.id}`, {
        methode: "PATCH",
        corps: { nom: enEdition.nom, prenom: enEdition.prenom, contact: enEdition.contact, specialite: enEdition.specialite, roleAdministratif: enEdition.roleAdministratif || null, departementId: enEdition.departementId || null },
      });
      notifier("Enseignant modifié.");
      setEnEdition(null);
      rafraichir();
      await recharger();
    } catch (e) {
      setErreurEdition(messageErreur(e));
    } finally {
      setEnregistrementEdition(false);
    }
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
      <BarreFiltres>
        <div className="min-w-[220px]"><LibelleFiltre>Année</LibelleFiltre><Select variant="pill" value={anneeId} onChange={(v) => { setAnneeChoisie(v); setOrdreChoisi(""); }} options={referentiel.annees.map((a) => ({ value: a.id, label: a.libelle + (a.id === referentiel.anneeCouranteId ? " (en cours)" : "") }))} /></div>
        <div className="min-w-[210px]"><LibelleFiltre>Période</LibelleFiltre><Select variant="pill" value={ordre} onChange={setOrdreChoisi} options={[{ value: "1", label: "1re période · S1 · S3 · S5 · S7 · S9" }, { value: "2", label: "2e période · S2 · S4 · S6 · S8 · S10" }]} /></div>
        <div className="min-w-[190px]"><LibelleFiltre>Département</LibelleFiltre><Select variant="pill" value={departementId} onChange={setDepartementId} options={[{ value: "", label: "Tous les départements" }, ...referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))]} /></div>
      </BarreFiltres>
      {!charges ? (
        <Chargement />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {/* Le serveur filtre déjà : membres du département + ceux qui y enseignent. */}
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
                  {(() => {
                    const dep = referentiel.departements.find((d) => d.id === c.enseignant.departementId);
                    if (!dep) return null;
                    return (
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                        Département {dep.nom}
                        {dep.chefId === c.enseignant.id && <Badge tone="info">Chef de département</Badge>}
                      </p>
                    );
                  })()}
                </div>
                {c.enseignant.statutCompte === "actif" && c.ues.length === 0 && c.creneaux.length === 0 ? <Badge tone="success">Disponible</Badge> : <BadgeCompte statut={c.enseignant.statutCompte} />}
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="min-w-0 rounded-xl bg-paper px-1 py-2">
                  <p className="tabular truncate text-lg font-semibold text-ink">{formatHeures(c.volumePrevu)}</p>
                  <p className="text-[11px] text-ink-muted">volume des UE</p>
                </div>
                <div className="min-w-0 rounded-xl bg-paper px-1 py-2">
                  <p className="tabular truncate text-lg font-semibold text-ink">{formatHeures(c.heuresHebdo)}</p>
                  <p className="text-[11px] text-ink-muted">par semaine</p>
                </div>
                <div className="min-w-0 rounded-xl bg-paper px-1 py-2">
                  <p className="tabular truncate text-lg font-semibold text-warning">{formatHeures(c.heuresHebdoProvisoires)}</p>
                  <p className="text-[11px] text-ink-muted">provisoires</p>
                </div>
              </div>
              <p className="flex flex-wrap gap-1.5">
                {c.ues.length === 0 && <span className="text-xs text-ink-muted">Aucune UE sur cette période</span>}
                {c.ues.map((u) => (
                  <span key={u.id} className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent" title={u.nom}>
                    {u.semestreLmd ? `S${u.semestreLmd} · ` : ""}{u.nom} · {u.volumeHoraire} h
                  </span>
                ))}
              </p>
              <GrilleDisponibilite charge={c} />
              <div className="flex flex-wrap justify-end gap-1.5 border-t border-line pt-3">
                <Bouton taille="sm" variante="fantome" icone={<Pencil size={13} />} chargement={chargementEditionId === c.enseignant.id} onClick={() => ouvrirEdition(c.enseignant.id)}>
                  Modifier
                </Bouton>
                {c.enseignant.statutCompte === "actif" && (
                  <Bouton taille="sm" variante="secondaire" icone={<Ban size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "suspension" })}>
                    Suspendre
                  </Bouton>
                )}
                {c.enseignant.statutCompte === "suspendu" && (
                  <Bouton taille="sm" variante="secondaire" icone={<RotateCcw size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "reactivation" })}>
                    Réactiver
                  </Bouton>
                )}
                <Bouton taille="sm" variante="fantome" icone={<Smartphone size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "reinitialisation-appareil" })}>
                  Réinitialiser l&apos;appareil
                </Bouton>
                {c.enseignant.statutCompte === "actif" && (
                  <Bouton taille="sm" variante="secondaire" icone={<ArrowRightLeft size={13} />} onClick={() => setTransfert(c)}>
                    Changer d&apos;enseignant
                  </Bouton>
                )}
                {c.enseignant.statutCompte === "actif" && (
                  <Bouton taille="sm" variante="secondaire" icone={<UserMinus size={13} />} onClick={() => setRetrait(c)}>
                    Retirer
                  </Bouton>
                )}
                {c.ues.length === 0 && c.creneaux.length === 0 && (
                  <Bouton taille="sm" variante="fantome" icone={<Trash2 size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "suppression" })}>
                    Supprimer
                  </Bouton>
                )}
              </div>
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
              <FormField label="Département">
                <Select value={form.departementId} onChange={(v) => setForm({ ...form, departementId: v })} options={[{ value: "", label: "- Choisir -" }, ...referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))]} />
              </FormField>
              <FormField label="Téléphone">
                <input className={inputClasses} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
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

      <Modal
        open={actionCompte !== null}
        onClose={() => setActionCompte(null)}
        title={actionCompte ? TEXTES_ACTION[actionCompte.type].titre : ""}
        description={actionCompte ? `${actionCompte.enseignant.prenom} ${actionCompte.enseignant.nom} · ${actionCompte.enseignant.matricule}` : undefined}
      >
        {actionCompte && <p className="text-sm text-ink">{TEXTES_ACTION[actionCompte.type].texte}</p>}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setActionCompte(null)}>
            Annuler
          </Bouton>
          <Bouton variante={actionCompte?.type === "suspension" || actionCompte?.type === "suppression" ? "danger" : "primaire"} chargement={enCoursAction} onClick={confirmerAction}>
            {actionCompte ? TEXTES_ACTION[actionCompte.type].bouton : ""}
          </Bouton>
        </ModalFooter>
      </Modal>

      {charges && (
        <>
          <FenetreTransfert
            key={`transfert-${transfert?.enseignant.id ?? ""}`}
            partant={transfert}
            charges={charges}
            referentiel={referentiel}
            onFermer={() => setTransfert(null)}
            onFait={async (message) => {
              notifier(message);
              setTransfert(null);
              rafraichir();
              await recharger();
            }}
          />
          <FenetreRetrait
            key={`retrait-${retrait?.enseignant.id ?? ""}`}
            partant={retrait}
            charges={charges}
            referentiel={referentiel}
            onFermer={() => setRetrait(null)}
            onFait={async (message) => {
              notifier(message);
              setRetrait(null);
              rafraichir();
              await recharger();
            }}
          />
        </>
      )}

      <Modal open={enEdition !== null} onClose={() => setEnEdition(null)} title="Modifier l'enseignant" description="Corrige une coquille sur l'identité ou le contact - sans effet sur les UE ou créneaux déjà affectés.">
        {enEdition && (
          <>
            {erreurEdition && (
              <div className="mb-4">
                <Alerte>{erreurEdition}</Alerte>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nom">
                <input className={inputClasses} value={enEdition.nom} onChange={(e) => setEnEdition({ ...enEdition, nom: e.target.value })} />
              </FormField>
              <FormField label="Prénom">
                <input className={inputClasses} value={enEdition.prenom} onChange={(e) => setEnEdition({ ...enEdition, prenom: e.target.value })} />
              </FormField>
              <FormField label="Spécialité">
                <input className={inputClasses} value={enEdition.specialite} onChange={(e) => setEnEdition({ ...enEdition, specialite: e.target.value })} />
              </FormField>
              <FormField label="Département">
                <Select value={enEdition.departementId} onChange={(v) => setEnEdition({ ...enEdition, departementId: v })} options={[{ value: "", label: "- Aucun -" }, ...referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))]} />
              </FormField>
              <FormField label="Téléphone">
                <input className={inputClasses} value={enEdition.contact} onChange={(e) => setEnEdition({ ...enEdition, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
              </FormField>
              <FormField label="Rôle administratif cumulé">
                <Select
                  value={enEdition.roleAdministratif}
                  onChange={(v) => setEnEdition({ ...enEdition, roleAdministratif: v })}
                  placeholder="Aucun"
                  options={[
                    { value: "", label: "Aucun" },
                    { value: "Gestionnaire de scolarité", label: "Service de la scolarité et des examens" },
                    { value: "Direction", label: "Service des affaires pédagogiques" },
                  ]}
                />
              </FormField>
            </div>
            <ModalFooter>
              <Bouton variante="secondaire" onClick={() => setEnEdition(null)}>
                Annuler
              </Bouton>
              <Bouton chargement={enregistrementEdition} onClick={enregistrerEdition}>
                Enregistrer
              </Bouton>
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
}
