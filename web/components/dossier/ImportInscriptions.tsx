"use client";

import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Alerte, Bouton, useToast } from "@/components/ui/Kit";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { api, messageErreur } from "@/lib/client/api";
import type { RapportImport, VerdictImport } from "@/lib/api-types";

/** Même en-tête que `ENTETE_MODELE` côté API (`backend/src/dossier/import/liste-inscriptions.ts`). */
const MODELE =
  "nom;prenom;date_naissance;classe;telephone;parent_nom;parent_prenom;parent_telephone;parent_lien;matricule\r\n" +
  "MOUKALA;Grâce;12/03/2005;L3 Génie Logiciel;+242061234567;MOUKALA;Jean;+242051234567;Père;27LC11\r\n" +
  "NGOMA;Paul;01/01/2004;L2 Réseaux & Télécoms;;;;;;27RT09\r\n";

const VERDICTS: Record<VerdictImport, { libelle: string; ton: BadgeTone }> = {
  creation: { libelle: "Nouvel étudiant", ton: "success" },
  reinscription: { libelle: "Réinscription", ton: "accent" },
  deja_inscrit: { libelle: "Déjà inscrit", ton: "neutral" },
  doublon: { libelle: "Doublon", ton: "warning" },
  rejet: { libelle: "Rejetée", ton: "danger" },
};

