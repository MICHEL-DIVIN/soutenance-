"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, MessageSquareText, Pencil, Phone, Plus, Send, Trash2, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { BadgeCompte, BadgeJustificatif, BadgePresence, Bouton, Chargement, EtatVide, Onglets, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useConfirmation } from "@/components/ui/Confirmation";
import { FiltresPeriode } from "@/components/restitution/FiltresPeriode";
import { StatutSms } from "@/components/auth/StatutSms";
import { api, messageErreur, urlApi, useDonnees, useReferentiel } from "@/lib/client/api";
import type { AssiduiteEtudiant, DossierEtudiant, EtudiantVue, ReponseSms, StatutEnvoiSms } from "@/lib/api-types";
import { LIBELLE_INSCRIPTION, LIBELLE_ROLE_BUREAU, type StatutInscription } from "@/lib/domain";
import { formatDate, formatDateComplete, formatDateLongue, formatHorodatage } from "@/lib/dates";
import { FenetreRefus } from "@/components/justificatifs/FenetreRefus";
import { EnteteFicheEtudiant } from "@/components/dossier/EnteteFicheEtudiant";
import { FenetreExport } from "@/components/restitution/FenetreExport";
import { EcranErreur } from "@/components/ui/EcranErreur";
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";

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
    <div className="flex justify-between gap-4 border-b border-line py-2.5 text-sm last:border-0">
      <span className="text-ink-muted">{libelle}</span>
      <span className="text-right font-medium text-ink">{valeur}</span>
    </div>
  );
}

