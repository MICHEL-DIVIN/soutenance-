"use client";

import { useState } from "react";
import { Ban, Pencil, RotateCcw, Smartphone, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StatutSms } from "@/components/auth/StatutSms";
import { Alerte, BadgeCompte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { ChargeEnseignant, CompteEnseignantVue, EnseignantRef, ReponseSms } from "@/lib/api-types";
import { JOURS } from "@/lib/domain";
import { minutes } from "@/lib/dates";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";

type ActionCompte = { enseignant: EnseignantRef; type: "suspension" | "reactivation" | "reinitialisation-appareil" };

const TEXTES_ACTION: Record<ActionCompte["type"], { titre: string; texte: string; bouton: string; succes: string }> = {
  suspension: { titre: "Suspendre le compte ?", texte: "L'enseignant ne pourra plus se connecter. Ses fiches de cours déjà signées restent intactes.", bouton: "Suspendre", succes: "Compte suspendu." },
  reactivation: { titre: "Réactiver le compte ?", texte: "L'enseignant pourra de nouveau se connecter.", bouton: "Réactiver", succes: "Compte réactivé." },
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
    <div className="rounded-md border border-line p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-ink">Occupation hebdomadaire</h4>
        <div className="flex items-center gap-3 text-[10px] text-ink-muted">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-accent" /> Publié</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm border border-dashed border-warning bg-warning-soft" /> Brouillon</span>
        </div>
      </div>
      <div className="grid grid-cols-[38px_repeat(6,minmax(0,1fr))] gap-1 text-[10px]">
        <span />
        {JOURS.map((j) => (
          <span key={j} className="rounded-sm bg-paper py-1 text-center font-semibold uppercase text-ink-muted" title={j}>
            {j.slice(0, 2)}
          </span>
        ))}
        {PLAGES.map((p) => (
          <div key={p.libelle} className="contents">
            <span className="tabular self-center text-[9px] text-ink-muted">{p.libelle}</span>
            {JOURS.map((j) => {
              const occupe = charge.creneaux.find((c) => c.jour === j && minutes(c.heureDebut) < minutes(p.fin) && minutes(p.debut) < minutes(c.heureFin));
              return (
                <span
                  key={j}
                  title={occupe ? `${occupe.ue.nom} · ${occupe.classe.nom} · ${occupe.heureDebut}-${occupe.heureFin}${occupe.statut === "brouillon" ? " (brouillon)" : ""}` : "Libre"}
                  className={`h-5 rounded-sm border ${occupe ? (occupe.statut === "brouillon" ? "border-dashed border-warning bg-warning-soft" : "border-accent/20 bg-accent") : "border-line bg-paper/50"}`}
                />
              );
            })}
          </div>
        ))}
      </div>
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
  const [actionCompte, setActionCompte] = useState<ActionCompte | null>(null);
  const [enCoursAction, setEnCoursAction] = useState(false);
  const [enEdition, setEnEdition] = useState<{ id: string; nom: string; prenom: string; contact: string; specialite: string; roleAdministratif: string } | null>(null);
  const [chargementEditionId, setChargementEditionId] = useState<string | null>(null);
  const [enregistrementEdition, setEnregistrementEdition] = useState(false);
  const [erreurEdition, setErreurEdition] = useState<string | null>(null);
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

  const confirmerAction = async () => {
    if (!actionCompte) return;
    setEnCoursAction(true);
    try {
      await api(`enseignants/${actionCompte.enseignant.id}/${actionCompte.type}`, { methode: "POST" });
      notifier(TEXTES_ACTION[actionCompte.type].succes);
      setActionCompte(null);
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
      setEnEdition({ id: c.id, nom: c.nom, prenom: c.prenom, contact: c.contact, specialite: c.specialite, roleAdministratif: c.roleAdministratif ?? "" });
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
        corps: { nom: enEdition.nom, prenom: enEdition.prenom, contact: enEdition.contact, specialite: enEdition.specialite, roleAdministratif: enEdition.roleAdministratif || null },
      });
      notifier("Enseignant modifié.");
      setEnEdition(null);
      await recharger();
    } catch (e) {
      setErreurEdition(messageErreur(e));
    } finally {
      setEnregistrementEdition(false);
    }
  };

  const comptesActifs = charges?.filter((c) => c.enseignant.statutCompte === "actif").length ?? 0;
  const totalUesAffectees = charges?.reduce((total, c) => total + c.ues.length, 0) ?? 0;
  const totalBrouillons = charges?.reduce((total, c) => total + c.creneaux.filter((creneau) => creneau.statut === "brouillon").length, 0) ?? 0;

  return (
    <div>
      <PageHeader
        titre="Enseignants"
        cas="CU32 · CU21"
        description="UE dont chacun est titulaire, volume horaire et créneaux occupés : l'information de disponibilité qui éclaire l'affectation, la planification et le choix d'un remplaçant."
        actions={
          <Bouton className="rounded-md" icone={<UserPlus size={15} />} onClick={() => setRecrutement(true)}>
            Enregistrer un recrutement
          </Bouton>
        }
      />
      <Card className="mb-4 rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Périmètre de la charge</p>
            <h2 className="mt-1 text-sm font-semibold text-ink">Filtrer les enseignants</h2>
          </div>
          <div className="grid min-w-0 flex-1 gap-3 sm:max-w-2xl sm:grid-cols-2">
            {/* Les licences et les masters ont des calendriers distincts, même si leurs semestres portent le même nom. */}
            <div className="min-w-0"><LibelleFiltre>Semestre</LibelleFiltre><Select className="w-full" variant="filter" value={semestreId} onChange={setSemestreChoisi} options={referentiel.semestres.map((s) => ({ value: s.id, label: `${s.libelle} · ${s.cycle === "licence" ? "Licences" : "Masters"}` }))} /></div>
            <div className="min-w-0"><LibelleFiltre>Département</LibelleFiltre><Select className="w-full" variant="filter" value={departementId} onChange={setDepartementId} options={[{ value: "", label: "Tous les départements" }, ...referentiel.departements.map((d) => ({ value: d.id, label: d.nom }))]} /></div>
          </div>
        </div>
      </Card>
      {charges && (
        <section aria-label="Résumé des enseignants" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: "Enseignants suivis", valeur: charges.length, ton: "text-ink" },
            { label: "Comptes actifs", valeur: comptesActifs, ton: "text-success" },
            { label: "UE affectées", valeur: totalUesAffectees, ton: "text-accent" },
            { label: "Créneaux brouillon", valeur: totalBrouillons, ton: totalBrouillons ? "text-warning" : "text-ink-muted" },
          ].map((stat) => (
            <Card key={stat.label} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
              <p className="text-xs text-ink-muted">{stat.label}</p>
              <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.ton}`}>{stat.valeur}</p>
            </Card>
          ))}
        </section>
      )}
      {!charges ? (
        <Chargement />
      ) : charges.length === 0 ? (
        <EtatVide icone={<UserPlus size={20} />} titre="Aucun enseignant dans ce périmètre" texte="Modifiez les filtres ou enregistrez un recrutement." />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {charges.map((c) => (
            <Card key={c.enseignant.id} className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-sm font-semibold text-accent">
                    {`${c.enseignant.prenom.charAt(0)}${c.enseignant.nom.charAt(0)}`.toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-ink">{c.enseignant.prenom} {c.enseignant.nom}</h3>
                    <p className="truncate text-xs text-ink-muted">{c.enseignant.specialite}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-ink-muted">{c.enseignant.matricule}</p>
                  </div>
                </div>
                {c.enseignant.statutCompte === "actif" && c.ues.length === 0 && c.creneaux.length === 0 ? <Badge tone="success">Disponible</Badge> : <BadgeCompte statut={c.enseignant.statutCompte} />}
              </div>
              <div className="flex flex-col gap-4 p-4">
                <dl className="grid grid-cols-3 gap-2">
                  <div className="rounded-md border border-line bg-paper/50 px-2.5 py-2">
                    <dt className="text-[10px] text-ink-muted">Volume des UE</dt>
                    <dd className="tabular mt-1 text-sm font-semibold text-ink">{c.volumePrevu} h</dd>
                  </div>
                  <div className="rounded-md border border-line bg-paper/50 px-2.5 py-2">
                    <dt className="text-[10px] text-ink-muted">Par semaine</dt>
                    <dd className="tabular mt-1 text-sm font-semibold text-ink">{c.heuresHebdo} h</dd>
                  </div>
                  <div className="rounded-md border border-warning/20 bg-warning-soft/50 px-2.5 py-2">
                    <dt className="text-[10px] text-warning">Provisoires</dt>
                    <dd className="tabular mt-1 text-sm font-semibold text-warning">{c.heuresHebdoProvisoires} h</dd>
                  </div>
                </dl>
                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-ink">UE titulaires</h4>
                    <span className="rounded-sm bg-paper px-1.5 py-0.5 text-[10px] text-ink-muted">{c.ues.length}</span>
                  </div>
                  {c.ues.length > 0 ? (
                    <ul className="grid gap-1.5 sm:grid-cols-2">
                      {c.ues.map((u) => (
                        <li key={u.id} title={u.nom} className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-line px-2.5 py-2">
                          <span className="truncate text-xs font-medium text-ink">{u.nom}</span>
                          <span className="tabular shrink-0 text-[10px] text-ink-muted">{u.volumeHoraire} h</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-md border border-dashed border-line px-3 py-3 text-xs text-ink-muted">Aucune UE affectée.</p>
                  )}
                </section>
                <GrilleDisponibilite charge={c} />
              </div>
              <div className="flex flex-wrap justify-end gap-1 border-t border-line px-3 py-2.5">
                <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Pencil size={13} />} chargement={chargementEditionId === c.enseignant.id} onClick={() => ouvrirEdition(c.enseignant.id)}>
                  Modifier
                </Bouton>
                {c.enseignant.statutCompte === "actif" && (
                  <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<Ban size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "suspension" })}>
                    Suspendre
                  </Bouton>
                )}
                {c.enseignant.statutCompte === "suspendu" && (
                  <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<RotateCcw size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "reactivation" })}>
                    Réactiver
                  </Bouton>
                )}
                <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Smartphone size={13} />} onClick={() => setActionCompte({ enseignant: c.enseignant, type: "reinitialisation-appareil" })}>
                  Réinitialiser l&apos;appareil
                </Bouton>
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
          <Bouton variante={actionCompte?.type === "suspension" ? "danger" : "primaire"} chargement={enCoursAction} onClick={confirmerAction}>
            {actionCompte ? TEXTES_ACTION[actionCompte.type].bouton : ""}
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={enEdition !== null} onClose={() => setEnEdition(null)} title="Modifier l'enseignant" description="Corrige une coquille sur l'identité ou le contact — sans effet sur les UE ou créneaux déjà affectés.">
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
              <FormField label="Téléphone">
                <input className={inputClasses} value={enEdition.contact} onChange={(e) => setEnEdition({ ...enEdition, contact: e.target.value })} placeholder="+242 06 …" inputMode="tel" />
              </FormField>
              <FormField label="Rôle administratif cumulé">
                <Select
                  value={enEdition.roleAdministratif}
                  onChange={(v) => setEnEdition({ ...enEdition, roleAdministratif: v })}
                  placeholder="Aucun"
                  options={[
                    { value: "", label: "Aucun" },
                    { value: "Gestionnaire de scolarité", label: "Gestionnaire de scolarité" },
                    { value: "Direction", label: "Direction" },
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