/** BOM : Excel ouvre alors le fichier en UTF-8 (accents intacts) ; « ; » : séparateur d'Excel en français. */
function telecharger(nom: string, contenu: string) {
  const url = URL.createObjectURL(new Blob([`﻿${contenu}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  URL.revokeObjectURL(url);
}

const cellule = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function rapportCsv(r: RapportImport): string {
  const lignes = r.lignes.map((l) =>
    [String(l.ligne), l.nom, l.prenom, l.classe, l.matricule ?? "", l.telephone ?? "", VERDICTS[l.verdict].libelle, [...l.motifs, ...l.avertissements].join(" ")].map(cellule).join(";"),
  );
  return ["ligne;nom;prenom;classe;matricule;telephone;resultat;remarques", ...lignes].join("\r\n");
}

/**
 * CU9 - Importer la liste des inscriptions tenue par la secrétaire : modèle, aperçu (rien n'est écrit), import,
 * puis rapport téléchargeable avec les matricules à remettre à ceux qui n'ont pas de téléphone.
 */
export function ImportInscriptions({ ouvert, onFermer, onImporte }: { ouvert: boolean; onFermer: () => void; onImporte: () => void }) {
  const notifier = useToast();
  const entree = useRef<HTMLInputElement>(null);
  const [fichier, setFichier] = useState<File | null>(null);
  const [apercu, setApercu] = useState<RapportImport | null>(null);
  const [resultat, setResultat] = useState<RapportImport | null>(null);
  const [problemesSeuls, setProblemesSeuls] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const fermer = () => {
    setFichier(null);
    setApercu(null);
    setResultat(null);
    setErreur(null);
    setProblemesSeuls(false);
    onFermer();
  };

  const envoyer = async (route: "inscriptions/import/apercu" | "inscriptions/import", f: File) => {
    const formulaire = new FormData();
    formulaire.append("fichier", f);
    return api<RapportImport>(route, { methode: "POST", formulaire });
  };

  const choisir = async (f: File | undefined) => {
    if (!f) return;
    setFichier(f);
    setApercu(null);
    setErreur(null);
    setEnCours(true);
    try {
      setApercu(await envoyer("inscriptions/import/apercu", f));
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
      if (entree.current) entree.current.value = "";
    }
  };

  const importer = async () => {
    if (!fichier) return;
    setEnCours(true);
    setErreur(null);
    try {
      const r = await envoyer("inscriptions/import", fichier);
      setResultat(r);
      notifier(`${r.totaux.creation} étudiant(s) créé(s), ${r.totaux.reinscription} réinscrit(s).`);
      onImporte();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const rapport = resultat ?? apercu;
  const aEcrire = apercu ? apercu.totaux.creation + apercu.totaux.reinscription : 0;
  const lignes = rapport ? rapport.lignes.filter((l) => !problemesSeuls || l.verdict === "rejet" || l.verdict === "doublon" || l.avertissements.length > 0) : [];

  return (
    <Modal
      open={ouvert}
      onClose={fermer}
      width="max-w-4xl"
      title="Importer la liste des inscriptions"
      description="La secrétaire enregistre sa liste au format CSV (dans Excel : Enregistrer sous > CSV). Rien n'est écrit avant votre confirmation."
    >
      <div className="flex flex-col gap-4">
        {erreur && <Alerte>{erreur}</Alerte>}

        {!resultat && (
          <div className="flex flex-wrap items-center gap-2">
            <input ref={entree} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void choisir(e.target.files?.[0])} />
            <Bouton icone={<Upload size={15} />} chargement={enCours && !apercu} onClick={() => entree.current?.click()}>
              {fichier ? "Choisir un autre fichier" : "Choisir le fichier CSV"}
            </Bouton>
            <Bouton variante="fantome" icone={<Download size={15} />} onClick={() => telecharger("modele-inscriptions.csv", MODELE)}>
              Télécharger le modèle
            </Bouton>
            {fichier && (
              <span className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
                <FileSpreadsheet size={14} /> {fichier.name}
              </span>
            )}
          </div>
        )}

        {!rapport && (
          <p className="text-sm text-ink-muted">
            Colonnes obligatoires : nom, prénom, date de naissance, classe (écrite comme dans la structure académique). Facultatives : téléphone de l&apos;étudiant,
            et nom, prénom, téléphone et lien d&apos;un parent, et le matricule d&apos;un étudiant qui a déjà sa carte (ex. 24LC05, repris tel quel ; vide,
            l&apos;application en attribue un). Un titre au-dessus du tableau et des colonnes en plus (N°, sexe…) sont acceptés. Un étudiant sans
            téléphone est inscrit : son matricule lui sera remis en main propre. Conseil : mettez la colonne des téléphones au format Texte dans Excel.
          </p>
        )}

        {rapport && (
          <>
            {resultat ? (
              <Alerte ton="success">
                Import terminé pour l&apos;année {resultat.annee.libelle}. Les étudiants qui ont un téléphone reçoivent leur matricule par SMS ; téléchargez le rapport
                pour remettre le leur aux {resultat.totaux.sansTelephone} étudiant(s) sans téléphone.
              </Alerte>
            ) : (
              <Alerte ton="info">
                Aperçu pour l&apos;année {rapport.annee.libelle}. En-tête lu à la ligne {rapport.ligneEntete} ; dates lues au format {rapport.formatDates} : vérifiez une ou
                deux dates de naissance ci-dessous. Les lignes rejetées ne seront pas importées : corrigez-les dans le fichier puis réimportez-le (les étudiants déjà
                inscrits sont alors ignorés).
              </Alerte>
            )}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {(Object.keys(VERDICTS) as VerdictImport[]).map((v) => (
                <Badge key={v} tone={VERDICTS[v].ton}>
                  {VERDICTS[v].libelle} : {rapport.totaux[v]}
                </Badge>
              ))}
              <Badge tone="warning">Sans téléphone : {rapport.totaux.sansTelephone}</Badge>
              <label className="ml-auto inline-flex items-center gap-2 text-ink-muted">
                <input type="checkbox" checked={problemesSeuls} onChange={(e) => setProblemesSeuls(e.target.checked)} /> Lignes à revoir seulement
              </label>
            </div>
            <div className="max-h-[45vh] overflow-auto rounded-xl border border-line">
              <table className="data-table table-cartes w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
                    <th className="px-3 py-2 font-medium">Ligne</th>
                    <th className="px-3 py-2 font-medium">Étudiant</th>
                    <th className="px-3 py-2 font-medium">Classe</th>
                    <th className="px-3 py-2 font-medium">Résultat</th>
                    <th className="px-3 py-2 font-medium">Remarques</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l) => (
                    <tr key={l.ligne} className="border-b border-line align-top last:border-0">
                      <td data-label="Ligne" className="px-3 py-2 font-mono text-xs text-ink-muted">{l.ligne}</td>
                      <td className="px-3 py-2">
                        <span className="font-medium text-ink">
                          {l.nom} {l.prenom}
                        </span>
                        {l.matricule && <span className="block font-mono text-[11px] text-ink-muted">{l.matricule}</span>}
                      </td>
                      <td data-label="Classe" className="px-3 py-2 text-ink">{l.classe}</td>
                      <td data-label="Résultat" className="px-3 py-2">
                        <Badge tone={VERDICTS[l.verdict].ton}>{VERDICTS[l.verdict].libelle}</Badge>
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {l.motifs.map((m) => (
                          <p key={m} className="text-danger">
                            {m}
                          </p>
                        ))}
                        {l.avertissements.map((m) => (
                          <p key={m} className="text-warning">
                            {m}
                          </p>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <ModalFooter>
          {rapport && (
            <Bouton variante="fantome" icone={<Download size={15} />} onClick={() => telecharger(`rapport-inscriptions-${rapport.annee.libelle}.csv`, rapportCsv(rapport))}>
              Télécharger le rapport
            </Bouton>
          )}
          <Bouton variante="secondaire" onClick={fermer}>
            {resultat ? "Terminer" : "Annuler"}
          </Bouton>
          {apercu && !resultat && (
            <Bouton icone={<Upload size={15} />} chargement={enCours} disabled={aEcrire === 0} onClick={importer}>
              Importer {aEcrire} inscription(s)
            </Bouton>
          )}
        </ModalFooter>
      </div>
    </Modal>
  );
}
