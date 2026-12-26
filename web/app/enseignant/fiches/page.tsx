"use client";

import { useRef, useState } from "react";
import { BookOpen, CheckCircle2, MessageSquareWarning, PenLine } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { BlocSignature } from "@/components/ui/BlocSignature";
import { PadSignature, type PadSignatureHandle } from "@/components/ui/PadSignature";
import { Alerte, BadgeSignature, Bouton, Chargement, EtatVide, Onglets, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, Modal, ModalFooter, inputClasses } from "@/components/ui/Modal";
import { FiltresEnseignement } from "@/components/suivi/FiltresEnseignement";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import { useFiltresEnseignement } from "@/lib/client/filtres-enseignement";
import type { FicheVue } from "@/lib/api-types";
import type { StatutSignature } from "@/lib/domain";
import { formatDateLongue } from "@/lib/dates";
import { erreurSignature } from "@/lib/signature";
import { texteLibre } from "@/lib/fiche";
import { ErreurChargement } from "@/components/ui/EcranErreur";

export default function PageFichesASigner() {
  const notifier = useToast();
  const [onglet, setOnglet] = useState<StatutSignature>("en_attente");
  const { donnees: toutes, erreur, nature, recharger } = useDonnees<FicheVue[]>("fiches?statut=toutes");
  // Un enseignant signe les fiches de plusieurs UE et classes : les mêmes filtres que sur toutes ses pages.
  const filtres = useFiltresEnseignement();
  const donnees = toutes?.filter((f) => (!filtres.ueId || f.seance.ue.id === filtres.ueId) && (!filtres.classeId || f.seance.classe.id === filtres.classeId)) ?? null;
  const [contestation, setContestation] = useState<FicheVue | null>(null);
  const [motif, setMotif] = useState("");
  const [action, setAction] = useState<string | null>(null);
  // CU3 : on signe comme sur papier, en traçant sa signature dans un cadre avant de valider.
  const [aSigner, setASigner] = useState<FicheVue | null>(null);
  const [traits, setTraits] = useState<number[][]>([]);
  const pad = useRef<PadSignatureHandle>(null);
  const fermerSignature = () => {
    setASigner(null);
    setTraits([]);
  };

  const decider = async (fiche: FicheVue, decision: "signer" | "contester") => {
    setAction(`${fiche.id}-${decision}`);
    try {
      if (decision === "signer") {
        await api(`fiches/${fiche.id}/signature`, { methode: "POST", corps: { traits } });
      } else {
        await api(`fiches/${fiche.id}/contestation`, { methode: "POST", corps: { motif } });
      }
      notifier(decision === "signer" ? "Fiche signée : elle alimente la progression et le cahier de texte." : "Fiche contestée : le délégué est invité à la corriger.");
      fermerSignature();
      setContestation(null);
      setMotif("");
      await recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setAction(null);
    }
  };

  const compte = (s: StatutSignature) => donnees?.filter((f) => f.statutSignature === s).length ?? 0;
  const liste = donnees?.filter((f) => f.statutSignature === onglet) ?? [];

  return (
    <div>
      <PageHeader
        titre="Fiches de cours"
        cas="CU3"
        description="Le délégué déclare le contenu réellement traité ; vous le signez, ou le contestez s'il est inexact. Seules les fiches signées font foi."
      />
      <div className="mb-3">
        <Onglets
          valeur={onglet}
          onChange={setOnglet}
          options={[
            { valeur: "en_attente", libelle: "À signer", compteur: compte("en_attente") },
            { valeur: "conteste", libelle: "Contestées", compteur: compte("conteste") },
            { valeur: "signe", libelle: "Signées", compteur: compte("signe") },
          ]}
        />
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        <FiltresEnseignement filtres={filtres} />
      </div>
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={toutes !== null} onReessayer={recharger} accueil="/enseignant" />
      {!donnees && <Chargement />}
      {donnees && liste.length === 0 && (
        <EtatVide
          icone={<PenLine size={20} />}
          titre={onglet === "en_attente" ? "Aucune fiche à signer" : "Aucune fiche dans cette catégorie"}
          texte={onglet === "en_attente" ? "Les fiches rédigées par les délégués après vos séances apparaîtront ici." : undefined}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        {liste.map((f) => (
          <Card key={f.id} className="flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">
                  {f.seance.ue.nom}
                </p>
                <p className="text-sm text-ink-muted">
                  {formatDateLongue(f.seance.date)}, {f.seance.heureDebut}–{f.seance.heureFin} · {f.seance.classe.nom}
                </p>
              </div>
              <BadgeSignature statut={f.statutSignature} />
            </div>
            <div className="rounded-2xl bg-paper px-4 py-3">
              <p className="mb-2 flex flex-wrap gap-1.5">
                {f.contenus.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-ink">
                    <BookOpen size={12} className="text-accent" /> {c.titre}
                  </span>
                ))}
              </p>
              <p className="whitespace-pre-line text-sm text-ink">{f.texteLibre ?? texteLibre(f.contenuTraite)}</p>
              {f.remarques && <p className="mt-2 text-xs text-ink-muted">Remarques : {f.remarques}</p>}
            </div>
            <p className="text-xs text-ink-muted">
              Rédigée par {f.redacteur.nom} (délégué) le {f.dateSaisie}
              {f.dateSignature && ` · signée le ${f.dateSignature}`}
            </p>
            {f.motifContestation && <Alerte ton="warning">Motif de contestation : {f.motifContestation}</Alerte>}
            {f.statutSignature === "signe" && f.signature && <BlocSignature signature={f.signature} nom={f.signataire.nom} date={f.dateSignature} reference={f.referenceSignature} />}
            {f.statutSignature === "en_attente" && (
              <div className="flex flex-wrap gap-2">
                <Bouton icone={<PenLine size={15} />} onClick={() => setASigner(f)}>
                  Signer
                </Bouton>
                {(f.soumissionsRestantes ?? 1) > 0 ? (
                  <Bouton variante="secondaire" icone={<MessageSquareWarning size={15} />} onClick={() => setContestation(f)}>
                    Contester
                  </Bouton>
                ) : (
                  <p className="self-center text-xs text-ink-muted">Fiche déjà soumise 3 fois : elle ne peut plus être contestée.</p>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>

      <Modal
        open={aSigner !== null}
        onClose={fermerSignature}
        title="Signer la fiche de cours"
        description={aSigner ? `${aSigner.seance.ue.nom} · ${aSigner.seance.classe.nom} · ${formatDateLongue(aSigner.seance.date)}` : undefined}
      >
        {aSigner && (
          <div className="flex flex-col gap-3">
            <p className="whitespace-pre-line rounded-2xl bg-paper px-4 py-3 text-sm text-ink">{aSigner.contenuTraite}</p>
            <p className="text-xs text-ink-muted">En signant, vous validez le contenu déclaré par le délégué. Signez comme au bas d&apos;une page.</p>
            <PadSignature ref={pad} onChange={setTraits} />
            {traits.length > 0 && erreurSignature({ traits }) && <p className="text-xs text-warning">{erreurSignature({ traits })}</p>}
          </div>
        )}
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => pad.current?.effacer()} disabled={traits.length === 0}>
            Effacer
          </Bouton>
          <Bouton icone={<CheckCircle2 size={15} />} disabled={erreurSignature({ traits }) !== null} chargement={action === `${aSigner?.id}-signer`} onClick={() => aSigner && decider(aSigner, "signer")}>
            Signer la fiche
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={contestation !== null} onClose={() => setContestation(null)} title="Contester la fiche" description={contestation ? `${contestation.seance.ue.nom} du ${contestation.seance.date}` : undefined}>
        <FormField label="Ce qui est inexact (transmis au délégué)">
          <textarea maxLength={1000} className={`${inputClasses} min-h-28`} value={motif} onChange={(e) => setMotif(e.target.value)} />
        </FormField>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setContestation(null)}>
            Annuler
          </Bouton>
          <Bouton variante="danger" disabled={!motif.trim()} chargement={action === `${contestation?.id}-contester`} onClick={() => contestation && decider(contestation, "contester")}>
            Contester
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
