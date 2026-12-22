"use client";

import { useRef, useState, type ReactNode } from "react";
import { Camera, Cake, CalendarCheck, GraduationCap, Phone, Smartphone, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { BadgeCompte, Bouton, useToast } from "@/components/ui/Kit";
import { api, messageErreur, urlApi } from "@/lib/client/api";
import type { DossierEtudiant } from "@/lib/api-types";
import { LIBELLE_INSCRIPTION, LIBELLE_ROLE_BUREAU } from "@/lib/domain";
import { formatDateComplete, formatHorodatage } from "@/lib/dates";

/** Plus grand côté de la photo envoyée : nette sur la fiche, quelques dizaines de Ko seulement. */
const COTE_PHOTO = 600;

/** Réduit l'image choisie et la réencode en JPEG avant l'envoi (les photos de téléphone dépassent souvent 3 Mo). */
async function preparerPhoto(fichier: File): Promise<Blob> {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, COTE_PHOTO / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
  return new Promise((resolve, reject) => toile.toBlob((b) => (b ? resolve(b) : reject(new Error("Image illisible."))), "image/jpeg", 0.86));
}

function age(dateNaissance: string): number {
  const [a, m, j] = dateNaissance.split("-").map(Number);
  const aujourdhui = new Date();
  let ans = aujourdhui.getFullYear() - a;
  if (aujourdhui.getMonth() + 1 < m || (aujourdhui.getMonth() + 1 === m && aujourdhui.getDate() < j)) ans--;
  return ans;
}

function Info({ icone, libelle, children }: { icone: ReactNode; libelle: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">{icone}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{libelle}</p>
        <div className="text-sm font-medium text-ink">{children}</div>
      </div>
    </div>
  );
}

/**
 * En-tête de la fiche étudiant (Scolarité), à la manière des fiches élèves des plateformes de vie scolaire : photo
 * d'identité, étiquettes d'état, puis état civil et scolarité de l'année. La photo est déposée par la Scolarité
 * seule ; sans photo, les initiales en tiennent lieu.
 */
export function EnteteFicheEtudiant({ dossier, recharger, cas, actions }: { dossier: DossierEtudiant; recharger: () => void; cas: string; actions?: ReactNode }) {
  const notifier = useToast();
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [version, setVersion] = useState(0);
  const [photoIllisible, setPhotoIllisible] = useState(false);
  const initiales = `${dossier.prenom.charAt(0)}${dossier.nom.charAt(0)}`.toUpperCase();
  const anneeCourante = dossier.inscriptions[0]?.annee;
  const mandat = dossier.mandats.find((m) => m.annee === anneeCourante);
  const afficherPhoto = dossier.aPhoto && !photoIllisible;

  const deposer = async (fichier: File | undefined) => {
    if (!fichier) return;
    setEnvoi(true);
    try {
      const formulaire = new FormData();
      formulaire.append("photo", await preparerPhoto(fichier), "photo.jpg");
      await api(`etudiants/${dossier.id}/photo`, { methode: "POST", formulaire });
      setPhotoIllisible(false);
      setVersion((v) => v + 1);
      notifier("Photo enregistrée.");
      recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnvoi(false);
      if (champ.current) champ.current.value = "";
    }
  };

  const retirer = async () => {
    setEnvoi(true);
    try {
      await api(`etudiants/${dossier.id}/photo`, { methode: "DELETE" });
      notifier("Photo retirée.");
      recharger();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <section className="card-elevated page-enter mb-6 overflow-hidden rounded-[22px] bg-surface">
      {/* Bandeau d'en-tête : aplat vert pâle sur lequel la photo vient se poser. */}
      <div className="h-20 bg-accent-soft" />
      <div className="flex flex-col gap-6 px-6 pb-6 lg:flex-row lg:items-start">
        <div className="-mt-14 flex shrink-0 flex-col items-center gap-2 lg:items-start">
          <div className="relative h-36 w-32 overflow-hidden rounded-[20px] border-4 border-surface bg-accent text-white shadow-[0_10px_24px_rgb(0_0_0/0.12)]">
            {afficherPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={version}
                src={`${urlApi(`etudiants/${dossier.id}/photo`)}?v=${version}`}
                alt={`Photo d'identité de ${dossier.prenom} ${dossier.nom}`}
                className="h-full w-full object-cover"
                onError={() => setPhotoIllisible(true)}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center font-display text-4xl font-bold">{initiales}</span>
            )}
          </div>
          <input ref={champ} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void deposer(e.target.files?.[0])} />
          <div className="flex gap-1">
            <Bouton taille="sm" variante="secondaire" chargement={envoi} icone={<Camera size={13} />} onClick={() => champ.current?.click()}>
              {dossier.aPhoto ? "Changer" : "Ajouter une photo"}
            </Bouton>
            {dossier.aPhoto && (
              <Bouton taille="sm" variante="fantome" icone={<Trash2 size={13} />} aria-label="Retirer la photo" onClick={() => void retirer()} disabled={envoi} />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 pt-1 lg:pt-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                  {dossier.prenom} {dossier.nom}
                </h1>
                {cas && (
                  <span className="rounded-md bg-ink/[0.05] px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-ink-muted" title="Cas d'utilisation réalisé">
                    {cas}
                  </span>
                )}
              </div>
              <p className="mt-0.5 font-mono text-sm text-ink-muted">{dossier.matricule}</p>
              {/* Étiquettes d'état, lisibles d'un coup d'œil */}
              <div className="mt-3 flex flex-wrap gap-2">
                <BadgeCompte statut={dossier.statutCompte} />
                {dossier.inscription && <Badge tone="accent">{dossier.inscription.classe}</Badge>}
                {mandat && <Badge tone="info">{LIBELLE_ROLE_BUREAU[mandat.role]}</Badge>}
                {dossier.appareilAssocie ? <Badge tone="success">Téléphone lié</Badge> : <Badge>Aucun téléphone lié</Badge>}
                {!dossier.contact && <Badge tone="warning">Numéro à compléter</Badge>}
              </div>
            </div>
            {actions && <div className="print:hidden">{actions}</div>}
          </div>

          <div className="mt-6 grid gap-6 border-t border-line pt-5 md:grid-cols-2">
            <div className="flex flex-col gap-4">
              <p className="titre-section">État civil</p>
              <Info icone={<Cake size={15} />} libelle="Né(e) le">
                {dossier.dateNaissance ? (
                  <>
                    {formatDateComplete(dossier.dateNaissance)} <span className="font-normal text-ink-muted">· {age(dossier.dateNaissance)} ans</span>
                  </>
                ) : (
                  <span className="font-normal text-warning">À compléter</span>
                )}
              </Info>
              <Info icone={<Phone size={15} />} libelle="Téléphone">
                {dossier.contact ?? <span className="font-normal text-ink-muted">Non renseigné</span>}
              </Info>
              <Info icone={<Users size={15} />} libelle="Parents">
                {dossier.parents.length ? dossier.parents.map((p) => `${p.prenom} ${p.nom} (${p.lienFiliation})`).join(", ") : <span className="font-normal text-ink-muted">Aucun parent rattaché</span>}
              </Info>
            </div>
            <div className="flex flex-col gap-4">
              <p className="titre-section">Scolarité de l&apos;année</p>
              <Info icone={<GraduationCap size={15} />} libelle="Classe">
                {dossier.inscription ? (
                  <>
                    {dossier.inscription.classe} <span className="font-normal text-ink-muted">· {LIBELLE_INSCRIPTION[dossier.inscription.statut]}</span>
                  </>
                ) : (
                  <span className="font-normal text-ink-muted">Sans inscription</span>
                )}
              </Info>
              <Info icone={<CalendarCheck size={15} />} libelle="Inscrit le">
                {dossier.inscription ? formatDateComplete(dossier.inscription.dateInscription) : "-"}
              </Info>
              <Info icone={<Smartphone size={15} />} libelle="Dernière connexion">
                {dossier.dernierAcces ? formatHorodatage(dossier.dernierAcces) : <span className="font-normal text-ink-muted">Jamais connecté</span>}
              </Info>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
