"use client";

import { useEffect, useMemo, useState } from "react";
import { FilePenLine, Send } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeSignature, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur, useDonnees, useReferentiel } from "@/lib/client/api";
import type { FicheVue, SeanceVue } from "@/lib/api-types";
import type { Chapitre } from "@/lib/domain";
import { formatDateLongue } from "@/lib/dates";
import { ErreurChargement } from "@/components/ui/EcranErreur";

type Onglet = "a_rediger" | "conteste" | "en_attente" | "signe";

function SelecteurChapitres({ chapitres, selection, onChange }: { chapitres: Chapitre[]; selection: string[]; onChange: (ids: string[]) => void }) {
  const racines = chapitres.filter((c) => !c.parentId).sort((a, b) => a.ordre - b.ordre);
  const basculer = (id: string) => onChange(selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]);
  const caseChapitre = (c: Chapitre, sous = false) => (
    <label key={c.id} className={`flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-paper ${sous ? "ml-6" : ""}`}>
      <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={selection.includes(c.id)} onChange={() => basculer(c.id)} />
      <span>
        <span className={sous ? "text-ink" : "font-medium text-ink"}>{c.titre}</span>
        {c.objectifPedagogique && <span className="block text-xs text-ink-muted">{c.objectifPedagogique}</span>}
      </span>
    </label>
  );
  return (
    <div className="max-h-64 overflow-y-auto rounded-xl border border-border p-1">
      {racines.map((r) => (
        <div key={r.id}>
          {caseChapitre(r)}
          {chapitres
            .filter((c) => c.parentId === r.id)
            .sort((a, b) => a.ordre - b.ordre)
            .map((s) => caseChapitre(s, true))}
        </div>
      ))}
    </div>
  );
}

function ModalFiche({ seance, onFermer, onSoumise }: { seance: SeanceVue | null; onFermer: () => void; onSoumise: () => void }) {
  const notifier = useToast();
  const { referentiel } = useReferentiel();
  const { donnees: existante } = useDonnees<FicheVue | null>(seance?.fiche ? `seances/${seance.id}/fiche` : null);
  const [contenu, setContenu] = useState("");
  const [remarques, setRemarques] = useState("");
  const [chapitreIds, setChapitreIds] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setContenu(existante?.contenuTraite ?? "");
    setRemarques(existante?.remarques ?? "");
    setChapitreIds(existante?.chapitres.map((c) => c.id) ?? []);
    setErreur(null);
  }, [existante, seance?.id]);

  const chapitres = referentiel?.chapitres.filter((c) => c.ueId === seance?.ue.id) ?? [];

  const soumettre = async () => {
    if (!seance) return;
    setErreur(null);
    setEnCours(true);
    try {
      await api(`seances/${seance.id}/fiche`, { methode: "POST", corps: { contenuTraite: contenu, remarques, chapitreIds } });
      notifier(`Fiche soumise à ${seance.enseignant.nom} pour signature.`);
      onSoumise();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <Modal
      open={seance !== null}
      onClose={onFermer}
      title={existante ? "Corriger la fiche de cours" : "Rédiger la fiche de cours"}
      description={seance ? `${seance.ue.nom} · ${formatDateLongue(seance.date)}, ${seance.heureDebut}–${seance.heureFin}` : undefined}
    >
      <div className="flex flex-col gap-4">
        {erreur && <Alerte>{erreur}</Alerte>}
        {existante?.motifContestation && <Alerte ton="warning">Contestée par l&apos;enseignant : {existante.motifContestation}</Alerte>}
        <FormField label="Chapitre(s) traité(s) (facultatif)">
          <p className="mb-2 text-xs text-ink-muted">Les chapitres cochés comptent dans l&apos;avancement du programme.</p>
          {chapitres.length ? (
            <SelecteurChapitres chapitres={chapitres} selection={chapitreIds} onChange={setChapitreIds} />
          ) : (
            <p className="text-sm text-ink-muted">Aucun chapitre n&apos;est encore défini pour cette UE : décrivez simplement le contenu ci-dessous.</p>
          )}
        </FormField>
        <FormField label="Contenu réellement traité">
          <textarea className={`${inputClasses} min-h-24`} value={contenu} onChange={(e) => setContenu(e.target.value)} placeholder="Notions abordées, exercices, travaux demandés…" />
        </FormField>
        <FormField label="Remarques (facultatif)">
          <input className={inputClasses} value={remarques} onChange={(e) => setRemarques(e.target.value)} placeholder="Ex. vidéoprojecteur en panne" />
        </FormField>
      </div>
      <ModalFooter>
        <Bouton variante="secondaire" onClick={onFermer}>
          Annuler
        </Bouton>
        <Bouton icone={<Send size={15} />} chargement={enCours} disabled={!contenu.trim()} onClick={soumettre}>
          Soumettre à la signature
        </Bouton>
      </ModalFooter>
    </Modal>
  );
}

