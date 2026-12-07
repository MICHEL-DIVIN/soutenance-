"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, FileCheck2, FilterX, Images, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BadgeJustificatif, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { VisionneuseJustificatif } from "@/components/justificatifs/VisionneuseJustificatif";
import { FenetreRefus } from "@/components/justificatifs/FenetreRefus";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { JustificatifVue } from "@/lib/api-types";
import type { StatutJustificatif } from "@/lib/domain";
import { formatDateLongue, formatHorodatage } from "@/lib/dates";
import { Select } from "@/components/ui/Select";
import { inputClasses } from "@/components/ui/Modal";
import { BarreFiltres, LibelleFiltre } from "@/components/ui/BarreFiltres";
import { ChampRecherche } from "@/components/ui/ChampRecherche";
import { AUCUNE_CLASSE, ChampsFiltreClasses, classesFiltrees, correspond, type FiltreClasses } from "@/components/ui/FiltreClasses";
import { ErreurChargement } from "@/components/ui/EcranErreur";

type Filtres = { q: string; classe: FiltreClasses; du: string; au: string; piece: string };
const AUCUN_FILTRE: Filtres = { q: "", classe: AUCUNE_CLASSE, du: "", au: "", piece: "" };
const CHAMP_DATE = `${inputClasses} w-full rounded-full bg-surface py-2`;

