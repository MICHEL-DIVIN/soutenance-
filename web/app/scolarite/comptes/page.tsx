"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Ban, FilterX, KeyRound, RotateCcw, ShieldCheck, Smartphone, SmartphoneNfc, Undo2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeCompte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { CompteEtudiantVue, EtudiantVue } from "@/lib/api-types";
import { formatHorodatage } from "@/lib/dates";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";
import { AUCUNE_CLASSE, ChampsFiltreClasses, classesFiltrees, correspond, type FiltreClasses } from "@/components/ui/FiltreClasses";
import { ErreurChargement } from "@/components/ui/EcranErreur";

type Filtres = { q: string; classe: FiltreClasses; statut: string; appareil: string; telephone: string };
const AUCUN_FILTRE: Filtres = { q: "", classe: AUCUNE_CLASSE, statut: "", appareil: "", telephone: "" };

type Action = { etudiant: CompteEtudiantVue; type: "suspension" | "reactivation" | "reinitialisation-appareil" | "annulation-activation" };

const TEXTES: Record<Action["type"], { titre: string; texte: string; bouton: string; succes: string }> = {
  "annulation-activation": {
    titre: "Annuler l'activation ?",
    texte:
      "Seulement si l'étudiant signale que son compte a été activé par quelqu'un d'autre. Le mot de passe, l'appareil ci-dessous et les sessions ouvertes sont effacés ; l'étudiant refait l'activation depuis son propre téléphone. Ses présences restent intactes.",
    bouton: "Annuler l'activation",
    succes: "Activation annulée : l'étudiant peut activer son compte depuis son téléphone.",
  },
  suspension: {
    titre: "Suspendre le compte ?",
    texte: "L'étudiant ne pourra plus se connecter ni pointer. Ses présences déjà enregistrées restent intactes et il continuera d'être compté absent aux séances clôturées.",
    bouton: "Suspendre",
    succes: "Compte suspendu, étudiant informé par SMS.",
  },
  reactivation: { titre: "Réactiver le compte ?", texte: "L'étudiant pourra de nouveau se connecter et pointer.", bouton: "Réactiver", succes: "Compte réactivé, étudiant informé par SMS." },
  "reinitialisation-appareil": {
    titre: "Réinitialiser l'appareil de pointage ?",
    texte: "À utiliser en cas de changement de téléphone. Le prochain scan valide associera le nouvel appareil ; aucune présence n'est modifiée.",
    bouton: "Réinitialiser",
    succes: "Appareil réinitialisé : le prochain scan associera le nouveau téléphone.",
  },
};

/** Modifier le compte d'un étudiant : suspension, réactivation, appareil de pointage, et annulation d'une
 * activation signalée comme frauduleuse (se fait sans la Scolarité, avec le seul matricule). */
