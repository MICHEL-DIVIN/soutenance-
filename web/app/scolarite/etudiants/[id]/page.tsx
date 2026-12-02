"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, MessageSquareText, Pencil, Phone, Plus, Send, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, BadgeCompte, BadgeJustificatif, BadgePresence, Bouton, Chargement, EtatVide, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
import { StatutSms } from "@/components/auth/StatutSms";
import { api, messageErreur, urlApi, useDonnees, useReferentiel } from "@/lib/client/api";
import type { AssiduiteEtudiant, DossierEtudiant, EtudiantVue, ReponseSms, StatutEnvoiSms } from "@/lib/api-types";
import { LIBELLE_INSCRIPTION, LIBELLE_ROLE_BUREAU, type StatutInscription } from "@/lib/domain";
import { formatDate, formatDateLongue, formatHorodatage } from "@/lib/dates";
import { FenetreRefus } from "@/components/justificatifs/FenetreRefus";
import { EnteteFicheEtudiant } from "@/components/dossier/EnteteFicheEtudiant";
import { FenetreExport } from "@/components/restitution/FenetreExport";

const LIBELLE_ENVOI: Record<StatutEnvoiSms, string> = {
  envoye: "envoyé",
  en_attente: "en cours d'envoi",
  echec: "échec de l'envoi",
  non_configure: "non envoyé (passerelle absente)",
  bloque: "non envoyé (numéro non autorisé)",
  simule: "ancien envoi simulé",
};

function Ligne({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div className="grid grid-cols-[minmax(90px,0.7fr)_minmax(0,1.3fr)] gap-3 border-b border-line py-3 last:border-0">
      <span className="text-xs font-medium text-ink-muted">{libelle}</span>
      <span className="break-words text-right text-sm font-medium text-ink">{valeur}</span>
    </div>
  );
}