export default function PageJustificatifs() {
  const notifier = useToast();
  const [onglet, setOnglet] = useState<StatutJustificatif>("en_attente");
  const { donnees, erreur, nature, recharger } = useDonnees<JustificatifVue[]>("justificatifs?statut=tous");
  const [apercu, setApercu] = useState<JustificatifVue | null>(null);
  const [action, setAction] = useState<string | null>(null);
  // Refus en cours de rédaction : le motif est obligatoire, l'étudiant le lira.
  const [aRefuser, setARefuser] = useState<JustificatifVue | null>(null);
  const { referentiel } = useReferentiel();
  const [filtres, setFiltres] = useState<Filtres>(AUCUN_FILTRE);

  // "valide"/"refuse" : la valeur attendue par `DecisionJustificatifDto` côté backend, pas l'infinitif du bouton.
  const statuer = async (j: JustificatifVue, decision: "valide" | "refuse", motif?: string) => {
    setAction(j.presenceId + decision);
    try {
      await api(`presences/${j.presenceId}/decision`, { methode: "POST", corps: { decision, motif } });
      notifier(
        decision === "valide"
          ? `Absence régularisée pour ${j.etudiant.prenom} ${j.etudiant.nom}.`
          : `Justificatif refusé : l'absence reste comptabilisée.`
      );
      setApercu(null);
      setARefuser(null);
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setAction(null);
    }
  };

  const changer = (cle: Exclude<keyof Filtres, "classe">) => (valeur: string) => setFiltres((f) => ({ ...f, [cle]: valeur }));
  const { retientNom, actif: filtreDeClasse } = classesFiltrees(referentiel, filtres.classe);
  // Les compteurs des onglets suivent les filtres : ils disent combien il reste à traiter dans la sélection.
  const filtres_ = (donnees ?? []).filter(
    (j) =>
      correspond(filtres.q, j.etudiant.nom, j.etudiant.prenom, `${j.etudiant.prenom} ${j.etudiant.nom}`, `${j.etudiant.nom} ${j.etudiant.prenom}`, j.etudiant.matricule, j.seance.ue, j.motif) &&
      retientNom(j.classe) &&
      (!filtres.du || j.seance.date >= filtres.du) &&
      (!filtres.au || j.seance.date <= filtres.au) &&
      (filtres.piece === "avec" ? j.fichiers.length > 0 : filtres.piece === "sans" ? j.fichiers.length === 0 : true)
  );
  const filtresActifs = Boolean(filtres.q || filtreDeClasse || filtres.du || filtres.au || filtres.piece);
  const compte = (s: StatutJustificatif) => filtres_.filter((j) => j.statut === s).length;
  const liste = filtres_.filter((j) => j.statut === onglet);

  const decisions = (j: JustificatifVue) =>
    j.statut === "en_attente" ? (
      <div className="flex gap-2">
        <Bouton taille="sm" icone={<Check size={13} />} chargement={action === j.presenceId + "valide"} onClick={() => statuer(j, "valide")}>
          Valider
        </Bouton>
        <Bouton taille="sm" variante="secondaire" icone={<X size={13} />} chargement={action === j.presenceId + "refuse"} onClick={() => setARefuser(j)}>
          Refuser
        </Bouton>
      </div>
    ) : null;

  return (
    <div>
      <PageHeader
        titre="Justificatifs d'absence"
        cas="CU14"
        description="Examinez le motif et la pièce jointe. Une validation régularise l'absence (l'étudiant en est notifié) ; un refus laisse l'absence comptabilisée."
      />
      <BarreFiltres>
        <div className="w-full min-w-[220px] flex-1 sm:max-w-xs">
          <LibelleFiltre>Recherche</LibelleFiltre>
          <ChampRecherche label="Rechercher un justificatif par étudiant, matricule, cours ou motif" placeholder="Étudiant, matricule, cours, motif…" value={filtres.q} onChange={changer("q")} />
        </div>
        <ChampsFiltreClasses referentiel={referentiel} valeur={filtres.classe} onChange={(classe) => setFiltres((f) => ({ ...f, classe }))} />
        <div className="w-full min-w-[150px] sm:w-auto">
          <LibelleFiltre>Absence du</LibelleFiltre>
          <input type="date" aria-label="Absences à partir du" className={CHAMP_DATE} value={filtres.du} max={filtres.au || undefined} onChange={(e) => changer("du")(e.target.value)} />
        </div>
        <div className="w-full min-w-[150px] sm:w-auto">
          <LibelleFiltre>Au</LibelleFiltre>
          <input type="date" aria-label="Absences jusqu'au" className={CHAMP_DATE} value={filtres.au} min={filtres.du || undefined} onChange={(e) => changer("au")(e.target.value)} />
        </div>
        <div className="w-full min-w-[160px] sm:w-auto">
          <LibelleFiltre>Pièce jointe</LibelleFiltre>
          <Select
            className="w-full"
            variant="pill"
            value={filtres.piece}
            onChange={changer("piece")}
            options={[
              { value: "", label: "Toutes" },
              { value: "avec", label: "Avec pièce jointe" },
              { value: "sans", label: "Sans pièce jointe" },
            ]}
          />
        </div>
        {filtresActifs && (
          <Bouton variante="fantome" taille="sm" icone={<FilterX size={14} />} onClick={() => setFiltres(AUCUN_FILTRE)}>
            Réinitialiser
          </Bouton>
        )}
      </BarreFiltres>
      <div className="mb-5">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { valeur: "en_attente", libelle: "En attente", compteur: compte("en_attente") },
            { valeur: "valide", libelle: "Validés", compteur: compte("valide") },
            { valeur: "refuse", libelle: "Refusés", compteur: compte("refuse") },
          ]}
        />
      </div>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/scolarite" />
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EtatVide icone={<FileCheck2 size={20} />} titre={onglet === "en_attente" ? "Aucun justificatif à traiter" : "Aucun justificatif"} />}
      <div className="grid gap-4 xl:grid-cols-2">
        {liste.map((j) => (
          <Card key={j.presenceId} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <Link href={`/scolarite/etudiants/${j.etudiant.id}`} className="font-semibold text-ink hover:text-accent">
                  {j.etudiant.prenom} {j.etudiant.nom}
                </Link>
                <p className="text-xs text-ink-muted">
                  <span className="font-mono">{j.etudiant.matricule}</span> · {j.classe}
                </p>
              </div>
              <BadgeJustificatif statut={j.statut} />
            </div>
            <p className="text-sm text-ink-muted">
              Absence au cours <span className="font-medium text-ink">{j.seance.ue}</span> - {formatDateLongue(j.seance.date)}, {j.seance.heureDebut}–{j.seance.heureFin}
            </p>
            <p className="rounded-2xl bg-paper px-4 py-3 text-sm text-ink">« {j.motif} »</p>
            {j.statut === "refuse" && j.motifRefus && (
              <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
                <span className="font-semibold">Motif du refus :</span> {j.motifRefus}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {j.fichiers.length > 0 ? (
                <Bouton taille="sm" variante="secondaire" icone={<Images size={13} />} onClick={() => setApercu(j)}>
                  {j.fichiers.length > 1 ? `Examiner les ${j.fichiers.length} pièces jointes` : "Examiner la pièce jointe"}
                </Bouton>
              ) : (
                <span className="text-xs text-ink-muted">Aucune pièce jointe</span>
              )}
              {j.dateValidation && <span className="text-xs text-ink-muted">Traité le {formatHorodatage(j.dateValidation)}</span>}
              {decisions(j)}
            </div>
          </Card>
        ))}
      </div>

      <FenetreRefus
        ouvert={aRefuser !== null}
        description={aRefuser ? `${aRefuser.etudiant.prenom} ${aRefuser.etudiant.nom} - ${aRefuser.seance.ue}, ${formatDateLongue(aRefuser.seance.date)}` : undefined}
        enCours={aRefuser !== null && action === aRefuser.presenceId + "refuse"}
        onAnnuler={() => setARefuser(null)}
        onConfirmer={(motif) => aRefuser && void statuer(aRefuser, "refuse", motif)}
      />

      {apercu && apercu.fichiers.length > 0 && (
        <VisionneuseJustificatif
          pieces={apercu.fichiers}
          titre={`${apercu.etudiant.prenom} ${apercu.etudiant.nom} - ${apercu.seance.ue}`}
          sousTitre={`${apercu.fichiers.length} pièce${apercu.fichiers.length > 1 ? "s" : ""} jointe${apercu.fichiers.length > 1 ? "s" : ""}`}
          onFermer={() => setApercu(null)}
          panneau={<PanneauJustificatif j={apercu} decisions={decisions(apercu)} />}
        />
      )}
    </div>
  );
}