export default function PageComptesEtudiants() {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  // Les comptes ne portent pas la classe : on la reprend de la liste des étudiants (inscription de l'année en
  // cours) et on filtre ici, sur la liste complète, plutôt que de rappeler l'API à chaque frappe.
  const { donnees: comptes, erreur, nature, recharger } = useDonnees<CompteEtudiantVue[]>("comptes-etudiants");
  const { donnees: etudiants, erreur: erreurEtudiants } = useDonnees<EtudiantVue[]>("etudiants");
  const [filtres, setFiltres] = useState<Filtres>(AUCUN_FILTRE);
  const [action, setAction] = useState<Action | null>(null);
  /** Code d'activation remis à un étudiant dont le dossier n'a pas de date de naissance (ou qui l'a oubliée). */
  const [codeRemis, setCodeRemis] = useState<{ etudiant: CompteEtudiantVue; code: string; expireA: string } | null>(null);
  const remettreCode = async (etudiant: CompteEtudiantVue) => {
    try {
      const r = await api<{ code: string; expireA: string }>(`comptes-etudiants/${etudiant.id}/code-activation`, { methode: "POST" });
      setCodeRemis({ etudiant, ...r });
    } catch (e) {
      notifier(messageErreur(e), "danger");
    }
  };
  const [enCours, setEnCours] = useState(false);

  const changer = (cle: Exclude<keyof Filtres, "classe">) => (valeur: string) => setFiltres((f) => ({ ...f, [cle]: valeur }));

  const classeDe = useMemo(() => new Map((etudiants ?? []).map((e) => [e.id, e.inscription])), [etudiants]);
  const { retientId, actif: filtreDeClasse } = classesFiltrees(referentiel, filtres.classe);

  const visibles = (comptes ?? []).filter((e) => {
    if (!correspond(filtres.q, e.nom, e.prenom, `${e.prenom} ${e.nom}`, `${e.nom} ${e.prenom}`, e.matricule, e.identifiant)) return false;
    if (!retientId(classeDe.get(e.id)?.classeId)) return false;
    if (filtres.statut && e.statutCompte !== filtres.statut) return false;
    if (filtres.appareil === "associe" && !e.appareilAssocie) return false;
    if (filtres.appareil === "non-associe" && e.appareilAssocie) return false;
    if (filtres.telephone === "renseigne" && !e.telephoneRenseigne) return false;
    if (filtres.telephone === "a-completer" && e.telephoneRenseigne) return false;
    return true;
  });
  const filtresActifs = Boolean(filtres.q || filtreDeClasse || filtres.statut || filtres.appareil || filtres.telephone);
  const chargement = !comptes && !erreur;

  const confirmer = async () => {
    if (!action) return;
    setEnCours(true);
    try {
      await api(`comptes-etudiants/${action.etudiant.id}/${action.type}`, { methode: "POST" });
      notifier(TEXTES[action.type].succes);
      setAction(null);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div>
      <PageHeader
        titre="Comptes étudiants"
        description="Suspendre ou réactiver l'accès d'un étudiant, réassocier son appareil de pointage lorsqu'il change de téléphone, ou annuler une activation qu'il ne reconnaît pas - actes administratifs qui protègent le contrôle anti-fraude du scan."
      />
      <BarreFiltres>
        <div className="w-full min-w-[220px] flex-1 sm:max-w-xs">
          <LibelleFiltre>Recherche</LibelleFiltre>
          <ChampRecherche label="Rechercher un compte par nom, prénom ou matricule" placeholder="Nom, prénom ou matricule" value={filtres.q} onChange={changer("q")} />
        </div>
        <ChampsFiltreClasses referentiel={referentiel} valeur={filtres.classe} onChange={(classe) => setFiltres((f) => ({ ...f, classe }))} />
        <div className="w-full min-w-[170px] sm:w-auto">
          <LibelleFiltre>Statut du compte</LibelleFiltre>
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
            ]}
          />
        </div>
        <div className="w-full min-w-[160px] sm:w-auto">
          <LibelleFiltre>Appareil</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.appareil}
            onChange={changer("appareil")}
            options={[
              { value: "", label: "Tous" },
              { value: "associe", label: "Associé" },
              { value: "non-associe", label: "Non associé" },
            ]}
          />
        </div>
        <div className="w-full min-w-[160px] sm:w-auto">
          <LibelleFiltre>Téléphone</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.telephone}
            onChange={changer("telephone")}
            options={[
              { value: "", label: "Tous" },
              { value: "renseigne", label: "Renseigné" },
              { value: "a-completer", label: "À compléter" },
            ]}
          />
        </div>
        {filtresActifs && (
          <Bouton variante="fantome" taille="sm" icone={<FilterX size={14} />} onClick={() => setFiltres(AUCUN_FILTRE)}>
            Réinitialiser
          </Bouton>
        )}
      </BarreFiltres>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={comptes !== null} onReessayer={recharger} accueil="/scolarite" />
      {erreurEtudiants && <Alerte>Classes indisponibles : {erreurEtudiants}</Alerte>}
      {chargement && <Chargement />}
      {comptes && (
        <p className="mb-3 text-sm text-ink-muted">
          {visibles.length} compte{visibles.length > 1 ? "s" : ""}
          {filtresActifs && ` sur ${comptes.length}`}
        </p>
      )}
      {comptes && visibles.length === 0 && <EtatVide icone={<KeyRound size={20} />} titre="Aucun compte trouvé" />}
      {comptes && visibles.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="data-table table-cartes w-full min-w-[920px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-3 font-medium">Étudiant</th>
                <th className="px-3 py-3 font-medium">Classe</th>
                <th className="px-3 py-3 font-medium">Statut du compte</th>
                <th className="px-3 py-3 font-medium">Dernier accès</th>
                <th className="px-3 py-3 font-medium">Appareil</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <Link href={`/scolarite/etudiants/${e.id}`} className="font-medium text-ink hover:text-accent">
                      {e.nom} {e.prenom}
                    </Link>
                    <p className="text-xs text-ink-muted">
                      <span className="font-mono">{e.matricule}</span>
                      {!e.telephoneRenseigne && <span className="text-warning"> · téléphone à compléter</span>}
                    </p>
                  </td>
                  <td data-label="Classe" className="px-3 py-3 text-ink-muted">
                    {!etudiants ? "…" : (classeDe.get(e.id)?.classe ?? "Non inscrit cette année")}
                  </td>
                  <td data-label="Statut du compte" className="px-3 py-3">
                    <BadgeCompte statut={e.statutCompte} />
                    {/* RG-COMPTE-EXP : année terminée sans réinscription - la réinscription rouvre le compte. */}
                    {e.expire && (
                      <p className="mt-1 text-xs text-warning" title="Connexion refusée jusqu'à la réinscription pour la nouvelle année.">
                        Expiré : à réinscrire
                      </p>
                    )}
                  </td>
                  <td data-label="Dernier accès" className="px-3 py-3 text-ink-muted">{formatHorodatage(e.dernierAcces)}</td>
                  <td data-label="Appareil" className="px-3 py-3">
                    {e.statutCompte === "en_attente_activation" ? (
                      <span className="text-xs text-ink-muted">Sans objet</span>
                    ) : e.appareilAssocie ? (
                      <span className="text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-success">
                          <SmartphoneNfc size={14} /> {e.appareilDecrit ?? "Associé"}
                        </span>
                        {e.activeLe && <span className="block text-ink-muted">activé le {formatHorodatage(e.activeLe)}</span>}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                        <Smartphone size={14} /> Associé au prochain scan
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1.5">
                      {e.statutCompte === "en_attente_activation" && (
                        <Bouton taille="sm" variante="secondaire" icone={<ShieldCheck size={13} />} onClick={() => remettreCode(e)}>
                          Code d&apos;activation
                        </Bouton>
                      )}
                      {e.statutCompte === "actif" && (
                        <Bouton taille="sm" variante="secondaire" icone={<Ban size={13} />} onClick={() => setAction({ etudiant: e, type: "suspension" })}>
                          Suspendre
                        </Bouton>
                      )}
                      {e.statutCompte === "suspendu" && (
                        <Bouton taille="sm" variante="secondaire" icone={<RotateCcw size={13} />} onClick={() => setAction({ etudiant: e, type: "reactivation" })}>
                          Réactiver
                        </Bouton>
                      )}
                      {(e.statutCompte === "actif" || e.statutCompte === "suspendu") && e.appareilAssocie && (
                        <Bouton taille="sm" variante="fantome" icone={<Smartphone size={13} />} onClick={() => setAction({ etudiant: e, type: "reinitialisation-appareil" })}>
                          Réinitialiser l&apos;appareil
                        </Bouton>
                      )}
                      {e.statutCompte === "actif" && (
                        <Bouton taille="sm" variante="fantome" icone={<Undo2 size={13} />} onClick={() => setAction({ etudiant: e, type: "annulation-activation" })}>
                          Annuler l&apos;activation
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
        open={codeRemis !== null}
        onClose={() => setCodeRemis(null)}
        title="Code d'activation"
        description={codeRemis ? `${codeRemis.etudiant.prenom} ${codeRemis.etudiant.nom} · ${codeRemis.etudiant.matricule}` : undefined}
      >
        {codeRemis && (
          <div className="flex flex-col gap-3 text-sm text-ink">
            <p className="tabular text-center text-4xl font-bold tracking-[0.3em] text-accent">{codeRemis.code}</p>
            <p>
              Remettez ce code à l&apos;étudiant, en main propre : avec son matricule, il lui permet d&apos;activer son compte dans
              l&apos;application mobile. Il reste valable jusqu&apos;au {formatHorodatage(codeRemis.expireA)} et ne sert qu&apos;une fois ;
              un nouveau code remplace celui-ci.
            </p>
            <p className="text-xs text-ink-muted">Ce code ne s&apos;affiche qu&apos;ici, une seule fois. La remise est inscrite au journal.</p>
          </div>
        )}
        <ModalFooter>
          <Bouton onClick={() => setCodeRemis(null)}>Fermer</Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={action !== null} onClose={() => setAction(null)} title={action ? TEXTES[action.type].titre : ""} description={action ? `${action.etudiant.prenom} ${action.etudiant.nom} · ${action.etudiant.matricule}` : undefined}>
        {action && <p className="text-sm text-ink">{TEXTES[action.type].texte}</p>}
        {action?.type === "annulation-activation" && action.etudiant.appareilDecrit && (
          <p className="mt-3 rounded-lg bg-paper px-4 py-3 text-sm text-ink">
            <Smartphone size={14} className="mr-1.5 inline" />
            Activé sur {action.etudiant.appareilDecrit}, le {formatHorodatage(action.etudiant.activeLe)}
          </p>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setAction(null)}>
            Annuler
          </Bouton>
          <Bouton variante={action?.type === "suspension" || action?.type === "annulation-activation" ? "danger" : "primaire"} chargement={enCours} onClick={confirmer}>
            {action ? TEXTES[action.type].bouton : ""}
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
