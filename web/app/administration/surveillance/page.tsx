"use client";

import { useState } from "react";
import { Activity, Database, MessageSquareText, RefreshCw, Server, Timer } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { SurveillanceVue } from "@/lib/api-types";
import { formatHorodatage } from "@/lib/dates";

const LIBELLE_STATUT_SMS: Record<string, string> = {
  envoye: "Envoyés",
  en_attente: "En attente",
  echec: "En échec",
  bloque: "Bloqués",
  non_configure: "Sans fournisseur",
  simule: "Simulés",
};
const LIBELLE_OBJET_SMS: Record<string, string> = {
  absence: "Absence",
  regularisation: "Régularisation",
  mot_de_passe_temporaire: "Mot de passe temporaire",
  code_verification: "Code de vérification",
  compte: "Compte",
  changement_telephone: "Changement de téléphone",
  message_scolarite: "Message de la scolarité",
};

/** Un traitement qui tourne toutes les quelques secondes est en retard s'il n'a pas réussi depuis plus de 2 minutes. */
function etatTraitement(t: SurveillanceVue["traitements"][number]): { ton: "success" | "danger" | "warning" | "neutral"; libelle: string } {
  const succes = t.dernierSucces ? new Date(t.dernierSucces).getTime() : 0;
  const echec = t.derniereErreur ? new Date(t.derniereErreur).getTime() : 0;
  if (echec > succes) return { ton: "danger", libelle: "En erreur" };
  if (!succes) return { ton: "neutral", libelle: "Pas encore passé" };
  const frequent = t.cle === "cloture_seances" || t.cle === "file_sms";
  if (frequent && Date.now() - succes > 2 * 60_000) return { ton: "warning", libelle: "En retard" };
  return { ton: "success", libelle: "Normal" };
}

/** CU47 - État de la plateforme : serveur, base, file des SMS et traitements automatiques. Rafraîchi toutes les 30 s. */
export default function PageSurveillance() {
  const notifier = useToast();
  const { donnees, erreur, nature, recharger } = useDonnees<SurveillanceVue>("administration/surveillance", 30_000);
  const [enCours, setEnCours] = useState(false);

  const relancer = async () => {
    setEnCours(true);
    try {
      const r = await api<{ relances: number }>("administration/sms/relance", { methode: "POST" });
      notifier(r.relances ? `${r.relances} SMS relancé${r.relances > 1 ? "s" : ""} : envoi dans quelques secondes.` : "Aucun SMS en attente.");
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div>
      <PageHeader titre="Surveillance de la plateforme" cas="CU47" description="L'état du serveur, de la base de données, de la file des SMS et des traitements automatiques. La page se met à jour toute seule." />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/administration" />
      {!donnees && !erreur && <Chargement />}
      {donnees && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <Server size={16} /> Serveur
                </h2>
                <Badge tone="success">En ligne</Badge>
              </div>
              <p className="text-sm text-ink-muted">Démarré le {formatHorodatage(donnees.serveur.demarreLe)}</p>
              <p className="text-sm text-ink-muted">
                Node {donnees.serveur.versionNode} · {donnees.serveur.memoireMo} Mo de mémoire
              </p>
            </Card>
            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <Database size={16} /> Base de données
                </h2>
                <Badge tone={donnees.base.ok ? "success" : "danger"}>{donnees.base.ok ? "Joignable" : "Injoignable"}</Badge>
              </div>
              {donnees.base.ok && (
                <p className="text-sm text-ink-muted">
                  Réponse en {donnees.base.latenceMs} ms · {donnees.base.tailleMo} Mo de données
                </p>
              )}
            </Card>
            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-semibold text-ink">
                  <MessageSquareText size={16} /> SMS
                </h2>
                <Badge tone={donnees.sms.fournisseur ? "success" : "warning"}>{donnees.sms.fournisseur ?? "Sans fournisseur"}</Badge>
              </div>
              <p className="text-sm text-ink-muted">
                {donnees.sms.enAttente} en attente d&apos;envoi
              </p>
              <Bouton taille="sm" variante="secondaire" icone={<RefreshCw size={13} />} chargement={enCours} disabled={donnees.sms.enAttente === 0} onClick={relancer}>
                Relancer la file
              </Bouton>
            </Card>
          </div>

          <Card className="overflow-x-auto p-0">
            <div className="flex items-center gap-2 border-b border-line px-5 py-3">
              <Timer size={16} />
              <h2 className="font-semibold text-ink">Traitements automatiques</h2>
            </div>
            <table className="data-table table-cartes w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-5 py-3 font-medium">Traitement</th>
                  <th className="px-3 py-3 font-medium">Fréquence</th>
                  <th className="px-3 py-3 font-medium">Dernier passage réussi</th>
                  <th className="px-5 py-3 font-medium">État</th>
                </tr>
              </thead>
              <tbody>
                {donnees.traitements.map((t) => {
                  const etat = etatTraitement(t);
                  return (
                    <tr key={t.cle} className="border-b border-line last:border-0">
                      <td className="px-5 py-3 font-medium text-ink">{t.libelle}</td>
                      <td data-label="Fréquence" className="px-3 py-3 text-ink-muted">{t.frequence}</td>
                      <td data-label="Dernier passage" className="px-3 py-3 text-ink-muted">{t.dernierSucces ? formatHorodatage(t.dernierSucces) : "-"}</td>
                      <td data-label="État" className="px-5 py-3">
                        <Badge tone={etat.ton}>{etat.libelle}</Badge>
                        {etat.ton === "danger" && t.erreur && <span className="mt-1 block text-xs text-ink-muted">{t.erreur}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="space-y-3">
              <h2 className="flex items-center gap-2 font-semibold text-ink">
                <Activity size={16} /> SMS des 7 derniers jours
              </h2>
              {Object.keys(donnees.sms.sur7Jours).length === 0 && <p className="text-sm text-ink-muted">Aucun SMS.</p>}
              <ul className="space-y-1 text-sm">
                {Object.entries(donnees.sms.sur7Jours).map(([statut, n]) => (
                  <li key={statut} className="flex justify-between">
                    <span className="text-ink-muted">{LIBELLE_STATUT_SMS[statut] ?? statut}</span>
                    <span className="font-medium text-ink">{n}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="overflow-x-auto p-0 lg:col-span-2">
              <div className="border-b border-line px-5 py-3">
                <h2 className="font-semibold text-ink">Derniers SMS en échec</h2>
                <p className="text-xs text-ink-muted">Ni numéro ni contenu : un SMS peut porter un mot de passe temporaire ou un code.</p>
              </div>
              {donnees.sms.derniersEchecs.length === 0 ? (
                <p className="px-5 py-4 text-sm text-ink-muted">Aucun échec.</p>
              ) : (
                <table className="data-table w-full text-sm">
                  <tbody>
                    {donnees.sms.derniersEchecs.map((e) => (
                      <tr key={e.id} className="border-b border-line last:border-0">
                        <td className="whitespace-nowrap px-5 py-2 text-ink-muted">{formatHorodatage(e.date)}</td>
                        <td className="px-3 py-2 text-ink">{LIBELLE_OBJET_SMS[e.objet] ?? e.objet}</td>
                        <td className="px-3 py-2 text-ink-muted">{e.tentatives} essai{e.tentatives > 1 ? "s" : ""}</td>
                        <td className="px-5 py-2 text-xs text-ink-muted">{e.erreur ?? "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
