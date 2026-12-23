"use client";

import { semestresDates } from "@/lib/lmd";
import { useState } from "react";
import { ArrowRightLeft, UserMinus } from "lucide-react";
import { Alerte, Bouton } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { api, messageErreur } from "@/lib/client/api";
import type { ChargeEnseignant, Referentiel } from "@/lib/api-types";
import { ajouterJours } from "@/lib/dates";

type Bilan = { creneaux: number; seances: number; uesTitulaire: number };

const nom = (c: ChargeEnseignant) => `${c.enseignant.prenom} ${c.enseignant.nom}`;

/** Les autres enseignants dont le compte est actif : seuls eux peuvent reprendre des cours. */
function successeurs(charges: ChargeEnseignant[], partant: ChargeEnseignant) {
  return charges
    .filter((c) => c.enseignant.id !== partant.enseignant.id && c.enseignant.statutCompte === "actif")
    .map((c) => ({ value: c.enseignant.id, label: `${nom(c)} · ${c.enseignant.specialite}` }));
}

function resume(b: Bilan): string {
  const morceaux = [`${b.seances} séance${b.seances > 1 ? "s" : ""} à venir transférée${b.seances > 1 ? "s" : ""}`];
  if (b.uesTitulaire > 0) morceaux.push(`${b.uesTitulaire} ECUE change${b.uesTitulaire > 1 ? "nt" : ""} de titulaire`);
  return morceaux.join(" · ");
}

/**
 * Le parent la remonte (`key`) à chaque enseignant ouvert : le formulaire repart toujours vierge.
 *
 * Changer d'enseignant pour une année ou un semestre (tout, ou une UE / une classe) à partir d'une date. Le passé ne
 * bouge pas : les séances déjà faites restent au nom de l'enseignant qui les a assurées.
 */
