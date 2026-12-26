"use client";

import { useState } from "react";
import { Ban, FilterX, KeyRound, LogOut, MonitorSmartphone, RotateCcw, ShieldCheck, UserCog, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, BadgeCompte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { CompteAdministrationVue, SessionAdministrationVue } from "@/lib/api-types";
import { ROLE_LIBELLE, type Role } from "@/lib/domain";
import { formatHorodatage } from "@/lib/dates";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";
import { correspond } from "@/components/ui/FiltreClasses";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { MESSAGE_FORMAT_TELEPHONE, MOTIF_TELEPHONE } from "@/lib/telephone";
import { FenetreCreationEnseignant } from "@/components/admin/FenetreCreationEnseignant";

const LIBELLE_TYPE: Record<CompteAdministrationVue["type"], string> = {
  etudiant: "Étudiant",
  enseignant: "Enseignant",
  personnel: "Personnel administratif",
  administrateur: "Administrateur",
};

/** Les valeurs restent celles de la base (`fonction_administrative`) ; seuls les libellés suivent le mémoire. */
const SERVICES = [
  { value: "Gestionnaire de scolarité", label: "Division de la scolarité et des examens" },
  { value: "Direction", label: "Division des affaires pédagogiques" },
];
const libelleService = (v: string | null) => SERVICES.find((s) => s.value === v)?.label ?? v;
/** Rôles affichés avec les noms de divisions du mémoire (« division des affaires pédagogiques », « division de la scolarité et des examens »). */
const libelleRole = (r: Role) => (r === "direction" ? "Division des affaires pédagogiques" : r === "scolarite" ? "Division de la scolarité et des examens" : ROLE_LIBELLE[r]);

type Filtres = { q: string; type: string; statut: string };
const AUCUN_FILTRE: Filtres = { q: "", type: "", statut: "" };
const FORMULAIRE_VIDE = { nom: "", prenom: "", contact: "", fonction: "" };

type Action = { compte: CompteAdministrationVue; type: "suspension" | "reactivation" };
/** Seuls l'enseignant et le personnel reçoivent un mot de passe temporaire depuis cet écran. */
const peutReinitialiser = (c: CompteAdministrationVue) => c.type === "enseignant" || c.type === "personnel";

/**
 * Espace de l'administrateur. Il voit tous les comptes, crée ceux du personnel (enseignants compris),
 * donne ou retire un rôle administratif à un enseignant, suspend ou réactive un compte, ferme ses sessions et
 * réinitialise son mot de passe. Il ne voit aucune donnée
 * pédagogique : ni présences, ni justificatifs, ni emploi du temps.
 */
export default function PageComptesEtRoles() {
  const notifier = useToast();
  const { donnees: comptes, erreur, nature, recharger } = useDonnees<CompteAdministrationVue[]>("administration/comptes");
  const [filtres, setFiltres] = useState<Filtres>(AUCUN_FILTRE);
  const [creation, setCreation] = useState(false);
  const [creationEnseignant, setCreationEnseignant] = useState(false);
  const [form, setForm] = useState(FORMULAIRE_VIDE);
  const [erreurForm, setErreurForm] = useState<string | null>(null);
  const [roleDe, setRoleDe] = useState<{ compte: CompteAdministrationVue; valeur: string } | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [connexionsDe, setConnexionsDe] = useState<CompteAdministrationVue | null>(null);
  const [sessions, setSessions] = useState<SessionAdministrationVue[] | null>(null);
  const [confirmerMotDePasse, setConfirmerMotDePasse] = useState(false);

  const ouvrirConnexions = async (c: CompteAdministrationVue) => {
    setConnexionsDe(c);
    setSessions(null);
    setConfirmerMotDePasse(false);
    try {
      setSessions(await api<SessionAdministrationVue[]>(`administration/comptes/${c.id}/sessions`));
    } catch (e) {
      notifier(messageErreur(e), "danger");
      setConnexionsDe(null);
    }
  };
  const agirSurConnexions = async (travail: () => Promise<unknown>, succes: string) => {
    if (!connexionsDe) return;
    setEnCours(true);
    try {
      await travail();
      notifier(succes);
      setConfirmerMotDePasse(false);
      setSessions(await api<SessionAdministrationVue[]>(`administration/comptes/${connexionsDe.id}/sessions`));
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const changer = (cle: keyof Filtres) => (valeur: string) => setFiltres((f) => ({ ...f, [cle]: valeur }));
  const visibles = (comptes ?? []).filter((c) => {
    if (!correspond(filtres.q, c.nom, c.prenom, `${c.prenom} ${c.nom}`, `${c.nom} ${c.prenom}`, c.identifiant)) return false;
    if (filtres.type && c.type !== filtres.type) return false;
    if (filtres.statut === "expire" ? !c.expire : filtres.statut && c.statutCompte !== filtres.statut) return false;
    return true;
  });
  const filtresActifs = Boolean(filtres.q || filtres.type || filtres.statut);

  const executer = async (travail: () => Promise<unknown>, succes: string, fermer: () => void) => {
    setEnCours(true);
    try {
      await travail();
      notifier(succes);
      fermer();
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  const creerPersonnel = async () => {
    setErreurForm(null);
    setEnCours(true);
    try {
      const r = await api<{ identifiant: string }>("administration/personnel", { methode: "POST", corps: form });
      notifier(`Compte ${r.identifiant} créé : identifiant et mot de passe temporaire envoyés par SMS.`);
      setCreation(false);
      setForm(FORMULAIRE_VIDE);
      await recharger();
    } catch (e) {
      setErreurForm(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div>
      <PageHeader
        titre="Comptes et rôles"
        description="Créer les comptes des enseignants et des deux divisions (scolarité et examens, affaires pédagogiques), attribuer un rôle administratif à un enseignant, suspendre ou réactiver un accès, fermer des sessions et réinitialiser un mot de passe. Aucune donnée pédagogique n'est visible ici."
        actions={
          <div className="flex flex-wrap gap-2">
            <Bouton variante="secondaire" icone={<UserPlus size={15} />} onClick={() => setCreationEnseignant(true)}>
              Créer un compte enseignant
            </Bouton>
            <Bouton icone={<UserPlus size={15} />} onClick={() => setCreation(true)}>
              Créer un compte du personnel administratif
            </Bouton>
          </div>
        }
      />
      <FenetreCreationEnseignant ouverte={creationEnseignant} onFermer={() => setCreationEnseignant(false)} onCree={() => void recharger()} />
      <BarreFiltres>
        <div className="w-full min-w-[220px] flex-1 sm:max-w-xs">
          <LibelleFiltre>Recherche</LibelleFiltre>
          <ChampRecherche label="Rechercher un compte par nom, prénom ou identifiant" placeholder="Nom, prénom ou identifiant" value={filtres.q} onChange={changer("q")} />
        </div>
        <div className="w-full min-w-[190px] sm:w-auto">
          <LibelleFiltre>Type de compte</LibelleFiltre>
          <Select className="w-full" variant="pill" value={filtres.type} onChange={changer("type")} options={[{ value: "", label: "Tous" }, ...Object.entries(LIBELLE_TYPE).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-full min-w-[170px] sm:w-auto">
          <LibelleFiltre>Statut</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.statut}
            onChange={changer("statut")}
            options={[
              { value: "", label: "Tous" },
              { value: "actif", label: "Actif" },
              { value: "en_attente_activation", label: "En attente d'activation" },
              { value: "suspendu", label: "Suspendu" },
              { value: "expire", label: "Expiré (fin d'année)" },
            ]}
          />
        </div>
        {filtresActifs && (
          <Bouton variante="fantome" taille="sm" icone={<FilterX size={14} />} onClick={() => setFiltres(AUCUN_FILTRE)}>
            Réinitialiser
          </Bouton>
        )}
      </BarreFiltres>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={comptes !== null} onReessayer={recharger} accueil="/administration" />
      {!comptes && !erreur && <Chargement />}
      {comptes && (
        <p className="mb-3 text-sm text-ink-muted">
          {visibles.length} compte{visibles.length > 1 ? "s" : ""}
          {filtresActifs && ` sur ${comptes.length}`}
        </p>
      )}
      {comptes && visibles.length === 0 && <EtatVide icone={<ShieldCheck size={20} />} titre="Aucun compte trouvé" />}
      {comptes && visibles.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="data-table table-cartes w-full min-w-[980px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-3 font-medium">Compte</th>
                <th className="px-3 py-3 font-medium">Type</th>
                <th className="px-3 py-3 font-medium">Rôles</th>
                <th className="px-3 py-3 font-medium">Statut</th>
                <th className="px-3 py-3 font-medium">Dernier accès</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-medium text-ink">
                      {c.nom} {c.prenom}
                    </p>
                    <p className="font-mono text-xs text-ink-muted">{c.identifiant}</p>
                  </td>
                  <td data-label="Type" className="px-3 py-3 text-ink-muted">
                    {LIBELLE_TYPE[c.type]}
                    {c.type === "personnel" && c.fonction && <span className="block text-xs">{libelleService(c.fonction)}</span>}
                  </td>
                  <td data-label="Rôles" className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {c.roles.map((r) => (
                        <Badge key={r} tone={r === "administrateur" ? "accent" : "neutral"}>
                          {libelleRole(r)}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td data-label="Statut" className="px-3 py-3">
                    {c.expire ? <Badge tone="warning">Expiré (fin d&apos;année)</Badge> : <BadgeCompte statut={c.statutCompte} />}
                  </td>
                  <td data-label="Dernier accès" className="px-3 py-3 text-ink-muted">{formatHorodatage(c.dernierAcces)}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      {c.type === "enseignant" && (
                        <Bouton taille="sm" variante="fantome" icone={<UserCog size={13} />} onClick={() => setRoleDe({ compte: c, valeur: c.fonction ?? "" })}>
                          Rôle
                        </Bouton>
                      )}
                      <Bouton taille="sm" variante="fantome" icone={<MonitorSmartphone size={13} />} onClick={() => ouvrirConnexions(c)}>
                        Connexions
                      </Bouton>
                      {c.type !== "administrateur" && c.statutCompte !== "suspendu" && (
                        <Bouton taille="sm" variante="secondaire" icone={<Ban size={13} />} onClick={() => setAction({ compte: c, type: "suspension" })}>
                          Suspendre
                        </Bouton>
                      )}
                      {c.statutCompte === "suspendu" && (
                        <Bouton taille="sm" variante="secondaire" icone={<RotateCcw size={13} />} onClick={() => setAction({ compte: c, type: "reactivation" })}>
                          Réactiver
                        </Bouton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal
        open={creation}
        onClose={() => setCreation(false)}
        title="Créer un compte du personnel administratif"
        description="Un identifiant et un mot de passe temporaire sont générés ; ils sont envoyés par SMS et le mot de passe devra être changé à la première connexion."
      >
        {erreurForm && (
          <div className="mb-4">
            <Alerte>{erreurForm}</Alerte>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Nom">
            <input maxLength={120} className={inputClasses} value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} />
          </FormField>
          <FormField label="Prénom">
            <input maxLength={120} className={inputClasses} value={form.prenom} onChange={(e) => setForm({ ...form, prenom: e.target.value })} />
          </FormField>
          <FormField label="Téléphone">
            <input maxLength={30} className={inputClasses} value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} placeholder="06 123 45 67" inputMode="tel" pattern={MOTIF_TELEPHONE} title={MESSAGE_FORMAT_TELEPHONE} />
          </FormField>
          <FormField label="Service">
            <Select value={form.fonction} onChange={(v) => setForm({ ...form, fonction: v })} placeholder="Choisir" options={SERVICES} />
          </FormField>
        </div>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setCreation(false)}>
            Annuler
          </Bouton>
          <Bouton chargement={enCours} onClick={creerPersonnel} disabled={!form.nom || !form.prenom || !form.contact || !form.fonction}>
            Créer le compte
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal
        open={roleDe !== null}
        onClose={() => setRoleDe(null)}
        title="Rôle administratif de l'enseignant"
        description={roleDe ? `${roleDe.compte.prenom} ${roleDe.compte.nom} · ${roleDe.compte.identifiant}` : undefined}
      >
        {roleDe && (
          <>
            <p className="mb-4 text-sm text-ink">L&apos;enseignant garde son espace Enseignant et reçoit en plus l&apos;espace de la division choisie, sur le même compte. Effet immédiat, sans reconnexion.</p>
            <FormField label="Rôle cumulé">
              <Select value={roleDe.valeur} onChange={(v) => setRoleDe({ ...roleDe, valeur: v })} options={[{ value: "", label: "Aucun" }, ...SERVICES]} />
            </FormField>
          </>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setRoleDe(null)}>
            Annuler
          </Bouton>
          <Bouton
            chargement={enCours}
            onClick={() =>
              roleDe &&
              executer(
                () => api(`administration/enseignants/${roleDe.compte.id}/role`, { methode: "PATCH", corps: { roleAdministratif: roleDe.valeur || null } }),
                roleDe.valeur ? "Rôle attribué." : "Rôle retiré.",
                () => setRoleDe(null),
              )
            }
          >
            Enregistrer
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal
        open={action !== null}
        onClose={() => setAction(null)}
        title={action?.type === "suspension" ? "Suspendre le compte ?" : "Réactiver le compte ?"}
        description={action ? `${action.compte.prenom} ${action.compte.nom} · ${action.compte.identifiant}` : undefined}
      >
        <p className="text-sm text-ink">
          {action?.type === "suspension"
            ? "La personne ne pourra plus se connecter et ses sessions ouvertes sont fermées tout de suite. Rien de ce qu'elle a déjà fait n'est effacé."
            : "La personne pourra de nouveau se connecter."}
        </p>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setAction(null)}>
            Annuler
          </Bouton>
          <Bouton
            variante={action?.type === "suspension" ? "danger" : "primaire"}
            chargement={enCours}
            onClick={() => action && executer(() => api(`administration/comptes/${action.compte.id}/${action.type}`, { methode: "POST" }), action.type === "suspension" ? "Compte suspendu." : "Compte réactivé.", () => setAction(null))}
          >
            {action?.type === "suspension" ? "Suspendre" : "Réactiver"}
          </Bouton>
        </ModalFooter>
      </Modal>
      <Modal
        open={connexionsDe !== null}
        onClose={() => setConnexionsDe(null)}
        title="Connexions du compte"
        description={connexionsDe ? `${connexionsDe.prenom} ${connexionsDe.nom} · ${connexionsDe.identifiant}` : undefined}
      >
        {!sessions && <Chargement />}
        {sessions && sessions.length === 0 && <p className="text-sm text-ink-muted">Aucune session ouverte : la personne n&apos;est connectée nulle part.</p>}
        {sessions && sessions.length > 0 && (
          <ul className="divide-y divide-line rounded-lg border border-line">
            {sessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <div>
                  <p className="font-medium text-ink">{s.client === "web" ? "Navigateur web" : "Application mobile"}</p>
                  <p className="text-xs text-ink-muted">
                    Ouverte le {formatHorodatage(s.ouverteLe)} · expire le {formatHorodatage(s.expireLe)}
                  </p>
                </div>
                <Bouton
                  taille="sm"
                  variante="secondaire"
                  icone={<LogOut size={13} />}
                  chargement={enCours}
                  onClick={() => agirSurConnexions(() => api(`administration/comptes/${connexionsDe!.id}/sessions/${s.id}`, { methode: "DELETE" }), "Session fermée.")}
                >
                  Fermer
                </Bouton>
              </li>
            ))}
          </ul>
        )}
        {connexionsDe && peutReinitialiser(connexionsDe) && confirmerMotDePasse && (
          <div className="mt-4">
            <Alerte ton="warning">
              Un nouveau mot de passe temporaire sera envoyé par SMS au numéro du compte ; l&apos;ancien ne marchera plus et toutes les sessions seront fermées. La personne devra le changer à sa prochaine connexion.
            </Alerte>
          </div>
        )}
        <ModalFooter>
          {sessions && sessions.length > 0 && (
            <Bouton variante="secondaire" icone={<LogOut size={14} />} chargement={enCours} onClick={() => agirSurConnexions(() => api(`administration/comptes/${connexionsDe!.id}/deconnexion`, { methode: "POST" }), "Toutes les sessions sont fermées.")}>
              Fermer toutes les sessions
            </Bouton>
          )}
          {connexionsDe && peutReinitialiser(connexionsDe) &&
            (confirmerMotDePasse ? (
              <Bouton variante="danger" icone={<KeyRound size={14} />} chargement={enCours} onClick={() => agirSurConnexions(() => api(`administration/comptes/${connexionsDe.id}/mot-de-passe`, { methode: "POST" }), "Mot de passe réinitialisé : le nouveau a été envoyé par SMS.")}>
                Confirmer la réinitialisation
              </Bouton>
            ) : (
              <Bouton variante="secondaire" icone={<KeyRound size={14} />} onClick={() => setConfirmerMotDePasse(true)}>
                Réinitialiser le mot de passe
              </Bouton>
            ))}
        </ModalFooter>
      </Modal>
    </div>
  );
}
