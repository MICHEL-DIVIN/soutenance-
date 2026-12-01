"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, KeyRound, RotateCcw, Smartphone, SmartphoneNfc, Undo2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeCompte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { CompteEtudiantVue } from "@/lib/api-types";
import { formatHorodatage } from "@/lib/dates";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";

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

/** CU35 — Gérer le compte d'un étudiant : suspension, réactivation, appareil de pointage, et annulation d'une
 * activation signalée comme frauduleuse (CU24 se fait sans la Scolarité, avec le seul matricule). */
export default function PageComptesEtudiants() {
  const notifier = useToast();
  const [q, setQ] = useState("");
  const { donnees, erreur, recharger } = useDonnees<CompteEtudiantVue[]>(`comptes-etudiants${q ? `?recherche=${encodeURIComponent(q)}` : ""}`);
  const [action, setAction] = useState<Action | null>(null);
  const [enCours, setEnCours] = useState(false);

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
        cas="CU35"
        description="Suspendre ou réactiver l'accès d'un étudiant, réassocier son appareil de pointage lorsqu'il change de téléphone, ou annuler une activation qu'il ne reconnaît pas — actes administratifs qui protègent le contrôle anti-fraude du scan."
      />
      <BarreFiltres>
        <div className="w-full min-w-[220px] flex-1 sm:max-w-sm"><LibelleFiltre>Recherche</LibelleFiltre><ChampRecherche label="Rechercher un compte par nom ou matricule" placeholder="Nom ou matricule" value={q} onChange={setQ} /></div>
      </BarreFiltres>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EtatVide icone={<KeyRound size={20} />} titre="Aucun compte trouvé" />}
      {donnees && donnees.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="data-table table-cartes w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                <th className="px-5 py-3 font-medium">Étudiant</th>
                <th className="px-3 py-3 font-medium">Statut du compte</th>
                <th className="px-3 py-3 font-medium">Dernier accès</th>
                <th className="px-3 py-3 font-medium">Appareil</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {donnees.map((e) => (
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
                  <td data-label="Statut du compte" className="px-3 py-3">
                    <BadgeCompte statut={e.statutCompte} />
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
