"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, FileClock, FileUp, ListChecks, Paperclip, Smartphone, X, XCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Alerte, BadgeJustificatif, BadgePresence, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur, urlApi, useDonnees } from "@/lib/client/api";
import type { PresenceEtudiantVue } from "@/lib/api-types";
import { formatDateLongue } from "@/lib/dates";

type Filtre = "toutes" | "absences" | "a_justifier";

/** CU4 — Justifier une absence, depuis l'historique de CU3 (point d'extension « absence non justifiée sélectionnée »). */
function ModalJustification({ presence, onFermer, onSoumis }: { presence: PresenceEtudiantVue | null; onFermer: () => void; onSoumis: () => void }) {
  const notifier = useToast();
  const [motif, setMotif] = useState("");
  const [fichier, setFichier] = useState<File | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (!presence || !fichier) return;
    setErreur(null);
    setEnCours(true);
    const formulaire = new FormData();
    formulaire.append("motif", motif);
    formulaire.append("fichier", fichier);
    try {
      await api(`presences/${presence.id}/justificatif`, { methode: "POST", formulaire });
      notifier("Justification envoyée à la Scolarité.");
      setMotif("");
      setFichier(null);
      onSoumis();
    } catch (err) {
      setErreur(messageErreur(err));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modal
      open={presence !== null}
      onClose={onFermer}
      title="Justifier une absence"
      description={presence ? `${presence.seance.ue.nom} · ${formatDateLongue(presence.seance.date)}, ${presence.seance.heureDebut}–${presence.seance.heureFin}` : undefined}
    >
      <form onSubmit={soumettre} className="flex flex-col gap-4">
        {erreur && <Alerte>{erreur}</Alerte>}
        {presence?.statutValidationJustificatif === "refuse" && <Alerte ton="warning">Votre précédent justificatif a été refusé : vous pouvez en soumettre un nouveau.</Alerte>}
        <FormField label="Motif">
          <textarea className={`${inputClasses} min-h-24`} value={motif} onChange={(e) => setMotif(e.target.value)} required />
        </FormField>
        <FormField label="Pièce justificative (PDF, JPEG, PNG ou WebP, 5 Mo maximum)">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-paper px-4 py-3 text-sm text-ink hover:border-accent">
            <Paperclip size={16} className="text-ink-muted" />
            <span className="truncate">{fichier ? fichier.name : "Choisir un fichier"}</span>
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} required />
          </label>
        </FormField>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={onFermer}>
            Annuler
          </Bouton>
          <Bouton type="submit" chargement={enCours} disabled={!fichier || !motif.trim()} icone={<FileUp size={15} />}>
            Envoyer
          </Bouton>
        </ModalFooter>
      </form>
    </Modal>
  );
}

export default function PageMesPresences() {
  const notifier = useToast();
  const { donnees, erreur, recharger } = useDonnees<PresenceEtudiantVue[]>("presences/moi");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [aJustifier, setAJustifier] = useState<PresenceEtudiantVue | null>(null);
  const [retraitEnCours, setRetraitEnCours] = useState<string | null>(null);

  const justifiable = (p: PresenceEtudiantVue) => p.statut === "absent" && (p.statutValidationJustificatif === null || p.statutValidationJustificatif === "refuse");

  /** CU4 (retrait) : le justificatif n'a pas encore été tranché par la Scolarité, l'étudiant peut encore le retirer. */
  const retirerJustificatif = async (p: PresenceEtudiantVue) => {
    setRetraitEnCours(p.id);
    try {
      await api(`presences/${p.id}/justificatif`, { methode: "DELETE" });
      notifier("Justificatif retiré.");
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setRetraitEnCours(null);
    }
  };
  const stats = useMemo(() => {
    const liste = donnees ?? [];
    const presents = liste.filter((p) => p.statut === "present").length;
    return {
      taux: liste.length ? Math.round((presents / liste.length) * 100) : 100,
      presents,
      absences: liste.filter((p) => p.statut === "absent").length,
      justifiees: liste.filter((p) => p.statut === "absent_justifie").length,
      enAttente: liste.filter((p) => p.statutValidationJustificatif === "en_attente").length,
      aJustifier: liste.filter(justifiable).length,
    };
  }, [donnees]);

  const liste = (donnees ?? []).filter((p) => (filtre === "absences" ? p.statut !== "present" : filtre === "a_justifier" ? justifiable(p) : true));

  return (
    <div>
      <PageHeader
        titre="Mes présences"
        cas="CU3 · CU4"
        description="Votre historique de présence séance par séance. Sélectionnez une absence non justifiée pour envoyer un justificatif."
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Taux de présence" value={String(stats.taux)} suffix="%" icon={ListChecks} tone="green" />
        <StatCard label="Absences non justifiées" value={String(stats.absences)} icon={XCircle} tone="danger" />
        <StatCard label="Absences justifiées" value={String(stats.justifiees)} icon={CheckCircle2} tone="teal" />
        <StatCard label="Justificatifs en attente" value={String(stats.enAttente)} icon={FileClock} tone="orange" />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Onglets
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { valeur: "toutes", libelle: "Toutes les séances", compteur: donnees?.length },
            { valeur: "absences", libelle: "Absences", compteur: stats.absences + stats.justifiees },
            { valeur: "a_justifier", libelle: "À justifier", compteur: stats.aJustifier },
          ]}
        />
        <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <Smartphone size={13} /> Le pointage se fait par scan du QR dans l&apos;application mobile.
        </p>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EtatVide titre="Aucune séance dans cette catégorie" />}
      {liste.length > 0 && (
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {liste.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-3.5">
                <div className="tabular w-28 shrink-0 text-sm">
                  <p className="font-medium text-ink">{formatDateLongue(p.seance.date).split(" ").slice(0, 3).join(" ")}</p>
                  <p className="text-xs text-ink-muted">
                    {p.seance.heureDebut}–{p.seance.heureFin}
                  </p>
                </div>
                <div className="min-w-[180px] flex-1">
                  <p className="text-sm font-semibold text-ink">
                    {p.seance.ue.nom}
                  </p>
                  <p className="text-xs text-ink-muted">
                    {p.seance.enseignant.nom} · {p.modeValidation === "automatique" ? (p.statut === "present" ? `scan à ${p.heureValidation}` : "non pointé à la clôture") : `saisie manuelle à ${p.heureValidation}`}
                  </p>
                  {p.motifJustificatif && <p className="mt-0.5 text-xs text-ink-muted">Motif : {p.motifJustificatif}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <BadgePresence statut={p.statut} />
                  {p.statutValidationJustificatif && <BadgeJustificatif statut={p.statutValidationJustificatif} />}
                  {p.fichierJustificatif && (
                    <a href={urlApi(p.fichierJustificatif)} target="_blank" rel="noreferrer" className="text-xs font-medium text-accent hover:underline">
                      Pièce jointe
                    </a>
                  )}
                  {justifiable(p) && (
                    <Bouton taille="sm" icone={<FileUp size={13} />} onClick={() => setAJustifier(p)}>
                      Justifier
                    </Bouton>
                  )}
                  {p.statutValidationJustificatif === "en_attente" && (
                    <Bouton taille="sm" variante="fantome" icone={<X size={13} />} chargement={retraitEnCours === p.id} onClick={() => retirerJustificatif(p)}>
                      Retirer
                    </Bouton>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <ModalJustification
        presence={aJustifier}
        onFermer={() => setAJustifier(null)}
        onSoumis={() => {
          setAJustifier(null);
          void recharger();
        }}
      />
    </div>
  );
}
