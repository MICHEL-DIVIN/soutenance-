"use client";

import { useState } from "react";
import { FilterX, ScrollText } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Bouton, Chargement, EtatVide, PageHeader } from "@/components/ui/Kit";
import { inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { useDonnees } from "@/lib/client/api";
import type { EntreeJournalVue } from "@/lib/api-types";
import { formatHorodatage } from "@/lib/dates";

/** Mêmes clés que `ACTIONS_JOURNAL` côté serveur. */
const ACTIONS: { value: string; label: string }[] = [
  { value: "compte_cree", label: "Compte créé" },
  { value: "role_modifie", label: "Rôle administratif modifié" },
  { value: "compte_suspendu", label: "Compte suspendu" },
  { value: "compte_reactive", label: "Compte réactivé" },
  { value: "activation_annulee", label: "Activation annulée" },
  { value: "telephone_reinitialise", label: "Téléphone réinitialisé" },
  { value: "mot_de_passe_reinitialise", label: "Mot de passe réinitialisé" },
  { value: "session_fermee", label: "Session fermée" },
  { value: "sessions_fermees", label: "Toutes les sessions fermées" },
  { value: "parametre_modifie", label: "Paramètre modifié" },
  { value: "sms_relances", label: "File des SMS relancée" },
  { value: "sauvegarde_telechargee", label: "Sauvegarde téléchargée" },
  { value: "sauvegarde_automatique", label: "Sauvegarde automatique" },
  { value: "sauvegarde_restauree", label: "Sauvegarde restaurée" },
  { value: "donnees_purgees", label: "Données de plus d'un an purgées" },
  { value: "purge_donnees_echouee", label: "Purge des données échouée" },
  { value: "annee_archivee", label: "Année académique archivée" },
  { value: "code_activation_remis", label: "Code d'activation remis" },
  { value: "presence_saisie", label: "Présence saisie à la main" },
  { value: "justificatif_accepte", label: "Justificatif accepté" },
  { value: "justificatif_refuse", label: "Justificatif refusé" },
  { value: "inscriptions_importees", label: "Liste des inscriptions importée" },
  { value: "creneau_ajoute", label: "Emploi du temps : créneau ajouté" },
  { value: "creneau_modifie", label: "Emploi du temps : créneau modifié" },
  { value: "creneau_supprime", label: "Emploi du temps : créneau supprimé" },
  { value: "emploi_du_temps_publie", label: "Emploi du temps publié" },
  { value: "seance_annulee", label: "Séance annulée" },
  { value: "seance_reportee", label: "Séance reportée" },
  { value: "salle_seance_changee", label: "Salle d'une séance changée" },
  { value: "remplacant_affecte", label: "Remplaçant affecté" },
  { value: "classe_ajoutee", label: "Classe ajoutée" },
  { value: "classe_modifiee", label: "Classe modifiée" },
  { value: "classe_supprimee", label: "Classe supprimée" },
  { value: "salle_ajoutee", label: "Salle ajoutée" },
  { value: "salle_modifiee", label: "Salle modifiée" },
  { value: "salle_supprimee", label: "Salle supprimée" },
  { value: "ue_ajoutee", label: "UE ajoutée" },
  { value: "ue_modifiee", label: "UE modifiée" },
  { value: "ue_supprimee", label: "UE supprimée" },
  { value: "ecue_ajoute", label: "ECUE ajouté" },
  { value: "ecue_modifie", label: "ECUE modifié" },
  { value: "ecue_supprime", label: "ECUE supprimé" },
];
const TON: Record<string, "danger" | "warning" | "success" | "accent" | "info" | "neutral"> = {
  compte_suspendu: "danger",
  mot_de_passe_reinitialise: "warning",
  sessions_fermees: "warning",
  session_fermee: "warning",
  compte_cree: "success",
  compte_reactive: "success",
  role_modifie: "accent",
  parametre_modifie: "info",
  annee_archivee: "info",
  sauvegarde_restauree: "warning",
  donnees_purgees: "info",
  purge_donnees_echouee: "danger",
  justificatif_accepte: "success",
  justificatif_refuse: "danger",
  seance_annulee: "warning",
  seance_reportee: "warning",
  presence_saisie: "accent",
  classe_supprimee: "danger",
  salle_supprimee: "danger",
  ue_supprimee: "danger",
  ecue_supprime: "danger",
  creneau_supprime: "danger",
};

type Filtres = { recherche: string; action: string; du: string; au: string };
const AUCUN: Filtres = { recherche: "", action: "", du: "", au: "" };

/** Journal des actions de tous les utilisateurs, en lecture seule (RG41) : personne ne peut le modifier ni l'effacer. */
export default function PageJournal() {
  const [filtres, setFiltres] = useState<Filtres>(AUCUN);
  const query = new URLSearchParams(Object.entries(filtres).filter(([, v]) => v)).toString();
  const { donnees, erreur, nature, recharger } = useDonnees<EntreeJournalVue[]>(`administration/journal${query ? `?${query}` : ""}`);
  const changer = (cle: keyof Filtres) => (valeur: string) => setFiltres((f) => ({ ...f, [cle]: valeur }));
  const actifs = Object.values(filtres).some(Boolean);

  return (
    <div>
      <PageHeader
        titre="Journal des actions"
        description="Les actions de tous les utilisateurs y sont inscrites : qui a fait quoi, quand, et sur quel compte ou quel objet. Ce journal ne se modifie pas et ne s'efface pas."
      />
      <BarreFiltres>
        <div className="w-full min-w-[220px] flex-1 sm:max-w-xs">
          <LibelleFiltre>Recherche</LibelleFiltre>
          <ChampRecherche label="Rechercher dans le journal" placeholder="Auteur, compte, détail" value={filtres.recherche} onChange={changer("recherche")} />
        </div>
        <div className="w-full min-w-[220px] sm:w-auto">
          <LibelleFiltre>Action</LibelleFiltre>
          <Select className="w-full" variant="pill" value={filtres.action} onChange={changer("action")} options={[{ value: "", label: "Toutes" }, ...ACTIONS]} />
        </div>
        <div className="w-full sm:w-auto">
          <LibelleFiltre>Du</LibelleFiltre>
          <input type="date" className={inputClasses} value={filtres.du} onChange={(e) => changer("du")(e.target.value)} />
        </div>
        <div className="w-full sm:w-auto">
          <LibelleFiltre>Au</LibelleFiltre>
          <input type="date" className={inputClasses} value={filtres.au} onChange={(e) => changer("au")(e.target.value)} />
        </div>
        {actifs && (
          <Bouton variante="fantome" taille="sm" icone={<FilterX size={14} />} onClick={() => setFiltres(AUCUN)}>
            Réinitialiser
          </Bouton>
        )}
      </BarreFiltres>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/administration" />
      {!donnees && !erreur && <Chargement />}
      {donnees && donnees.length === 0 && <EtatVide icone={<ScrollText size={20} />} titre="Aucune action trouvée" texte={actifs ? "Élargissez les filtres." : undefined} />}
      {donnees && donnees.length > 0 && (
        <>
          <p className="mb-3 text-sm text-ink-muted">
            {donnees.length} action{donnees.length > 1 ? "s" : ""}
            {donnees.length === 500 && " (les 500 plus récentes)"}
          </p>
          <Card className="overflow-x-auto p-0">
            <table className="data-table table-cartes w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 font-medium">Auteur</th>
                  <th className="px-3 py-3 font-medium">Action</th>
                  <th className="px-3 py-3 font-medium">Compte ou objet</th>
                  <th className="px-5 py-3 font-medium">Détail</th>
                </tr>
              </thead>
              <tbody>
                {donnees.map((l) => (
                  <tr key={l.id} className="border-b border-line last:border-0">
                    <td className="whitespace-nowrap px-5 py-3 text-ink-muted">{formatHorodatage(l.date)}</td>
                    <td data-label="Auteur" className="px-3 py-3 text-ink">{l.auteur}</td>
                    <td data-label="Action" className="whitespace-nowrap px-3 py-3">
                      <Badge tone={TON[l.action] ?? "neutral"}>{l.libelle}</Badge>
                    </td>
                    <td data-label="Compte ou objet" className="px-3 py-3 text-ink">{l.cible ?? "-"}</td>
                    <td data-label="Détail" className="px-5 py-3 text-ink-muted">{l.details ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
