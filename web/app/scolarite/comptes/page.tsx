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
import { LibelleFiltre } from "@/components/ui/BarreFiltres";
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

  const comptesActifs = donnees?.filter((e) => e.statutCompte === "actif").length ?? 0;
  const comptesEnAttente = donnees?.filter((e) => e.statutCompte === "en_attente_activation").length ?? 0;
  const comptesSuspendus = donnees?.filter((e) => e.statutCompte === "suspendu").length ?? 0;

  return (
    <div>
      <PageHeader
        titre="Comptes étudiants"
        cas="CU35"
        description="Suspendre ou réactiver l'accès d'un étudiant, réassocier son appareil de pointage lorsqu'il change de téléphone, ou annuler une activation qu'il ne reconnaît pas — actes administratifs qui protègent le contrôle anti-fraude du scan."
      />
      <Card className="mb-4 rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Sécurité des accès</p>
            <h2 className="mt-1 text-sm font-semibold text-ink">Rechercher un compte</h2>
          </div>
          <div className="w-full min-w-[220px] flex-1 sm:max-w-xl">
            <LibelleFiltre>Nom ou matricule</LibelleFiltre>
            <ChampRecherche label="Rechercher un compte par nom ou matricule" placeholder="Ex. Dupont ou ETU-2026-001" value={q} onChange={setQ} />
          </div>
        </div>
      </Card>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EtatVide icone={<KeyRound size={20} />} titre="Aucun compte trouvé" />}
      {donnees && donnees.length > 0 && (
        <>
          <section aria-label="Résumé des comptes" className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: "Comptes trouvés", valeur: donnees.length, ton: "text-ink" },
              { label: "Actifs", valeur: comptesActifs, ton: "text-success" },
              { label: "En attente d’activation", valeur: comptesEnAttente, ton: "text-warning" },
              { label: "Suspendus", valeur: comptesSuspendus, ton: comptesSuspendus ? "text-danger" : "text-ink-muted" },
            ].map((stat) => (
              <Card key={stat.label} className="rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
                <p className="text-xs text-ink-muted">{stat.label}</p>
                <p className={`tabular mt-1 font-display text-2xl font-medium ${stat.ton}`}>{stat.valeur}</p>
              </Card>
            ))}
          </section>
          <section aria-label="Comptes étudiants">
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Administration</p>
                <h2 className="mt-1 text-lg font-semibold text-ink">Comptes et appareils</h2>
              </div>
              <span className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs text-ink-muted">{donnees.length} dossiers</span>
            </div>
            <ul className="flex flex-col gap-2.5">
              {donnees.map((e) => (
                <li key={e.id} className="rounded-lg border border-border bg-surface p-4">
                  <div className="grid gap-4 xl:grid-cols-[minmax(190px,1.1fr)_minmax(125px,0.65fr)_minmax(150px,0.8fr)_minmax(180px,1fr)_minmax(0,1.5fr)] xl:items-center">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent-soft text-sm font-semibold text-accent">
                        {`${e.prenom.charAt(0)}${e.nom.charAt(0)}`.toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <Link href={`/scolarite/etudiants/${e.id}`} className="block truncate text-sm font-semibold text-ink hover:text-accent">
                          {e.nom} {e.prenom}
                        </Link>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">{e.matricule}</p>
                        {!e.telephoneRenseigne && <p className="mt-0.5 text-[10px] font-medium text-warning">Téléphone à compléter</p>}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-ink-muted">Compte</p>
                      <BadgeCompte statut={e.statutCompte} />
                    </div>
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Dernier accès</p>
                      <p className="mt-1 text-xs text-ink">{formatHorodatage(e.dernierAcces)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Appareil de pointage</p>
                      {e.statutCompte === "en_attente_activation" ? (
                        <p className="mt-1 text-xs text-ink-muted">Non associé</p>
                      ) : e.appareilAssocie ? (
                        <div className="mt-1">
                          <p className="flex items-center gap-1.5 text-xs font-medium text-success"><SmartphoneNfc size={14} /> <span className="truncate">{e.appareilDecrit ?? "Associé"}</span></p>
                          {e.activeLe && <p className="mt-0.5 text-[10px] text-ink-muted">Activé le {formatHorodatage(e.activeLe)}</p>}
                        </div>
                      ) : (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-muted"><Smartphone size={14} /> Associé au prochain scan</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5 xl:justify-end">
                      {e.statutCompte === "actif" && (
                        <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<Ban size={13} />} onClick={() => setAction({ etudiant: e, type: "suspension" })}>
                          Suspendre
                        </Bouton>
                      )}
                      {e.statutCompte === "suspendu" && (
                        <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<RotateCcw size={13} />} onClick={() => setAction({ etudiant: e, type: "reactivation" })}>
                          Réactiver
                        </Bouton>
                      )}
                      {(e.statutCompte === "actif" || e.statutCompte === "suspendu") && e.appareilAssocie && (
                        <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Smartphone size={13} />} onClick={() => setAction({ etudiant: e, type: "reinitialisation-appareil" })}>
                          Réinitialiser l&apos;appareil
                        </Bouton>
                      )}
                      {e.statutCompte === "actif" && (
                        <Bouton className="rounded-md" taille="sm" variante="fantome" icone={<Undo2 size={13} />} onClick={() => setAction({ etudiant: e, type: "annulation-activation" })}>
                          Annuler l&apos;activation
                        </Bouton>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <Modal open={action !== null} onClose={() => setAction(null)} variant="flat" title={action ? TEXTES[action.type].titre : ""} description={action ? `${action.etudiant.prenom} ${action.etudiant.nom} · ${action.etudiant.matricule}` : undefined}>
        {action && <p className="text-sm text-ink">{TEXTES[action.type].texte}</p>}
        {action?.type === "annulation-activation" && action.etudiant.appareilDecrit && (
          <p className="mt-3 rounded-md border border-line bg-paper px-4 py-3 text-sm text-ink">
            <Smartphone size={14} className="mr-1.5 inline" />
            Activé sur {action.etudiant.appareilDecrit}, le {formatHorodatage(action.etudiant.activeLe)}
          </p>
        )}
        <ModalFooter>
          <Bouton className="rounded-md" variante="secondaire" onClick={() => setAction(null)}>
            Annuler
          </Bouton>
          <Bouton className="rounded-md" variante={action?.type === "suspension" || action?.type === "annulation-activation" ? "danger" : "primaire"} chargement={enCours} onClick={confirmer}>
            {action ? TEXTES[action.type].bouton : ""}
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