/** CU5 - Rédiger et soumettre une fiche de cours (délégué, sans pouvoir sur les présences). */
export function FichesDelegue() {
  const { donnees, erreur, nature, recharger } = useDonnees<SeanceVue[]>("delegue/seances");
  const [onglet, setOnglet] = useState<Onglet>("a_rediger");
  const [selection, setSelection] = useState<SeanceVue | null>(null);

  const categorie = (s: SeanceVue): Onglet => (s.fiche ? s.fiche.statut : "a_rediger");
  const compteurs = useMemo(() => {
    const c: Record<Onglet, number> = { a_rediger: 0, conteste: 0, en_attente: 0, signe: 0 };
    for (const s of donnees ?? []) c[categorie(s)]++;
    return c;
  }, [donnees]);
  const liste = (donnees ?? []).filter((s) => categorie(s) === onglet);

  return (
    <div>
      <PageHeader
        titre="Fiches de cours"
        cas="CU5"
        description="En tant que délégué, documentez le contenu réellement traité à chaque séance effectuée de votre classe. L'enseignant la signera ou la contestera."
      />
      <div className="mb-5">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { valeur: "a_rediger", libelle: "À rédiger", compteur: compteurs.a_rediger },
            { valeur: "conteste", libelle: "À corriger", compteur: compteurs.conteste },
            { valeur: "en_attente", libelle: "En attente de signature", compteur: compteurs.en_attente },
            { valeur: "signe", libelle: "Signées", compteur: compteurs.signe },
          ]}
        />
      </div>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/etudiant" />
      {!donnees && !erreur && <Chargement />}
      {donnees && liste.length === 0 && <EtatVide icone={<FilePenLine size={20} />} titre="Rien dans cette catégorie" texte="Seules les séances effectuées peuvent être documentées." />}
      <div className="grid gap-3 lg:grid-cols-2">
        {liste.map((s) => (
          <Card key={s.id} className="flex flex-wrap items-center gap-4">
            <div className="min-w-[200px] flex-1">
              <p className="font-semibold text-ink">
                {s.ue.nom}
              </p>
              <p className="text-sm text-ink-muted">
                {formatDateLongue(s.date)}, {s.heureDebut}–{s.heureFin} · {s.enseignant.nom}
              </p>
            </div>
            {s.fiche && <BadgeSignature statut={s.fiche.statut} />}
            {(onglet === "a_rediger" || onglet === "conteste" || onglet === "en_attente") && (
              <Bouton taille="sm" variante={onglet === "en_attente" ? "secondaire" : "primaire"} icone={<FilePenLine size={13} />} onClick={() => setSelection(s)}>
                {onglet === "a_rediger" ? "Rédiger" : onglet === "conteste" ? "Corriger" : "Modifier"}
              </Bouton>
            )}
          </Card>
        ))}
      </div>
      <ModalFiche
        seance={selection}
        onFermer={() => setSelection(null)}
        onSoumise={() => {
          setSelection(null);
          void recharger();
        }}
      />
    </div>
  );
}