function OngletDossier({ dossier, recharger }: { dossier: DossierEtudiant; recharger: () => void }) {
  const notifier = useToast();
  const confirmer = useConfirmation();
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
  // Avant activation, la Scolarité complète ou corrige le numéro ; après, l'étudiant le change lui-même.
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
    <div className="grid gap-6 xl:grid-cols-3">
      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Identité</h2>
          <Bouton
            taille="sm"
            variante="fantome"
            icone={<Pencil size={13} />}
            aria-label="Modifier"
            onClick={() => {
              setIdentite({ nom: dossier.nom, prenom: dossier.prenom, dateNaissance: dossier.dateNaissance, contact: dossier.contact });
              setIdentiteOuverte(true);
            }}
          >
            Modifier
          </Bouton>
        </div>
        <Ligne libelle="Matricule" valeur={dossier.matricule} />
        <Ligne libelle="Date de naissance" valeur={dossier.dateNaissance ? formatDateComplete(dossier.dateNaissance) : "À compléter"} />
        <div className="flex items-center justify-between gap-4 border-b border-line py-2.5 text-sm">
          <span className="text-ink-muted">Téléphone</span>
          <span className="flex items-center gap-2">
            {dossier.contact ? <span className="font-medium text-ink">{dossier.contact}</span> : <Badge tone="warning">À compléter</Badge>}
            {telephoneModifiable && (
              <Bouton taille="sm" variante="fantome" icone={<Phone size={13} />} onClick={() => setTelephone(dossier.contact ?? "")}>
                {dossier.contact ? "Corriger" : "Compléter"}
              </Bouton>
            )}
          </span>
        </div>
        <div className="flex items-center justify-between py-2.5 text-sm">
          <span className="text-ink-muted">Compte</span>
          <BadgeCompte statut={dossier.statutCompte} />
        </div>
        <Link href="/scolarite/comptes" className="text-xs font-medium text-accent hover:underline">
          Gérer le compte (suspension, appareil) →
        </Link>
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Inscriptions</h2>
        </div>
        <ul className="divide-y divide-line">
          {dossier.inscriptions.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium text-ink">
                  {i.annee} · {i.classe}
                </p>
                <p className="text-xs text-ink-muted">Inscrit le {formatDateComplete(i.dateInscription)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={i.statut === "actif" ? "success" : i.statut === "redoublant" ? "warning" : "neutral"}>{LIBELLE_INSCRIPTION[i.statut]}</Badge>
                <Bouton taille="sm" variante="fantome" onClick={() => setEdition({ id: i.id, statut: i.statut, classeId: i.classeId })}>
                  Modifier
                </Bouton>
              </div>
            </li>
          ))}
        </ul>
        {dossier.mandats.length > 0 && (
          <>
            <h3 className="mb-1 mt-4 text-sm font-semibold text-ink">Mandats au bureau de classe</h3>
            {dossier.mandats.map((m, k) => (
              <p key={k} className="text-sm text-ink-muted">
                {LIBELLE_ROLE_BUREAU[m.role]} · {m.classe} ({m.annee}), élu le {formatDate(m.dateElection)}
              </p>
            ))}
          </>
        )}
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Parents</h2>
          <Bouton taille="sm" variante="fantome" icone={<Plus size={13} />} onClick={() => setParentOuvert(true)}>
            Ajouter
          </Bouton>
        </div>
        {dossier.parents.length === 0 && <p className="text-sm text-ink-muted">Aucun parent : les absences ne pourront pas être notifiées.</p>}
        <ul className="divide-y divide-line">
          {dossier.parents.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
              <div>
                <p className="font-medium text-ink">
                  {p.prenom} {p.nom} <span className="font-normal text-ink-muted">· {p.lienFiliation}</span>
                </p>
                <p className="text-xs text-ink-muted">{p.contact}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Bouton
                  taille="sm"
                  variante="fantome"
                  icone={<Send size={13} />}
                  onClick={() => {
                    setTexteMessage("");
                    setMessageA({ id: p.id, prenom: p.prenom, nom: p.nom });
                  }}
                >
                  Message
                </Bouton>
                <Bouton taille="sm" variante="fantome" icone={<Pencil size={13} />} aria-label="Modifier" onClick={() => setParentEnEdition({ id: p.id, nom: p.nom, prenom: p.prenom, contact: p.contact, lienFiliation: p.lienFiliation })} />
                <Bouton
                  taille="sm"
                  variante="fantome"
                  icone={<Trash2 size={13} />}
                  aria-label="Retirer"
                  chargement={enCours}
                  onClick={async () => {
                    const ok = await confirmer({
                      titre: "Retirer ce parent ?",
                      texte: <>{p.prenom} {p.nom} ne sera plus rattaché à cet étudiant et ne recevra plus ses notifications.</>,
                      bouton: "Retirer",
                      danger: true,
                    });
                    if (ok) executer(() => api(`etudiants/${dossier.id}/parents/${p.id}`, { methode: "DELETE" }), "Parent retiré.");
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="self-start">
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-ink">
          <MessageSquareText size={16} className="text-accent" /> Notifications aux parents
        </h2>
        {(dossier.notifications ?? []).length === 0 && <p className="text-sm text-ink-muted">Aucune notification envoyée.</p>}
        <ul className="flex flex-col gap-3">
          {(dossier.notifications ?? []).slice(0, 12).map((n) => (
            <li key={n.id} className="rounded-xl bg-paper px-3 py-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <p className="text-ink-muted">
                  {formatHorodatage(n.date)} → {n.destinataire} · {LIBELLE_ENVOI[n.statut]}
                </p>
                {n.objet === "message_scolarite" && n.statut === "en_attente" && (
                  <button
                    type="button"
                    className="shrink-0 text-[11px] font-medium text-danger hover:underline"
                    onClick={async () => {
                      const ok = await confirmer({
                        titre: "Annuler ce message ?",
                        texte: "Ce message n'a pas encore été envoyé aux parents. Une fois annulé, il ne partira pas.",
                        bouton: "Annuler le message",
                        annuler: "Garder le message",
                        danger: true,
                      });
                      if (ok) executer(() => api(`etudiants/${dossier.id}/messages/${n.id}`, { methode: "DELETE" }), "Message annulé.");
                    }}
                  >
                    Annuler
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-ink">{n.message}</p>
            </li>
          ))}
        </ul>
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
              <input maxLength={30} className={inputClasses} value={telephone ?? ""} onChange={(e) => setTelephone(e.target.value)} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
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

      <Modal open={identiteOuverte} onClose={() => setIdentiteOuverte(false)} title="Modifier l'identité" description="Corrige une coquille à l'inscription - matricule et historique restent inchangés.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nom">
            <input maxLength={120} className={inputClasses} value={identite.nom} onChange={(e) => setIdentite({ ...identite, nom: e.target.value })} />
          </FormField>
          <FormField label="Prénom">
            <input maxLength={120} className={inputClasses} value={identite.prenom} onChange={(e) => setIdentite({ ...identite, prenom: e.target.value })} />
          </FormField>
          <FormField label="Date de naissance">
            <input type="date" className={inputClasses} value={identite.dateNaissance ?? ""} onChange={(e) => setIdentite({ ...identite, dateNaissance: e.target.value })} />
          </FormField>
          <FormField label="Téléphone">
            <input maxLength={30} className={inputClasses} value={identite.contact ?? ""} onChange={(e) => setIdentite({ ...identite, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
          </FormField>
        </div>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setIdentiteOuverte(false)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            onClick={async () => {
              if (await executer(() => api(`etudiants/${dossier.id}`, { methode: "PATCH", corps: { ...identite, dateNaissance: identite.dateNaissance || undefined, contact: identite.contact?.trim() || undefined } }), "Identité modifiée.")) setIdentiteOuverte(false);
            }}
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={parentOuvert} onClose={() => setParentOuvert(false)} title="Ajouter un parent">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nom">
            <input maxLength={120} className={inputClasses} value={parent.nom} onChange={(e) => setParent({ ...parent, nom: e.target.value })} />
          </FormField>
          <FormField label="Prénom">
            <input maxLength={120} className={inputClasses} value={parent.prenom} onChange={(e) => setParent({ ...parent, prenom: e.target.value })} />
          </FormField>
          <FormField label="Téléphone">
            <input maxLength={30} className={inputClasses} value={parent.contact} onChange={(e) => setParent({ ...parent, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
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
                <input maxLength={120} className={inputClasses} value={parentEnEdition.nom} onChange={(e) => setParentEnEdition({ ...parentEnEdition, nom: e.target.value })} />
              </FormField>
              <FormField label="Prénom">
                <input maxLength={120} className={inputClasses} value={parentEnEdition.prenom} onChange={(e) => setParentEnEdition({ ...parentEnEdition, prenom: e.target.value })} />
              </FormField>
              <FormField label="Téléphone">
                <input maxLength={30} className={inputClasses} value={parentEnEdition.contact} onChange={(e) => setParentEnEdition({ ...parentEnEdition, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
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
                placeholder="Ponctuel - hors absences et régularisations, déjà notifiées automatiquement."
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

/** CU16 - Dossier d'assiduité individuel, avec enchaînement possible sur CU18. */
function OngletAssiduite({ etudiantId }: { etudiantId: string }) {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  // CU16, étape 2 : le gestionnaire choisit une année académique et, au besoin, restreint à une période.
  const [anneeId, setAnneeId] = useState("");
  const [periode, setPeriode] = useState<{ du: string; au: string } | null>(null);
  const annee = referentiel?.annees.find((a) => a.id === (anneeId || referentiel.anneeCouranteId));
  const requete = new URLSearchParams({ ...(anneeId && { anneeId }), ...(periode && { du: periode.du, au: periode.au }) }).toString();
  const { donnees, erreur, nature, recharger } = useDonnees<AssiduiteEtudiant>(`etudiants/${etudiantId}/assiduite${requete ? `?${requete}` : ""}`);
  const [action, setAction] = useState<string | null>(null);
  // Refus en cours de rédaction (motif obligatoire, lu par l'étudiant) - voir FenetreRefus.
  const [aRefuser, setARefuser] = useState<{ id: string; libelle: string } | null>(null);
  if (erreur && !donnees) return <EcranErreur nature={nature ?? "inattendue"} message={erreur} onReessayer={recharger} accueil="/scolarite" />;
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          variant="pill"
          value={anneeId}
          onChange={(v) => {
            setAnneeId(v);
            setPeriode(null);
          }}
          options={[{ value: "", label: "Année en cours" }, ...(referentiel?.annees ?? []).filter((a) => a.id !== referentiel?.anneeCouranteId).map((a) => ({ value: a.id, label: `Année ${a.libelle}` }))]}
        />
        {annee && (
          <>
            <FiltresPeriode du={periode?.du ?? annee.dateDebut} au={periode?.au ?? annee.dateFin} onChange={(du, au) => setPeriode({ du, au })} />
            {periode && (
              <Bouton taille="sm" variante="secondaire" onClick={() => setPeriode(null)}>
                Toute l&apos;année
              </Bouton>
            )}
          </>
        )}
        <div className="ml-auto">
          {/* Les présences de CET étudiant seul, éventuellement pour un cours précis. */}
          <FenetreExport
            libelle="Exporter ses présences"
            etats={[{ valeur: "presences", libelle: "Présences de l'étudiant", description: "Toutes ses séances de la période, ou celles d'un cours précis." }]}
            filtres={["ue", "periode"]}
            initial={{ du: periode?.du ?? annee?.dateDebut, au: periode?.au ?? annee?.dateFin }}
            fixes={{ etudiantId }}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[
          ["Taux de présence", `${totaux.taux}%`],
          ["Séances", totaux.seances],
          ["Absences non justifiées", totaux.absents],
          ["Absences justifiées", totaux.justifiees],
          ["Justificatifs en attente", totaux.enAttente],
        ].map(([l, v]) => (
          <Card key={l as string} className="py-4">
            <p className="text-xs text-ink-muted">{l}</p>
            <p className="tabular mt-1 font-display text-2xl font-medium text-ink">{v}</p>
          </Card>
        ))}
      </div>
      <div>
        <Card className="p-0">
          {donnees.lignes.length === 0 ? (
            <EtatVide titre="Aucune présence enregistrée sur la période" />
          ) : (
            <ul className="divide-y divide-line">
              {donnees.lignes.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <div className="min-w-[200px] flex-1">
                    <p className="text-sm font-medium text-ink">
                      {l.seance.ue.nom}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {formatDateLongue(l.seance.date)}, {l.seance.heureDebut}–{l.seance.heureFin} · {l.modeValidation === "manuel" ? `saisie manuelle${l.sansTelephone ? " · sans téléphone" : ""}` : l.modeValidation === "automatique_differe" ? "scan hors ligne" : "automatique"}
                    </p>
                    {l.motifJustificatif && (
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Motif : {l.motifJustificatif}
                        {l.fichiers.map((piece, i) => (
                          <span key={piece.id}>
                            {" · "}
                            <a href={urlApi(piece.url)} target="_blank" rel="noreferrer" className="font-medium text-accent hover:underline">
                              {l.fichiers.length > 1 ? `pièce ${i + 1}` : "pièce jointe"}
                            </a>
                          </span>
                        ))}
                      </p>
                    )}
                    {l.statutValidationJustificatif === "refuse" && l.motifRefus && <p className="mt-0.5 text-xs text-danger">Refusé : {l.motifRefus}</p>}
                  </div>
                  <BadgePresence statut={l.statut} />
                  {l.statutValidationJustificatif && <BadgeJustificatif statut={l.statutValidationJustificatif} />}
                  {l.statutValidationJustificatif === "en_attente" && (
                    <div className="flex gap-1.5">
                      <Bouton taille="sm" icone={<Check size={13} />} chargement={action === l.id + "valide"} onClick={() => statuer(l.id, "valide")}>
                        Valider
                      </Bouton>
                      <Bouton taille="sm" variante="secondaire" icone={<X size={13} />} chargement={action === l.id + "refuse"} onClick={() => setARefuser({ id: l.id, libelle: `${l.seance.ue.nom}, ${formatDateLongue(l.seance.date)}` })}>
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
      <FenetreRefus
        ouvert={aRefuser !== null}
        description={aRefuser?.libelle}
        enCours={aRefuser !== null && action === aRefuser.id + "refuse"}
        onAnnuler={() => setARefuser(null)}
        onConfirmer={(motif) => aRefuser && void statuer(aRefuser.id, "refuse", motif)}
      />
    </div>
  );
}

export default function PageDossierEtudiant() {
  const { id } = useParams<{ id: string }>();
  const { donnees: dossier, erreur, nature, recharger } = useDonnees<DossierEtudiant>(`etudiants/${id}`);
  const [onglet, setOnglet] = useState<"dossier" | "assiduite">("dossier");

  if (erreur && !dossier) return <EcranErreur nature={nature ?? "inattendue"} message={erreur} onReessayer={recharger} accueil="/scolarite" titre={nature === "introuvable" ? "Étudiant introuvable" : undefined} />;
  if (!dossier) return <Chargement />;

  return (
    <div>
      <Link href="/scolarite/etudiants" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft size={15} /> Inscriptions
      </Link>
      <EnteteFicheEtudiant
        dossier={dossier}
        recharger={() => void recharger()}
        cas={onglet === "dossier" ? "" : "CU16"}
        actions={
          <Onglets
            valeur={onglet}
            onChange={setOnglet}
            options={[
              { valeur: "dossier", libelle: "Dossier" },
              { valeur: "assiduite", libelle: "Assiduité" },
            ]}
          />
        }
      />
      {onglet === "dossier" ? <OngletDossier dossier={dossier} recharger={() => void recharger()} /> : <OngletAssiduite etudiantId={dossier.id} />}
    </div>
  );
}