/** Contexte affiché à côté du document : qui, quel cours, quel motif, où en est la décision. */
function PanneauJustificatif({ j, decisions }: { j: JustificatifVue; decisions: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col gap-5">
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Étudiant</p>
        <Link href={`/scolarite/etudiants/${j.etudiant.id}`} className="mt-1 block font-semibold text-ink hover:text-accent">
          {j.etudiant.prenom} {j.etudiant.nom}
        </Link>
        <p className="text-sm text-ink-muted">
          <span className="font-mono">{j.etudiant.matricule}</span> · {j.classe}
        </p>
      </section>
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Absence</p>
        <p className="mt-1 text-sm font-medium text-ink">{j.seance.ue}</p>
        <p className="text-sm text-ink-muted">
          {formatDateLongue(j.seance.date)}, {j.seance.heureDebut}–{j.seance.heureFin}
        </p>
      </section>
      <section>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Motif déclaré</p>
        <p className="mt-1 rounded-xl bg-paper px-3 py-2.5 text-sm text-ink">« {j.motif || "Aucun motif"} »</p>
      </section>
      {j.statut === "refuse" && j.motifRefus && (
        <section>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Motif du refus</p>
          <p className="mt-1 rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger">{j.motifRefus}</p>
        </section>
      )}
      <section className="flex items-center justify-between gap-2">
        <BadgeJustificatif statut={j.statut} />
        {j.dateValidation && <span className="text-xs text-ink-muted">Traité le {formatHorodatage(j.dateValidation)}</span>}
      </section>
      {j.statut === "en_attente" && (
        <section className="mt-auto border-t border-line pt-4">
          <p className="mb-3 text-xs text-ink-muted">Valider régularise l&apos;absence (l&apos;étudiant est notifié) ; refuser la laisse comptabilisée.</p>
          {decisions}
        </section>
      )}
    </div>
  );
}
