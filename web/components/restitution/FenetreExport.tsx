"use client";

import { useState } from "react";
import { Check, FileDown, FileSpreadsheet, FileText } from "lucide-react";
import { Bouton, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalButton, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { messageErreur, telechargerExport, useReferentiel } from "@/lib/client/api";
import { libelleUe, trierUes } from "@/lib/lmd";

/** Un état que la page propose d'exporter. `parties` : le tableau de bord peut n'en exporter qu'une partie. */
export type EtatExport = { valeur: string; libelle: string; description: string; parties?: boolean };
type Filtre = "classe" | "ue" | "enseignant" | "periode";

const PARTIES = [
  { value: "tout", label: "Tout le tableau" },
  { value: "synthese", label: "La synthèse seule" },
  { value: "classes", label: "Par classe" },
  { value: "ues", label: "Par cours (ECUE)" },
  { value: "etudiants", label: "Étudiants les plus absents" },
];

/**
 * CU24 - Fenêtre d'export : on choisit QUOI exporter (un état, éventuellement une seule de ses parties) et POUR QUI
 * (un cours, une classe, un enseignant, une période) au lieu de tout recevoir regroupé dans un même fichier. Les
 * filtres proposés dépendent de la page ; ceux qu'elle impose (`fixes`, ex. une séance précise) partent toujours.
 * Le fichier reste construit par le serveur, avec les droits de l'utilisateur (RG31).
 */
export function FenetreExport({
  etats,
  filtres = ["classe", "ue", "periode"],
  initial = {},
  fixes = {},
  libelle = "Exporter",
}: {
  etats: EtatExport[];
  filtres?: Filtre[];
  initial?: Record<string, string | undefined>;
  fixes?: Record<string, string | undefined>;
  libelle?: string;
}) {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const [ouverte, setOuverte] = useState(false);
  const [etat, setEtat] = useState(etats[0]?.valeur ?? "");
  const [partie, setPartie] = useState("tout");
  const [valeurs, setValeurs] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<"csv" | "pdf">("csv");
  const [enCours, setEnCours] = useState(false);

  const ouvrir = () => {
    setValeurs({ classeId: initial.classeId ?? "", ueId: initial.ueId ?? "", enseignantId: initial.enseignantId ?? "", du: initial.du ?? "", au: initial.au ?? "" });
    setEtat(etats[0]?.valeur ?? "");
    setPartie("tout");
    setOuverte(true);
  };
  const changer = (cle: string, v: string) => setValeurs((anciennes) => ({ ...anciennes, [cle]: v }));
  const choisi = etats.find((e) => e.valeur === etat);

  const telecharger = async () => {
    setEnCours(true);
    try {
      await telechargerExport({ ...fixes, etat, ...valeurs, partie: choisi?.parties ? partie : undefined }, format);
      notifier("Export téléchargé.");
      setOuverte(false);
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnCours(false);
    }
  };

  return (
    <>
      <span data-visite="exporter" className="inline-flex">
        <Bouton variante="secondaire" icone={<FileDown size={15} />} onClick={ouvrir}>
          {libelle}
        </Bouton>
      </span>
      <Modal open={ouverte} onClose={() => setOuverte(false)} title="Exporter un état" description="Choisissez exactement ce que vous voulez : un cours, une classe, un enseignant, une période.">
        <div className="flex flex-col gap-5">
          {etats.length > 1 && (
            <div>
              <p className="mb-2 text-xs font-medium text-ink-muted">Que voulez-vous exporter ?</p>
              <div className="grid gap-2">
                {etats.map((e) => (
                  <button
                    key={e.valeur}
                    type="button"
                    onClick={() => setEtat(e.valeur)}
                    className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-left transition ${etat === e.valeur ? "border-accent bg-accent-soft" : "border-border hover:bg-paper"}`}
                  >
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${etat === e.valeur ? "border-accent bg-accent text-white" : "border-border"}`}>
                      {etat === e.valeur && <Check size={12} />}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">{e.libelle}</span>
                      <span className="block text-xs text-ink-muted">{e.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {choisi?.parties && (
            <FormField label="Partie du tableau">
              <Select value={partie} onChange={setPartie} options={PARTIES} />
            </FormField>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {filtres.includes("classe") && (
              <FormField label="Classe">
                <Select value={valeurs.classeId ?? ""} onChange={(v) => changer("classeId", v)} options={[{ value: "", label: "Toutes les classes" }, ...(referentiel?.classes ?? []).map((c) => ({ value: c.id, label: c.nom }))]} />
              </FormField>
            )}
            {filtres.includes("ue") && (
              <FormField label="Cours (ECUE)">
                <Select value={valeurs.ueId ?? ""} onChange={(v) => changer("ueId", v)} options={[{ value: "", label: "Tous les cours" }, ...(referentiel ? trierUes(referentiel, referentiel.ues) : []).map((u) => ({ value: u.id, label: `${libelleUe(referentiel!, u)} (${u.code})` }))]} />
              </FormField>
            )}
            {filtres.includes("enseignant") && (
              <FormField label="Enseignant" className="sm:col-span-2">
                <Select
                  value={valeurs.enseignantId ?? ""}
                  onChange={(v) => changer("enseignantId", v)}
                  options={[{ value: "", label: "Tous les enseignants" }, ...(referentiel?.enseignants ?? []).map((e) => ({ value: e.id, label: `${e.prenom} ${e.nom}` }))]}
                />
              </FormField>
            )}
            {filtres.includes("periode") && (
              <>
                <FormField label="Du" htmlFor="export-du">
                  <input id="export-du" type="date" className={inputClasses} value={valeurs.du ?? ""} onChange={(e) => changer("du", e.target.value)} />
                </FormField>
                <FormField label="Au" htmlFor="export-au">
                  <input id="export-au" type="date" className={inputClasses} value={valeurs.au ?? ""} onChange={(e) => changer("au", e.target.value)} />
                </FormField>
              </>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-ink-muted">Format</p>
            <div className="flex gap-2">
              {(
                [
                  ["csv", "Tableur (CSV)", FileSpreadsheet],
                  ["pdf", "Document (PDF)", FileText],
                ] as const
              ).map(([v, l, Icone]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setFormat(v)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium transition ${format === v ? "border-accent bg-accent-soft text-accent" : "border-border text-ink hover:bg-paper"}`}
                >
                  <Icone size={16} /> {l}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ModalFooter>
          <ModalButton variant="ghost" onClick={() => setOuverte(false)}>
            Annuler
          </ModalButton>
          <ModalButton onClick={() => void telecharger()} disabled={enCours}>
            {enCours ? "Préparation…" : "Télécharger"}
          </ModalButton>
        </ModalFooter>
      </Modal>
    </>
  );
}
