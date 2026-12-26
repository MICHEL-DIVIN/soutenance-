"use client";

import { useEffect, useMemo, useState } from "react";
import { FilePenLine, Send } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeSignature, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { FicheVue, SeanceVue } from "@/lib/api-types";
import type { ContenuNotionnel } from "@/lib/domain";
import { formatDateLongue } from "@/lib/dates";
import { texteLibre } from "@/lib/fiche";
import { decoupes, enArbre } from "@/lib/contenus-arbre";
import { ErreurChargement } from "@/components/ui/EcranErreur";

type Onglet = "a_rediger" | "conteste" | "en_attente" | "signe";

/** Contenus notionnels de l'ECUE, dans l'ordre du programme, à cocher. Un contenu découpé en sous-contenus est un
 * intitulé de groupe : on coche ses sous-contenus, il est traité quand tous le sont. */
function SelecteurContenus({ contenus, selection, onChange }: { contenus: ContenuNotionnel[]; selection: string[]; onChange: (ids: string[]) => void }) {
  const basculer = (id: string) => onChange(selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]);
  const groupes = decoupes(contenus);
  return (
    <div className="max-h-64 overflow-y-auto rounded-xl border border-border p-1">
      {enArbre(contenus).map((c) =>
        groupes.has(c.id) ? (
          <p key={c.id} className="px-3 pb-1 pt-2.5 text-xs font-semibold uppercase tracking-wide text-ink-muted" style={{ paddingLeft: `${0.75 + c.niveau * 1.25}rem` }}>
            {c.numero}. {c.titre}
          </p>
        ) : (
          <label key={c.id} className="flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2 text-sm hover:bg-paper" style={{ paddingLeft: `${0.75 + c.niveau * 1.25}rem` }}>
            <input type="checkbox" className="mt-0.5 accent-[var(--color-accent)]" checked={selection.includes(c.id)} onChange={() => basculer(c.id)} />
            <span>
              <span className="font-medium text-ink">{c.titre}</span>
              {c.objectifPedagogique && <span className="block text-xs text-ink-muted">{c.objectifPedagogique}</span>}
            </span>
          </label>
        ),
      )}
    </div>
  );
}

function ModalFiche({ seance, onFermer, onSoumise }: { seance: SeanceVue | null; onFermer: () => void; onSoumise: () => void }) {
  const notifier = useToast();
  const { donnees: contenusEcue } = useDonnees<ContenuNotionnel[]>(seance ? `contenus?ecueId=${encodeURIComponent(seance.ue.id)}` : null);
  const { donnees: existante } = useDonnees<FicheVue | null>(seance?.fiche ? `seances/${seance.id}/fiche` : null);
  const [contenu, setContenu] = useState("");
  const [remarques, setRemarques] = useState("");
  const [contenuIds, setContenuIds] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    // Le contenu traité enregistré commence par les lignes « • titre » des contenus cochés : seul le texte libre
    // revient dans la zone de saisie, les contenus reviennent cochés.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setContenu(existante ? (existante.texteLibre ?? texteLibre(existante.contenuTraite)) : "");
    setRemarques(existante?.remarques ?? "");
    setContenuIds(existante ? (existante.contenuIds ?? existante.contenus.map((c) => c.id)) : []);
    setErreur(null);
  }, [existante, seance?.id]);

  const contenus = contenusEcue ?? [];

  const soumettre = async () => {
    if (!seance) return;
    setErreur(null);
    setEnCours(true);
    try {
      // Un contenu découpé ne se coche pas (le serveur le refuse) : seuls ses sous-contenus partent.
      const groupes = decoupes(contenus);
      await api(`seances/${seance.id}/fiche`, { methode: "POST", corps: { contenuTraite: contenu, remarques, contenuIds: contenuIds.filter((id) => !groupes.has(id)) } });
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
        <FormField label="Contenus notionnels traités">
          <p className="mb-2 text-xs text-ink-muted">Les contenus cochés comptent dans l&apos;avancement du programme, une fois la fiche signée.</p>
          {contenus.length ? (
            <SelecteurContenus contenus={contenus} selection={contenuIds} onChange={setContenuIds} />
          ) : (
            <p className="text-sm text-ink-muted">Aucun contenu notionnel n&apos;est encore défini pour cet ECUE : décrivez simplement le contenu ci-dessous.</p>
          )}
        </FormField>
        <FormField label={contenuIds.length ? "Précisions (facultatif)" : "Contenu réellement traité"}>
          <textarea maxLength={4000} className={`${inputClasses} min-h-24`} value={contenu} onChange={(e) => setContenu(e.target.value)} placeholder="Exercices, travaux demandés, notions abordées hors programme…" />
        </FormField>
        <FormField label="Remarques (facultatif)">
          <input maxLength={1000} className={inputClasses} value={remarques} onChange={(e) => setRemarques(e.target.value)} placeholder="Ex. vidéoprojecteur en panne" />
        </FormField>
      </div>
      <ModalFooter>
        <Bouton variante="secondaire" onClick={onFermer}>
          Annuler
        </Bouton>
        <Bouton icone={<Send size={15} />} chargement={enCours} disabled={!contenu.trim() && contenuIds.length === 0} onClick={soumettre}>
          Soumettre à la signature
        </Bouton>
      </ModalFooter>
    </Modal>
  );
}

/** CU2 - Rédiger et soumettre une fiche de cours (délégué, sans pouvoir sur les présences). */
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
        cas="CU2"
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
