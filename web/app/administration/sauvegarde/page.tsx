"use client";

import { useState } from "react";
import { Archive, CalendarClock, DatabaseBackup, Download } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, EtatVide, PageHeader, useToast } from "@/components/ui/Kit";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { api, messageErreur, telechargerFichier, useDonnees } from "@/lib/client/api";
import type { AnneeArchivageVue, SauvegardeAutomatiqueVue } from "@/lib/api-types";
import { formatDate, formatHorodatage } from "@/lib/dates";

/** CU48 - Sauvegarde complète des données et archivage d'une année académique terminée (RG44). */
export default function PageSauvegarde() {
  const notifier = useToast();
  const { donnees: annees, erreur, nature, recharger } = useDonnees<AnneeArchivageVue[]>("administration/annees");
  const { donnees: automatiques, erreur: erreurAuto, nature: natureAuto, recharger: rechargerAuto } = useDonnees<SauvegardeAutomatiqueVue[]>("administration/sauvegardes");
  const [telechargement, setTelechargement] = useState(false);
  const [jourEnCours, setJourEnCours] = useState<string | null>(null);
  const [aArchiver, setAArchiver] = useState<AnneeArchivageVue | null>(null);
  const [enCours, setEnCours] = useState(false);

  const sauvegarder = async () => {
    setTelechargement(true);
    try {
      await telechargerFichier("administration/sauvegarde", `eduka-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`);
      notifier("Sauvegarde téléchargée.");
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setTelechargement(false);
    }
  };

  const telechargerAutomatique = async (date: string) => {
    setJourEnCours(date);
    try {
      await telechargerFichier(`administration/sauvegardes/${date}`, `eduka-sauvegarde-${date}.json`);
      notifier("Sauvegarde téléchargée.");
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setJourEnCours(null);
    }
  };

  const archiver = async () => {
    if (!aArchiver) return;
    setEnCours(true);
    try {
      await api(`administration/annees/${aArchiver.id}/archivage`, { methode: "POST" });
      notifier(`Année ${aArchiver.libelle} archivée.`);
      setAArchiver(null);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <div>
      <PageHeader titre="Sauvegarde et archivage" cas="CU48" description="Garder une copie des données hors de la plateforme, et figer une année académique terminée." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="space-y-3 self-start">
          <h2 className="flex items-center gap-2 font-semibold text-ink">
            <DatabaseBackup size={16} /> Sauvegarde des données
          </h2>
          <p className="text-sm text-ink-muted">
            Un fichier JSON avec toutes les tables. Les données personnelles y restent chiffrées : sans la clé du serveur, le fichier ne les révèle pas. Les sessions et codes de vérification n&apos;y sont pas.
          </p>
          <Alerte ton="warning">Gardez ce fichier en lieu sûr : il contient les comptes de toute l&apos;école.</Alerte>
          <Bouton icone={<Download size={14} />} chargement={telechargement} onClick={sauvegarder}>
            Télécharger une sauvegarde
          </Bouton>
          <div className="border-t border-line pt-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CalendarClock size={15} /> Sauvegardes automatiques
            </h3>
            <p className="mt-1 text-xs text-ink-muted">Chaque nuit à partir de 2 h, la plateforme dépose une sauvegarde chiffrée hors de la base. Les 14 dernières sont conservées.</p>
            <ErreurChargement erreur={erreurAuto} nature={natureAuto} aDesDonnees={automatiques !== null} onReessayer={rechargerAuto} accueil="/administration" />
            {!automatiques && !erreurAuto && <Chargement />}
            {automatiques && automatiques.length === 0 && <p className="mt-2 text-sm text-ink-muted">Aucune sauvegarde automatique pour l&apos;instant : la première sera faite la nuit prochaine.</p>}
            {automatiques && automatiques.length > 0 && (
              <ul className="mt-2 divide-y divide-line">
                {automatiques.map((s) => (
                  <li key={s.date} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span>
                      <span className="font-medium text-ink">{formatDate(s.date)}</span>
                      <span className="block text-xs text-ink-muted">
                        faite le {formatHorodatage(s.faiteLe)}
                        {s.details && ` · ${s.details}`}
                      </span>
                    </span>
                    <Bouton taille="sm" variante="secondaire" icone={<Download size={13} />} chargement={jourEnCours === s.date} onClick={() => telechargerAutomatique(s.date)} aria-label={`Télécharger la sauvegarde du ${formatDate(s.date)}`}>
                      Télécharger
                    </Bouton>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
        <Card className="overflow-x-auto p-0 lg:col-span-2">
          <div className="border-b border-line px-5 py-3">
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <Archive size={16} /> Années académiques
            </h2>
            <p className="text-xs text-ink-muted">Une année terminée et archivée ne se modifie plus : ni son calendrier, ni ses semestres, ni ses inscriptions, ni ses bureaux de classe. Elle reste consultable.</p>
          </div>
          <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={annees !== null} onReessayer={recharger} accueil="/administration" />
          {!annees && !erreur && <Chargement />}
          {annees && annees.length === 0 && <EtatVide icone={<Archive size={20} />} titre="Aucune année académique" />}
          {annees && annees.length > 0 && (
            <table className="data-table table-cartes w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-5 py-3 font-medium">Année</th>
                  <th className="px-3 py-3 font-medium">Période</th>
                  <th className="px-3 py-3 font-medium">État</th>
                  <th className="px-5 py-3 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {annees.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-0">
                    <td className="px-5 py-3 font-medium text-ink">{a.libelle}</td>
                    <td data-label="Période" className="px-3 py-3 text-ink-muted">
                      {formatDate(a.dateDebut)} → {formatDate(a.dateFin)}
                    </td>
                    <td data-label="État" className="px-3 py-3">
                      {a.archiveeLe ? (
                        <>
                          <Badge tone="info">Archivée</Badge>
                          <span className="mt-1 block text-xs text-ink-muted">
                            le {formatHorodatage(a.archiveeLe)}
                            {a.archiveePar && ` par ${a.archiveePar}`}
                          </span>
                        </>
                      ) : a.terminee ? (
                        <Badge tone="warning">Terminée</Badge>
                      ) : (
                        <Badge tone="success">En cours ou à venir</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {!a.archiveeLe && a.terminee && (
                        <Bouton taille="sm" variante="secondaire" icone={<Archive size={13} />} onClick={() => setAArchiver(a)}>
                          Archiver
                        </Bouton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Modal open={aArchiver !== null} onClose={() => setAArchiver(null)} title={`Archiver l'année ${aArchiver?.libelle ?? ""} ?`}>
        <p className="text-sm text-ink">L&apos;archivage est définitif : l&apos;année ne pourra plus être modifiée. Ses données restent consultables et figurent dans les sauvegardes.</p>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setAArchiver(null)}>
            Annuler
          </Bouton>
          <Bouton variante="danger" chargement={enCours} onClick={archiver}>
            Archiver
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