export function FenetreTransfert({
  partant,
  charges,
  referentiel,
  onFermer,
  onFait,
}: {
  partant: ChargeEnseignant | null;
  charges: ChargeEnseignant[];
  referentiel: Referentiel;
  onFermer: () => void;
  onFait: (message: string) => void;
}) {
  const demain = ajouterJours(referentiel.aujourdhui, 1);
  const anneeParDefaut = referentiel.anneeCouranteId ?? [...referentiel.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut))[0]?.id ?? "";
  const [valeurs, setValeurs] = useState({ remplacantId: "", anneeId: anneeParDefaut, semestreId: "", ueId: "", classeId: "", aPartirDu: demain, devenirTitulaire: true });
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (!partant) return null;
  const nomParcours = (id: string | null | undefined) => referentiel.parcours.find((p) => p.id === id)?.nom ?? "";
  // Semestres datés de l'année choisie (un par parcours et par numéro) ; la valeur choisie est l'identifiant de
  // semestres_annees. On ne propose que ceux des parcours où l'enseignant a des créneaux ou des ECUE (tous à défaut).
  const siens = new Set<string>([
    ...partant.creneaux.flatMap((c) => c.semestreIds ?? (c.semestreId ? [c.semestreId] : [])),
    ...partant.ues.flatMap((u) => u.semestreIds ?? [referentiel.unites.find((x) => x.id === u.uniteId)?.semestreId].filter((x): x is string => !!x)),
  ]);
  const datesAnnee = semestresDates(referentiel, valeurs.anneeId);
  const semestres = (datesAnnee.some((s) => siens.has(s.semestreId)) ? datesAnnee.filter((s) => siens.has(s.semestreId)) : datesAnnee).sort(
    (a, b) => a.numero - b.numero || nomParcours(a.parcoursId).localeCompare(nomParcours(b.parcoursId), "fr")
  );
  // UE et classes que l'enseignant assure sur le semestre affiché, plus celles dont il est titulaire.
  const ues = new Map<string, string>([...partant.ues.map((u) => [u.id, u.nom] as const), ...partant.creneaux.map((c) => [c.ue.id, c.ue.nom] as const)]);
  const classes = new Map<string, string>(partant.creneaux.map((c) => [c.classe.id, c.classe.nom] as const));

  const valider = async () => {
    setErreur(null);
    if (!valeurs.remplacantId) return setErreur("Choisissez l'enseignant qui reprend les cours.");
    setEnCours(true);
    try {
      const b = await api<Bilan>(`enseignants/${partant.enseignant.id}/transfert`, {
        methode: "POST",
        corps: {
          remplacantId: valeurs.remplacantId,
          aPartirDu: valeurs.aPartirDu,
          anneeId: valeurs.anneeId,
          ...(valeurs.semestreId && { semestreAnneeId: valeurs.semestreId }),
          ...(valeurs.ueId && { ueId: valeurs.ueId }),
          ...(valeurs.classeId && { classeId: valeurs.classeId }),
          devenirTitulaire: valeurs.devenirTitulaire,
        },
      });
      onFait(b.creneaux === 0 && b.uesTitulaire === 0 ? "Aucun cours à transférer sur cette période." : `Cours transférés : ${resume(b)}.`);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modal open onClose={onFermer} title="Changer d'enseignant" description={`Les cours de ${nom(partant)} passent à un autre enseignant à partir de la date choisie. Les séances déjà faites restent à son nom.`}>
      {erreur && (
        <div className="mb-4">
          <Alerte>{erreur}</Alerte>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormField label="Nouvel enseignant">
            <Select value={valeurs.remplacantId} onChange={(v) => setValeurs({ ...valeurs, remplacantId: v })} placeholder="Choisir l'enseignant" options={successeurs(charges, partant)} />
          </FormField>
        </div>
        <FormField label="Année académique">
          <Select
            value={valeurs.anneeId}
            onChange={(v) => setValeurs({ ...valeurs, anneeId: v, semestreId: "" })}
            options={[...referentiel.annees].sort((a, b) => b.dateDebut.localeCompare(a.dateDebut)).map((a) => ({ value: a.id, label: a.id === referentiel.anneeCouranteId ? `${a.libelle} (en cours)` : a.libelle }))}
          />
        </FormField>
        <FormField label="Semestre">
          <Select
            value={valeurs.semestreId}
            onChange={(v) => setValeurs({ ...valeurs, semestreId: v })}
            options={[{ value: "", label: "Toute l'année" }, ...semestres.map((s) => ({ value: s.id, label: s.parcoursId ? `${s.libelle} · ${nomParcours(s.parcoursId)}` : s.libelle }))]}
          />
        </FormField>
        <FormField label="ECUE concerné">
          <Select value={valeurs.ueId} onChange={(v) => setValeurs({ ...valeurs, ueId: v })} options={[{ value: "", label: "Tous ses ECUE" }, ...[...ues].map(([id, n]) => ({ value: id, label: n }))]} />
        </FormField>
        <FormField label="Classe concernée">
          <Select value={valeurs.classeId} onChange={(v) => setValeurs({ ...valeurs, classeId: v })} options={[{ value: "", label: "Toutes ses classes" }, ...[...classes].map(([id, n]) => ({ value: id, label: n }))]} />
        </FormField>
        <FormField label="À partir du">
          <input type="date" className={inputClasses} min={demain} value={valeurs.aPartirDu} onChange={(e) => setValeurs({ ...valeurs, aPartirDu: e.target.value })} />
        </FormField>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm text-ink">
          <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={valeurs.devenirTitulaire} onChange={(e) => setValeurs({ ...valeurs, devenirTitulaire: e.target.checked })} />
          Il devient titulaire des ECUE concernés
        </label>
      </div>
      <p className="mt-4 text-xs text-ink-muted">
        Au plus tôt demain. Une séance d&apos;aujourd&apos;hui que l&apos;enseignant ne peut pas assurer s&apos;annule dans « Séances ».
      </p>
      <ModalFooter>
        <Bouton variante="secondaire" onClick={onFermer}>
          Annuler
        </Bouton>
        <Bouton icone={<ArrowRightLeft size={15} />} chargement={enCours} onClick={valider}>
          Transférer les cours
        </Bouton>
      </ModalFooter>
    </Modal>
  );
}

/** Départ d'un enseignant : ses cours à venir passent à un successeur, il perd ses titularisations, son compte est suspendu. */
export function FenetreRetrait({
  partant,
  charges,
  referentiel,
  onFermer,
  onFait,
}: {
  partant: ChargeEnseignant | null;
  charges: ChargeEnseignant[];
  referentiel: Referentiel;
  onFermer: () => void;
  onFait: (message: string) => void;
}) {
  const demain = ajouterJours(referentiel.aujourdhui, 1);
  const [remplacantId, setRemplacantId] = useState("");
  const [aPartirDu, setAPartirDu] = useState(demain);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (!partant) return null;

  const valider = async () => {
    setErreur(null);
    setEnCours(true);
    try {
      const b = await api<Bilan>(`enseignants/${partant.enseignant.id}/retrait`, { methode: "POST", corps: { aPartirDu, ...(remplacantId && { remplacantId }) } });
      onFait(`${nom(partant)} est retiré, son compte est suspendu. ${resume(b)}.`);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modal open onClose={onFermer} title="Retirer l'enseignant" description={`${nom(partant)} quitte l'établissement ou n'enseigne plus.`}>
      {erreur && (
        <div className="mb-4">
          <Alerte>{erreur}</Alerte>
        </div>
      )}
      <ul className="mb-5 list-disc space-y-1 pl-5 text-sm text-ink">
        <li>Ses cours à venir passent à l&apos;enseignant choisi, qui devient aussi titulaire de ses ECUE.</li>
        <li>Son compte est suspendu ; ses séances passées et ses fiches signées restent à son nom.</li>
      </ul>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Enseignant qui reprend ses cours">
          <Select value={remplacantId} onChange={setRemplacantId} placeholder="Aucun (plus de cours à venir)" options={[{ value: "", label: "Aucun (plus de cours à venir)" }, ...successeurs(charges, partant)]} />
        </FormField>
        <FormField label="À partir du">
          <input type="date" className={inputClasses} min={demain} value={aPartirDu} onChange={(e) => setAPartirDu(e.target.value)} />
        </FormField>
      </div>
      <ModalFooter>
        <Bouton variante="secondaire" onClick={onFermer}>
          Annuler
        </Bouton>
        <Bouton variante="danger" icone={<UserMinus size={15} />} chargement={enCours} onClick={valider}>
          Retirer l&apos;enseignant
        </Bouton>
      </ModalFooter>
    </Modal>
  );
}
