"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CalendarDays, CheckCircle2, Clock3, FileClock, FileUp, ListChecks, Paperclip, Smartphone, X, XCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeJustificatif, BadgePresence, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur, urlApi, useDonnees } from "@/lib/client/api";
import type { PresenceEtudiantVue } from "@/lib/api-types";
import { formatDateLongue, formatHeure } from "@/lib/dates";
import { NB_MAX_PIECES, TAILLE_MAX_PIECE } from "@/lib/justificatifs";

type Filtre = "toutes" | "absences" | "a_justifier";

/** CU4 — Justifier une absence, depuis l'historique de CU3 (point d'extension « absence non justifiée sélectionnée »). */
function ModalJustification({ presence, onFermer, onSoumis }: { presence: PresenceEtudiantVue | null; onFermer: () => void; onSoumis: () => void }) {
  const notifier = useToast();
  const [motif, setMotif] = useState("");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  /** Ajoute les fichiers choisis (plusieurs d'un coup possible), sans dépasser la limite ni dépasser 5 Mo l'un. */
  const ajouter = (choisis: FileList | null) => {
    if (!choisis) return;
    const retenus = [...choisis];
    const trop = retenus.find((f) => f.size > TAILLE_MAX_PIECE);
    if (trop) setErreur(`« ${trop.name} » dépasse 5 Mo.`);
    else if (fichiers.length + retenus.length > NB_MAX_PIECES) setErreur(`Un justificatif accepte au plus ${NB_MAX_PIECES} pièces.`);
    else {
      setErreur(null);
      setFichiers([...fichiers, ...retenus]);
    }
  };

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (!presence || fichiers.length === 0) return;
    setErreur(null);
    setEnCours(true);
    const formulaire = new FormData();
    formulaire.append("motif", motif);
    for (const f of fichiers) formulaire.append("fichiers", f);
    try {
      await api(`presences/${presence.id}/justificatif`, { methode: "POST", formulaire });
      notifier("Justification envoyée à la Scolarité.");
      setMotif("");
      setFichiers([]);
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
      variant="flat"
      description={presence ? `${presence.seance.ue.nom} · ${formatDateLongue(presence.seance.date)}, ${presence.seance.heureDebut}–${presence.seance.heureFin}` : undefined}
    >
      <form onSubmit={soumettre} className="flex flex-col gap-4">
        {erreur && <Alerte>{erreur}</Alerte>}
        {presence?.statutValidationJustificatif === "refuse" && <Alerte ton="warning">Votre précédent justificatif a été refusé : vous pouvez en soumettre un nouveau.</Alerte>}
        <FormField label="Motif">
          <textarea className={`${inputClasses} min-h-24`} value={motif} onChange={(e) => setMotif(e.target.value)} required />
        </FormField>
        <FormField label="Pièce justificative (PDF, JPEG, PNG ou WebP, 5 Mo maximum)">
          <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-border bg-paper px-4 py-3 text-sm text-ink hover:border-accent">
            <Paperclip size={16} className="text-ink-muted" />
            <span className="truncate">{fichier ? fichier.name : "Choisir un fichier"}</span>
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setFichier(e.target.files?.[0] ?? null)} required />
          </label>
        </FormField>
        <ModalFooter>
          <Bouton className="cursor-pointer rounded-md" variante="secondaire" onClick={onFermer}>
            Annuler
          </Bouton>
          <Bouton className="cursor-pointer rounded-md" type="submit" chargement={enCours} disabled={!fichier || !motif.trim()} icone={<FileUp size={15} />}>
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
      <div className="mb-5 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
        {[
          { label: "Taux de présence", value: `${stats.taux}%`, icon: <ListChecks size={16} />, color: stats.taux < 75 ? "text-danger" : "text-success" },
          { label: "Absences non justifiées", value: stats.absences, icon: <XCircle size={16} />, color: "text-danger" },
          { label: "Absences justifiées", value: stats.justifiees, icon: <CheckCircle2 size={16} />, color: "text-success" },
          { label: "Justificatifs en attente", value: stats.enAttente, icon: <FileClock size={16} />, color: "text-warning" },
        ].map((stat) => (
          <Card key={stat.label} className="rounded-lg border border-border p-3 shadow-none sm:px-4" style={{ boxShadow: "none" }}>
            <p className="flex items-center gap-1.5 text-[10px] font-medium text-ink-muted sm:text-xs">{stat.icon}{stat.label}</p>
            <p className={`tabular mt-1 text-lg font-semibold ${stat.color}`}>{stat.value}</p>
          </Card>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
        <Onglets
          valeur={filtre}
          onChange={setFiltre}
          options={[
            { valeur: "toutes", libelle: "Toutes les séances", compteur: donnees?.length },
            { valeur: "absences", libelle: "Absences", compteur: stats.absences + stats.justifiees },
            { valeur: "a_justifier", libelle: "À justifier", compteur: stats.aJustifier },
          ]}
        />
        <p className="inline-flex items-center gap-1.5 rounded-md bg-paper px-3 py-2 text-[11px] text-ink-muted">
          <Smartphone size={13} /> Le pointage se fait par scan du QR dans l&apos;application mobile.
        </p>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EtatVide titre="Aucune séance dans cette catégorie" />}
      {donnees && liste.length > 0 && (
        <div className="flex flex-col gap-2.5">
            {liste.map((p) => (
              <Card key={p.id} className="rounded-lg border border-border p-3 shadow-none sm:p-4" style={{ boxShadow: "none" }}>
                <div className="grid gap-3 sm:grid-cols-[minmax(150px,0.7fr)_minmax(200px,1.5fr)_auto] sm:items-center">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                      <CalendarDays size={16} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">{formatDateLongue(p.seance.date)}</p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-ink-muted">
                        <Clock3 size={11} /> {p.seance.heureDebut}–{p.seance.heureFin}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{p.seance.ue.nom}</p>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {p.seance.enseignant.nom} · {p.modeValidation === "automatique" ? (p.statut === "present" ? `Scan à ${p.heureValidation}` : "Non pointé à la clôture") : `Saisie manuelle à ${p.heureValidation}`}
                    </p>
                    {p.motifJustificatif && <p className="mt-1 rounded-sm bg-paper px-2 py-1 text-[11px] text-ink-muted">Motif : {p.motifJustificatif}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <BadgePresence statut={p.statut} />
                  {p.statutValidationJustificatif && <BadgeJustificatif statut={p.statutValidationJustificatif} />}
                  {p.fichierJustificatif && (
                    <a href={urlApi(p.fichierJustificatif)} target="_blank" rel="noreferrer" className="rounded-md border border-line px-2.5 py-1.5 text-[11px] font-medium text-accent hover:bg-paper">
                      Pièce jointe
                    </a>
                  ))}
                  {justifiable(p) && (
                    <Bouton className="cursor-pointer rounded-md" taille="sm" icone={<FileUp size={13} />} onClick={() => setAJustifier(p)}>
                      Justifier
                    </Bouton>
                  )}
                  {p.statutValidationJustificatif === "en_attente" && (
                    <Bouton className="cursor-pointer rounded-md" taille="sm" variante="fantome" icone={<X size={13} />} chargement={retraitEnCours === p.id} onClick={() => retirerJustificatif(p)}>
                      Retirer
                    </Bouton>
                  )}
                  </div>
                </div>
              </Card>
            ))}
        </div>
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