function OngletDossier({ dossier, recharger }: { dossier: DossierEtudiant; recharger: () => void }) {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const [parentOuvert, setParentOuvert] = useState(false);
  const [parent, setParent] = useState({ nom: dossier.nom, prenom: "", contact: "", lienFiliation: "Mère" });
  const [parentEnEdition, setParentEnEdition] = useState<{ id: string; nom: string; prenom: string; contact: string; lienFiliation: string } | null>(null);
  const [identiteOuverte, setIdentiteOuverte] = useState(false);
  const [identite, setIdentite] = useState({ nom: dossier.nom, prenom: dossier.prenom, dateNaissance: dossier.dateNaissance, contact: dossier.contact });
  const [messageA, setMessageA] = useState<{ id: string; prenom: string; nom: string } | null>(null);
  const [texteMessage, setTexteMessage] = useState("");
  const [edition, setEdition] = useState<{ id: string; statut: StatutInscription; classeId: string } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [telephone, setTelephone] = useState<string | null>(null);
  const [smsTelephone, setSmsTelephone] = useState<ReponseSms["sms"]>();
  // Avant activation, la Scolarité complète ou corrige le numéro ; après, l'étudiant le change lui-même (CU34).
  const telephoneModifiable = dossier.statutCompte === "en_attente_activation";

  const enregistrerTelephone = async () => {
    setEnCours(true);
    try {
      const r = await api<{ etudiant: EtudiantVue } & ReponseSms>(`etudiants/${dossier.id}/telephone`, { methode: "PATCH", corps: { contact: telephone } });
      setSmsTelephone(r.sms);
      notifier("Numéro enregistré, matricule envoyé par SMS.");
      recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const executer = async (fn: () => Promise<unknown>, message: string) => {
    setEnCours(true);
    try {
      await fn();
      notifier(message);
      recharger();
      return true;
    } catch (e) {
      notifier(messageErreur(e), "danger");
      return false;
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-12">
      <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none xl:col-span-5" style={{ boxShadow: "none" }}>
        <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/50 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Identité et compte</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Informations personnelles de l’étudiant.</p>
          </div>
          <Bouton
            className="rounded-md"
            taille="sm"
            variante="fantome"
            icone={<Pencil size={13} />}
            aria-label="Modifier l’identité"
            onClick={() => {
              setIdentite({ nom: dossier.nom, prenom: dossier.prenom, dateNaissance: dossier.dateNaissance, contact: dossier.contact });
              setIdentiteOuverte(true);
            }}
          >
            Modifier
          </Bouton>
        </div>
        <div className="p-4">
          <Ligne libelle="Matricule" valeur={dossier.matricule} />
          <Ligne libelle="Date de naissance" valeur={formatDateLongue(dossier.dateNaissance)} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3">
            <span className="text-xs font-medium text-ink-muted">Téléphone</span>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {dossier.contact ? <span className="text-sm font-medium text-ink">{dossier.contact}</span> : <Badge tone="warning">À compléter</Badge>}
              {telephoneModifiable && (
                <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Phone size={13} />} onClick={() => setTelephone(dossier.contact ?? "")}>
                  {dossier.contact ? "Corriger" : "Compléter"}
                </Bouton>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 py-3">
            <span className="text-xs font-medium text-ink-muted">Compte</span>
            <BadgeCompte statut={dossier.statutCompte} />
          </div>
          <Link href="/scolarite/comptes" className="mt-1 inline-flex rounded-md border border-border px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:bg-paper hover:text-accent">
            Gérer le compte · suspension et appareil
          </Link>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:col-span-7">
        <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
          <div className="border-b border-line bg-paper/50 px-4 py-3">
            <h2 className="text-sm font-semibold text-ink">Inscriptions</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Parcours annuel de l’étudiant.</p>
          </div>
          <div className="p-3">
            {dossier.inscriptions.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {dossier.inscriptions.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{i.classe}</p>
                      <p className="mt-0.5 text-xs text-ink-muted">{i.annee} · inscrit le {i.dateInscription}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={i.statut === "actif" ? "success" : i.statut === "redoublant" ? "warning" : "neutral"}>{LIBELLE_INSCRIPTION[i.statut]}</Badge>
                      <Bouton className="rounded-md" taille="sm" variante="fantome" onClick={() => setEdition({ id: i.id, statut: i.statut, classeId: i.classeId })}>
                        Modifier
                      </Bouton>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-md border border-dashed border-line px-3 py-5 text-center text-xs text-ink-muted">Aucune inscription enregistrée.</p>
            )}
            {dossier.mandats.length > 0 && (
              <div className="mt-3 border-t border-line pt-3">
                <h3 className="mb-2 text-xs font-semibold text-ink">Mandats au bureau de classe</h3>
                <ul className="flex flex-col gap-1.5">
                  {dossier.mandats.map((m, k) => (
                    <li key={k} className="rounded-md bg-paper/60 px-3 py-2 text-xs text-ink-muted">
                      {LIBELLE_ROLE_BUREAU[m.role]} · {m.classe} ({m.annee}), élu le {m.dateElection}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>

        <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
          <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/50 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Parents et tuteurs</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Contacts pour les notifications d’absence.</p>
            </div>
            <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<Plus size={13} />} onClick={() => setParentOuvert(true)}>
              Ajouter
            </Bouton>
          </div>
          <div className="p-3">
            {dossier.parents.length === 0 && <p className="mb-2 rounded-md border border-dashed border-warning/30 bg-warning-soft/40 px-3 py-2 text-xs text-ink-muted">Aucun parent renseigné : les absences ne pourront pas être notifiées.</p>}
            <ul className="flex flex-col gap-2">
              {dossier.parents.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{p.prenom} {p.nom}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">{p.lienFiliation} · {p.contact}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Send size={13} />} onClick={() => { setTexteMessage(""); setMessageA({ id: p.id, prenom: p.prenom, nom: p.nom }); }}>
                      Message
                    </Bouton>
                    <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Pencil size={13} />} aria-label={`Modifier ${p.prenom} ${p.nom}`} onClick={() => setParentEnEdition({ id: p.id, nom: p.nom, prenom: p.prenom, contact: p.contact, lienFiliation: p.lienFiliation })} />
                    <Bouton
                      className="rounded-md text-danger"
                      taille="sm"
                      variante="fantome"
                      icone={<Trash2 size={13} />}
                      aria-label={`Retirer ${p.prenom} ${p.nom}`}
                      chargement={enCours}
                      onClick={() => {
                        if (confirm(`Retirer ${p.prenom} ${p.nom} des parents de cet étudiant ?`)) executer(() => api(`etudiants/${dossier.id}/parents/${p.id}`, { methode: "DELETE" }), "Parent retiré.");
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none xl:col-span-12" style={{ boxShadow: "none" }}>
        <div className="flex items-center gap-3 border-b border-line bg-paper/50 px-4 py-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent-soft text-accent"><MessageSquareText size={16} /></span>
          <div>
            <h2 className="text-sm font-semibold text-ink">Notifications aux parents</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Historique des messages envoyés ou en attente.</p>
          </div>
        </div>
        {(dossier.notifications ?? []).length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-ink-muted">Aucune notification envoyée.</p>
        ) : (
          <ul className="grid gap-2 p-3 md:grid-cols-2">
            {(dossier.notifications ?? []).slice(0, 12).map((n) => (
              <li key={n.id} className="rounded-md border border-line p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink">{n.destinataire}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{formatHorodatage(n.date)} · {LIBELLE_ENVOI[n.statut]}</p>
                  </div>
                  {n.objet === "message_scolarite" && n.statut === "en_attente" && (
                    <button
                      type="button"
                      className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-danger hover:bg-danger-soft"
                      onClick={() => {
                        if (confirm("Annuler ce message pas encore envoyé ?")) executer(() => api(`etudiants/${dossier.id}/messages/${n.id}`, { methode: "DELETE" }), "Message annulé.");
                      }}
                    >
                      Annuler
                    </button>
                  )}
                </div>
                <p className="mt-2 border-t border-line pt-2 text-xs leading-5 text-ink-muted">{n.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={telephone !== null}
        onClose={() => {
          setTelephone(null);
          setSmsTelephone(undefined);
        }}
        title="Téléphone de l'étudiant"
        description="Le matricule lui est envoyé par SMS à ce numéro. Il activera ensuite son compte depuis l'application mobile."
      >
        {smsTelephone ? (
          <div className="flex flex-col gap-4">
            <StatutSms sms={smsTelephone} />
            <ModalFooter>
              <Bouton
                onClick={() => {
                  setTelephone(null);
                  setSmsTelephone(undefined);
                }}
              >
                Terminer
              </Bouton>
            </ModalFooter>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <FormField label="Numéro">
              <input className={inputClasses} value={telephone ?? ""} onChange={(e) => setTelephone(e.target.value)} placeholder="+242 06 …" inputMode="tel" />
            </FormField>
            <ModalFooter>
              <Bouton variante="secondaire" onClick={() => setTelephone(null)}>
                Annuler
              </Bouton>
              <Bouton chargement={enCours} disabled={!telephone?.trim()} onClick={enregistrerTelephone}>
                Enregistrer et envoyer le matricule
              </Bouton>
            </ModalFooter>
          </div>
        )}
      </Modal>

      <Modal open={edition !== null} onClose={() => setEdition(null)} title="Modifier l'inscription">
        {edition && (
          <div className="flex flex-col gap-4">
            <FormField label="Statut">
              <Select value={edition.statut} onChange={(v) => setEdition({ ...edition, statut: v as StatutInscription })} options={(Object.keys(LIBELLE_INSCRIPTION) as StatutInscription[]).map((s) => ({ value: s, label: LIBELLE_INSCRIPTION[s] }))} />
            </FormField>
            <FormField label="Classe">
              <Select value={edition.classeId} onChange={(v) => setEdition({ ...edition, classeId: v })} options={(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))} />
            </FormField>
            <ModalFooter>
              <Bouton variante="secondaire" onClick={() => setEdition(null)}>
                Annuler
              </Bouton>
              <Bouton
                chargement={enCours}
                onClick={async () => {
                  if (await executer(() => api(`inscriptions/${edition.id}`, { methode: "PATCH", corps: { statut: edition.statut, classeId: edition.classeId } }), "Inscription mise à jour.")) setEdition(null);
                }}
              >
                Enregistrer
              </Bouton>
            </ModalFooter>
          </div>
        )}
      </Modal>

      <Modal open={identiteOuverte} onClose={() => setIdentiteOuverte(false)} title="Modifier l'identité" description="Corrige une coquille à l'inscription — matricule et historique restent inchangés.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nom">
            <input className={inputClasses} value={identite.nom} onChange={(e) => setIdentite({ ...identite, nom: e.target.value })} />
          </FormField>
          <FormField label="Prénom">
            <input className={inputClasses} value={identite.prenom} onChange={(e) => setIdentite({ ...identite, prenom: e.target.value })} />
          </FormField>
          <FormField label="Date de naissance">
            <input type="date" className={inputClasses} value={identite.dateNaissance} onChange={(e) => setIdentite({ ...identite, dateNaissance: e.target.value })} />
          </FormField>
          <FormField label="Téléphone">
            <input className={inputClasses} value={identite.contact ?? ""} onChange={(e) => setIdentite({ ...identite, contact: e.target.value })} inputMode="tel" />
          </FormField>
        </div>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setIdentiteOuverte(false)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            onClick={async () => {
              if (await executer(() => api(`etudiants/${dossier.id}`, { methode: "PATCH", corps: { ...identite, contact: identite.contact?.trim() || undefined } }), "Identité modifiée.")) setIdentiteOuverte(false);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={parentOuvert} onClose={() => setParentOuvert(false)} title="Ajouter un parent">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nom">
            <input className={inputClasses} value={parent.nom} onChange={(e) => setParent({ ...parent, nom: e.target.value })} />
          </FormField>
          <FormField label="Prénom">
            <input className={inputClasses} value={parent.prenom} onChange={(e) => setParent({ ...parent, prenom: e.target.value })} />
          </FormField>
          <FormField label="Téléphone">
            <input className={inputClasses} value={parent.contact} onChange={(e) => setParent({ ...parent, contact: e.target.value })} inputMode="tel" />
          </FormField>
          <FormField label="Lien de filiation">
            <Select
              value={parent.lienFiliation}
              onChange={(v) => setParent({ ...parent, lienFiliation: v })}
              options={["Mère", "Père", "Tuteur"].map((l) => ({
                value: l,
                label: l,
                // "Mère"/"Père" : un seul par étudiant (contrôle refait côté serveur de toute façon).
                disabled: l !== "Tuteur" && dossier.parents.some((p) => p.lienFiliation === l),
              }))}
            />
          </FormField>
        </div>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setParentOuvert(false)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            onClick={async () => {
              if (await executer(() => api(`etudiants/${dossier.id}/parents`, { methode: "POST", corps: parent }), "Parent ajouté.")) setParentOuvert(false);
            }}
          >
            Ajouter
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={parentEnEdition !== null} onClose={() => setParentEnEdition(null)} title="Modifier un parent">
        {parentEnEdition && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Nom">
                <input className={inputClasses} value={parentEnEdition.nom} onChange={(e) => setParentEnEdition({ ...parentEnEdition, nom: e.target.value })} />
              </FormField>
              <FormField label="Prénom">
                <input className={inputClasses} value={parentEnEdition.prenom} onChange={(e) => setParentEnEdition({ ...parentEnEdition, prenom: e.target.value })} />
              </FormField>
              <FormField label="Téléphone">
                <input className={inputClasses} value={parentEnEdition.contact} onChange={(e) => setParentEnEdition({ ...parentEnEdition, contact: e.target.value })} inputMode="tel" />
              </FormField>
              <FormField label="Lien de filiation">
                <Select
                  value={parentEnEdition.lienFiliation}
                  onChange={(v) => setParentEnEdition({ ...parentEnEdition, lienFiliation: v })}
                  options={["Mère", "Père", "Tuteur"].map((l) => ({
                    value: l,
                    label: l,
                    disabled: l !== "Tuteur" && l !== parentEnEdition.lienFiliation && dossier.parents.some((p) => p.lienFiliation === l),
                  }))}
                />
              </FormField>
            </div>
            <ModalFooter>
              <Bouton variante="secondaire" onClick={() => setParentEnEdition(null)}>
                Annuler
              </Bouton>
              <Bouton
                chargement={enCours}
                onClick={async () => {
                  const { id, ...corps } = parentEnEdition;
                  if (await executer(() => api(`etudiants/${dossier.id}/parents/${id}`, { methode: "PATCH", corps }), "Parent modifié.")) setParentEnEdition(null);
                }}
              >
                Enregistrer
              </Bouton>
            </ModalFooter>
          </>
        )}
      </Modal>

      <Modal open={messageA !== null} onClose={() => setMessageA(null)} title={messageA ? `Message à ${messageA.prenom} ${messageA.nom}` : ""}>
        {messageA && (
          <>
            <FormField label="Message">
              <textarea
                className={inputClasses}
                rows={4}
                maxLength={300}
                value={texteMessage}
                onChange={(e) => setTexteMessage(e.target.value)}
                placeholder="Ponctuel — hors absences et régularisations, déjà notifiées automatiquement."
              />
            </FormField>
            <p className="mt-1 text-right text-xs text-ink-muted">{texteMessage.length}/300</p>
            <ModalFooter>
              <Bouton variante="secondaire" onClick={() => setMessageA(null)}>
                Annuler
              </Bouton>
              <Bouton
                icone={<Send size={13} />}
                chargement={enCours}
                onClick={async () => {
                  const parentId = messageA.id;
                  setEnCours(true);
                  try {
                    const r = await api<{ statut: StatutEnvoiSms }>(`etudiants/${dossier.id}/parents/${parentId}/message`, { methode: "POST", corps: { message: texteMessage } });
                    notifier(r.statut === "envoye" ? "Message envoyé." : `Message enregistré (${LIBELLE_ENVOI[r.statut]}).`, r.statut === "envoye" ? "success" : "danger");
                    recharger();
                    setMessageA(null);
                  } catch (e) {
                    notifier(messageErreur(e), "danger");
                  } finally {
                    setEnCours(false);
                  }
                }}
              >
                Envoyer
              </Bouton>
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
}

/** CU31 — Dossier d'assiduité individuel, avec enchaînement possible sur CU14. */
function OngletAssiduite({ etudiantId }: { etudiantId: string }) {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  // CU31, étape 2 : le gestionnaire choisit une année académique et, au besoin, restreint à une période.
  const [anneeId, setAnneeId] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const annee = referentiel?.annees.find((a) => a.id === (anneeId || referentiel.anneeCouranteId));
  const requete = new URLSearchParams({ ...(anneeId && { anneeId }), ...(periode && { du: periode.du, au: periode.au }) }).toString();
  const { donnees, erreur, recharger } = useDonnees<AssiduiteEtudiant>(`etudiants/${etudiantId}/assiduite${requete ? `?${requete}` : ""}`);
  const [action, setAction] = useState<string | null>(null);
  // Refus en cours de rédaction (motif obligatoire, lu par l'étudiant) — voir FenetreRefus.
  const [aRefuser, setARefuser] = useState<{ id: string; libelle: string } | null>(null);
  if (erreur) return <Alerte>{erreur}</Alerte>;
  if (!donnees) return <Chargement />;
  const { totaux } = donnees;

  // "valide"/"refuse" : la valeur attendue par `DecisionJustificatifDto` côté backend, pas l'infinitif du bouton.
  const statuer = async (presenceId: string, decision: "valide" | "refuse", motif?: string) => {
    setAction(presenceId + decision);
    try {
      await api(`presences/${presenceId}/decision`, { methode: "POST", corps: { decision, motif } });
      setARefuser(null);
      notifier(decision === "valide" ? "Justificatif validé." : "Justificatif refusé.");
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setAction(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-[180px]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Période étudiée</p>
            <p className="mt-1 text-sm font-semibold text-ink">Filtrer l’assiduité</p>
          </div>
          <div className="flex flex-1 flex-wrap items-end gap-3">
            <div className="w-full min-w-[200px] sm:w-auto">
              <LibelleFiltre>Année académique</LibelleFiltre>
              <Select
                className="w-full sm:min-w-[220px]"
                variant="filter"
                value={anneeId}
                onChange={(v) => {
                  setAnneeId(v);
                  setPeriode(null);
                }}
                options={[{ value: "", label: "Année en cours" }, ...(referentiel?.annees ?? []).filter((a) => a.id !== referentiel?.anneeCouranteId).map((a) => ({ value: a.id, label: `Année ${a.libelle}` }))]}
              />
            </div>
            {annee && (
              <>
                <FiltresPeriode du={periode?.du ?? annee.dateDebut} au={periode?.au ?? annee.dateFin} onChange={(du, au) => setPeriode({ du, au })} />
                {periode && (
                  <Bouton className="rounded-md" taille="sm" variante="secondaire" onClick={() => setPeriode(null)}>
                    Toute l&apos;année
                  </Bouton>
                )}
              </>
            )}
          </div>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Taux de présence", `${totaux.taux}%`],
          ["Séances", totaux.seances],
          ["Absences non justifiées", totaux.absents],
          ["Absences justifiées", totaux.justifiees],
          ["Justificatifs en attente", totaux.enAttente],
        ].map(([l, v]) => (
          <Card key={l as string} className="rounded-lg border border-border p-3.5 shadow-none" style={{ boxShadow: "none" }}>
            <p className="text-xs text-ink-muted">{l}</p>
            <p className={`tabular mt-1 font-display text-2xl font-medium ${l === "Justificatifs en attente" && Number(v) > 0 ? "text-warning" : l === "Absences non justifiées" && Number(v) > 0 ? "text-danger" : "text-ink"}`}>{v}</p>
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
        <div className="border-b border-line bg-paper/50 px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Historique des présences</h2>
          <p className="mt-0.5 text-xs text-ink-muted">Pointages, absences et justificatifs sur la période.</p>
        </div>
        {donnees.lignes.length === 0 ? (
          <EtatVide titre="Aucune présence enregistrée sur la période" />
        ) : (
          <ul className="flex flex-col gap-2 p-3">
            {donnees.lignes.map((l) => (
              <li key={l.id} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-ink">{l.seance.ue.nom}</h3>
                    <BadgePresence statut={l.statut} />
                    {l.statutValidationJustificatif && <BadgeJustificatif statut={l.statutValidationJustificatif} />}
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    {formatDateLongue(l.seance.date)}, {l.seance.heureDebut}–{l.seance.heureFin} · {l.modeValidation === "manuel" ? `saisie manuelle${l.sansTelephone ? " · sans téléphone" : ""}` : "validation automatique"}
                  </p>
                  {l.motifJustificatif && (
                    <p className="mt-1 text-xs text-ink-muted">
                      Motif : {l.motifJustificatif}
                      {l.fichierJustificatif && (
                        <>
                          {" · "}
                          <a href={urlApi(l.fichierJustificatif)} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                            consulter la pièce jointe
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
                {l.statutValidationJustificatif === "en_attente" && (
                  <div className="flex gap-1.5 sm:justify-end">
                    <Bouton className="rounded-md" taille="sm" icone={<Check size={13} />} chargement={action === l.id + "valide"} onClick={() => statuer(l.id, "valide")}>
                      Valider
                    </Bouton>
                    <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<X size={13} />} onClick={() => statuer(l.id, "refuse")}>
                      Refuser
                    </Bouton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export default function PageDossierEtudiant() {
  const { id } = useParams<{ id: string }>();
  const { donnees: dossier, erreur, recharger } = useDonnees<DossierEtudiant>(`etudiants/${id}`);
  const [onglet, setOnglet] = useState<"dossier" | "assiduite">("dossier");

  if (erreur) return <Alerte>{erreur}</Alerte>;
  if (!dossier) return <Chargement />;
  const initiales = `${dossier.prenom.charAt(0)}${dossier.nom.charAt(0)}`.toUpperCase();

  return (
    <div>
      <Link href="/scolarite/etudiants" className="mb-4 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:bg-paper hover:text-ink">
        <ArrowLeft size={15} /> Inscriptions
      </Link>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-surface p-4 shadow-none">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-accent-soft font-display text-lg font-semibold text-accent">{initiales}</span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Dossier étudiant · CU9 / CU31</p>
            <h1 className="mt-1 truncate font-display text-xl font-medium text-ink">{dossier.prenom} {dossier.nom}</h1>
            <p className="mt-0.5 truncate text-xs text-ink-muted">{dossier.matricule} · {dossier.inscription?.classe ?? "sans inscription"}</p>
          </div>
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            <BadgeCompte statut={dossier.statutCompte} />
            {dossier.inscription && <Badge tone={dossier.inscription.statut === "actif" ? "success" : "warning"}>{LIBELLE_INSCRIPTION[dossier.inscription.statut]}</Badge>}
          </div>
        </div>
        <div role="tablist" aria-label="Sections du dossier" className="flex gap-1 rounded-md border border-border bg-paper p-1">
          {([
            { valeur: "dossier", libelle: "Dossier" },
            { valeur: "assiduite", libelle: "Assiduité" },
          ] as const).map((tab) => (
            <button
              key={tab.valeur}
              type="button"
              role="tab"
              aria-selected={onglet === tab.valeur}
              onClick={() => setOnglet(tab.valeur)}
              className={`cursor-pointer rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${onglet === tab.valeur ? "bg-accent text-white" : "text-ink-muted hover:bg-surface hover:text-ink"}`}
            >
              {tab.libelle}
            </button>
          ))}
        </div>
      </div>
      {onglet === "dossier" ? <OngletDossier dossier={dossier} recharger={() => void recharger()} /> : <OngletAssiduite etudiantId={dossier.id} />}
    </div>
  );
}
