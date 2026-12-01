"use client";

import { useRef, useState } from "react";
import { BookOpen, CalendarDays, CheckCircle2, Clock3, MessageSquareWarning, PenLine } from "lucide-react";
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

export default function PageFichesASigner() {
  const notifier = useToast();
  const [onglet, setOnglet] = useState<StatutSignature>("en_attente");
  const { donnees: toutes, erreur, recharger } = useDonnees<FicheVue[]>("fiches?statut=toutes");
  // Un enseignant signe les fiches de plusieurs UE et classes : les mêmes filtres que sur toutes ses pages.
  const filtres = useFiltresEnseignement();
  const donnees = toutes?.filter((f) => (!filtres.ueId || f.seance.ue.id === filtres.ueId) && (!filtres.classeId || f.seance.classe.id === filtres.classeId)) ?? null;
  const [contestation, setContestation] = useState<FicheVue | null>(null);
  const [motif, setMotif] = useState("");
  const [action, setAction] = useState<string | null>(null);
  // CU7 : on signe comme sur papier, en traçant sa signature dans un cadre avant de valider.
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
        cas="CU7"
        description="Le délégué déclare le contenu réellement traité ; vous le signez, ou le contestez s'il est inexact. Seules les fiches signées font foi."
      />
      {donnees && (
        <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { label: "À traiter", valeur: compte("en_attente"), style: "text-warning" },
            { label: "Contestées", valeur: compte("conteste"), style: "text-danger" },
            { label: "Signées", valeur: compte("signe"), style: "text-success" },
          ].map((stat) => (
            <Card key={stat.label} className="rounded-lg border border-border p-3 shadow-none sm:px-4" style={{ boxShadow: "none" }}>
              <p className="text-[10px] font-medium text-ink-muted sm:text-xs">{stat.label}</p>
              <p className={`tabular mt-1 text-lg font-semibold ${stat.style}`}>{stat.valeur}</p>
            </Card>
          ))}
        </div>
      )}
      <div className="mb-3 rounded-lg border border-border bg-surface p-2">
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
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Filtrer</span>
        <FiltresEnseignement filtres={filtres} />
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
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
          <Card key={f.id} className="flex flex-col gap-3 rounded-lg border border-border p-4 shadow-none" style={{ boxShadow: "none" }}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                  <BookOpen size={18} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{f.seance.ue.nom}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{formatDateLongue(f.seance.date)}</span>
                    <span className="inline-flex items-center gap-1"><Clock3 size={12} />{f.seance.heureDebut}–{f.seance.heureFin}</span>
                    <span>{f.seance.classe.nom}</span>
                  </p>
                </div>
              </div>
              <span className="shrink-0"><BadgeSignature statut={f.statutSignature} /></span>
            </div>
            <div className="rounded-md border border-line bg-paper/50 p-3">
              {f.chapitres.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                {f.chapitres.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-1 rounded-sm border border-line bg-surface px-2 py-1 text-[10px] font-medium text-ink">
                    {c.titre}
                  </span>
                ))}
                </div>
              )}
              <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{f.contenuTraite}</p>
              {f.remarques && <p className="mt-2 border-t border-line pt-2 text-xs text-ink-muted"><span className="font-medium text-ink">Remarques :</span> {f.remarques}</p>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-ink-muted">
              <span>Rédigée par <strong className="font-medium text-ink">{f.redacteur.nom}</strong> · {f.dateSaisie}</span>
              {f.dateSignature && <span>Signée le {f.dateSignature}</span>}
            </div>
            {f.motifContestation && <Alerte ton="warning">Motif de contestation : {f.motifContestation}</Alerte>}
            {f.statutSignature === "signe" && f.signature && <BlocSignature signature={f.signature} nom={f.signataire.nom} date={f.dateSignature} reference={f.referenceSignature} />}
            {f.statutSignature === "en_attente" && (
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <Bouton className="cursor-pointer rounded-md" icone={<PenLine size={15} />} onClick={() => setASigner(f)}>
                  Signer
                </Bouton>
                <Bouton className="cursor-pointer rounded-md" variante="secondaire" icone={<MessageSquareWarning size={15} />} onClick={() => setContestation(f)}>
                  Contester
                </Bouton>
              </div>
            )}
          </Card>
        ))}
      </div>

      <Modal
        open={aSigner !== null}
        onClose={fermerSignature}
        title="Signer la fiche de cours"
        variant="flat"
        description={aSigner ? `${aSigner.seance.ue.nom} · ${aSigner.seance.classe.nom} · ${formatDateLongue(aSigner.seance.date)}` : undefined}
      >
        {aSigner && (
          <div className="flex flex-col gap-3">
            <p className="rounded-md border border-line bg-paper px-4 py-3 text-sm text-ink">{aSigner.contenuTraite}</p>
            <p className="text-xs text-ink-muted">En signant, vous validez le contenu déclaré par le délégué. Signez comme au bas d&apos;une page.</p>
            <PadSignature ref={pad} onChange={setTraits} />
            {traits.length > 0 && erreurSignature({ traits }) && <p className="text-xs text-warning">{erreurSignature({ traits })}</p>}
          </div>
        )}
        <ModalFooter>
          <Bouton className="cursor-pointer rounded-md" variante="secondaire" onClick={() => pad.current?.effacer()} disabled={traits.length === 0}>
            Effacer
          </Bouton>
          <Bouton className="cursor-pointer rounded-md" icone={<CheckCircle2 size={15} />} disabled={erreurSignature({ traits }) !== null} chargement={action === `${aSigner?.id}-signer`} onClick={() => aSigner && decider(aSigner, "signer")}>
            Signer la fiche
          </Bouton>
        </ModalFooter>
      </Modal>

      <Modal open={contestation !== null} onClose={() => setContestation(null)} title="Contester la fiche" variant="flat" description={contestation ? `${contestation.seance.ue.nom} du ${contestation.seance.date}` : undefined}>
        <FormField label="Ce qui est inexact (transmis au délégué)">
          <textarea className={`${inputClasses} min-h-28`} value={motif} onChange={(e) => setMotif(e.target.value)} />
        </FormField>
        <ModalFooter>
          <Bouton className="cursor-pointer rounded-md" variante="secondaire" onClick={() => setContestation(null)}>
            Annuler
          </Bouton>
          <Bouton className="cursor-pointer rounded-md" variante="danger" disabled={!motif.trim()} chargement={action === `${contestation?.id}-contester`} onClick={() => contestation && decider(contestation, "contester")}>
            Contester
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
