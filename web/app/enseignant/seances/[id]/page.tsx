"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Maximize2, MapPin, Play, Square, Users, X, XCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Alerte, BadgeJustificatif, BadgePresence, BadgeSeance, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { Modal, ModalFooter } from "@/components/ui/Modal";
import { QRDynamique } from "@/components/seances/QRDynamique";
import { FenetreExport } from "@/components/restitution/FenetreExport";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import { useEnLigne } from "@/lib/client/reseau";
import { peutDemarrer, saisieOuverte } from "@/lib/client/seances";
import type { FeuilleAppel, LigneAppel, QRCourant, SeanceVue } from "@/lib/api-types";
import { formatDateLongue, formatHeure, formatHorodatage } from "@/lib/dates";

/**
 * Écran allumé tant que le QR est affiché : une tablette ou un ordinateur posé dans la salle se met sinon en
 * veille au bout de quelques minutes, et le QR disparaît en plein appel. Le navigateur relâche ce verrou dès que
 * l'onglet est masqué : on le redemande quand il redevient visible. Sans effet si le navigateur ne le permet pas.
 */
function useEcranAllume() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let verrou: WakeLockSentinel | null = null;
    let actif = true;
    const demander = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const obtenu = await navigator.wakeLock.request("screen");
        if (actif) verrou = obtenu;
        else void obtenu.release();
      } catch {
        // Refusé (économie d'énergie, page non visible) : l'écran suivra simplement ses réglages habituels.
      }
    };
    const surVisibilite = () => void demander();
    void demander();
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      actif = false;
      document.removeEventListener("visibilitychange", surVisibilite);
      void verrou?.release().catch(() => undefined);
    };
  }, []);
}

function ModeTablette({ qr, seance, onFermer }: { qr: QRCourant | null; seance: SeanceVue; onFermer: () => void }) {
  useEcranAllume();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", onKey);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
  }, [onFermer]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 bg-paper p-6">
      <button type="button" onClick={onFermer} aria-label="Quitter le mode tablette" className="absolute right-6 top-6 flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-ink-muted hover:text-ink">
        <X size={20} />
      </button>
      <div className="text-center">
        <p className="font-display text-3xl font-medium text-ink">
          {seance.ue.nom}
        </p>
        <p className="mt-1 text-ink-muted">
          {seance.classe.nom} · {seance.salle.nom} · jusqu&apos;à {seance.heureFin}
        </p>
      </div>
      <QRDynamique qr={qr} seanceId={seance.id} taille={Math.min(460, typeof window !== "undefined" ? window.innerHeight - 300 : 460)} />
      <p className="tabular text-2xl font-semibold text-ink">
        {qr?.nbPresents ?? 0} / {qr?.nbInscrits ?? 0} présents
      </p>
    </div>
  );
}

export default function PageSeance() {
  const { id } = useParams<{ id: string }>();
  const notifier = useToast();
  const { donnees: appel, erreur, recharger: rechargerAppel } = useDonnees<FeuilleAppel>(`seances/${id}/appel`);
  const seance = appel?.seance;
  const enCours = seance?.statut === "en_cours";
  const { donnees: qr, recharger: rechargerQR } = useDonnees<QRCourant>(enCours ? `seances/${id}/qr` : null, 2_000);
  const [tablette, setTablette] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [action, setAction] = useState<string | null>(null);
  const enLigne = useEnLigne();
  // Étudiants pour lesquels l'enseignant a coché « Sans téléphone » avant de les marquer présents (CU6).
  const [sansTelephone, setSansTelephone] = useState<Set<string>>(new Set());

  // Pendant la séance, la feuille d'appel se met à jour au fil des scans (4 s). Avant le démarrage, un
  // rythme plus lent (20 s) suffit — mais reste nécessaire : sans lui, le bouton « Démarrer » (gated par
  // `peutDemarrer`, qui dépend de l'heure actuelle) ne se réévalue jamais si l'onglet reste ouvert depuis
  // avant l'ouverture de la fenêtre des 30 minutes, tant que rien d'autre ne déclenche un rendu. Idem si la
  // Direction annule/reporte la séance entre-temps (CU12/13) : sans ce sondage, la page resterait figée sur
  // un état périmé jusqu'au rechargement manuel.
  useEffect(() => {
    if (seance?.statut !== "prevue" && !enCours) return;
    const intervalle = setInterval(() => void rechargerAppel(), enCours ? 4_000 : 20_000);
    return () => clearInterval(intervalle);
  }, [enCours, seance?.statut, rechargerAppel]);

  if (erreur) return <Alerte>{erreur}</Alerte>;
  if (!appel || !seance) return <Chargement />;

  const executer = async (cle: string, chemin: string, corps?: unknown, succes?: (r: unknown) => string) => {
    setAction(cle);
    try {
      const r = await api(chemin, { methode: "POST", corps });
      if (succes) notifier(succes(r));
      await rechargerAppel();
      await rechargerQR();
    } catch (e) {
      notifier(messageErreur(e), "danger");
    } finally {
      setAction(null);
    }
  };

  const basculerSansTelephone = (etudiantId: string) =>
    setSansTelephone((actuel) => {
      const suivant = new Set(actuel);
      if (!suivant.delete(etudiantId)) suivant.add(etudiantId);
      return suivant;
    });

  const marquer = (ligne: LigneAppel, statut: "present" | "absent") =>
    executer(
      `${ligne.etudiantId}-${statut}`,
      `seances/${id}/presences`,
      { etudiantId: ligne.etudiantId, statut, sansTelephone: statut === "present" && sansTelephone.has(ligne.etudiantId) },
      (r) => {
        const { parentsNotifies } = r as { parentsNotifies: number };
        return `${ligne.prenom} ${ligne.nom} marqué${statut === "present" ? " présent" : " absent"}${parentsNotifies ? " — parent notifié par SMS" : ""}.`;
      }
    );

  const ouverte = saisieOuverte(seance);
  const presents = appel.lignes.filter((l) => l.presence?.statut === "present").length;
  const nonPointes = appel.lignes.filter((l) => !l.presence);
  const absents = appel.lignes.filter((l) => l.presence && l.presence.statut !== "present").length;
  const tauxPresence = appel.lignes.length > 0 ? Math.round((presents / appel.lignes.length) * 100) : 0;
  const modifiable = (l: LigneAppel) => ouverte && !(l.presence?.statut === "present" && l.presence.modeValidation === "automatique") && l.presence?.statut !== "absent_justifie";

  return (
    <div>
      <Link href="/enseignant/seances" className="mb-4 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-2 text-xs font-medium text-ink-muted transition-colors hover:bg-paper hover:text-ink print:hidden">
        <ArrowLeft size={15} /> Mes séances
      </Link>
      <PageHeader
        titre={seance.ue.nom}
        cas={enCours ? "CU18 · CU6 · CU19" : seance.statut === "prevue" ? "CU23" : "CU6"}
        description={`${formatDateLongue(seance.date)}, ${seance.heureDebut}–${seance.heureFin}`}
        actions={
          <>
            {seance.statut === "prevue" && (
              <Bouton className="rounded-md" icone={<Play size={15} />} disabled={!peutDemarrer(seance)} chargement={action === "demarrer"} onClick={() => executer("demarrer", `seances/${id}/demarrage`, undefined, () => "Séance démarrée : le QR est actif.")}>
                Démarrer la séance
              </Bouton>
            )}
            {enCours && (
              <>
                <Bouton className="rounded-md" variante="secondaire" icone={<Maximize2 size={15} />} onClick={() => setTablette(true)}>
                  Mode tablette
                </Bouton>
                <Bouton className="rounded-md" variante="danger" icone={<Square size={14} />} onClick={() => setConfirmation(true)}>
                  Clôturer la séance
                </Bouton>
              </>
            )}
            {/* La feuille d'appel de CETTE séance seule (pendant le cours ou après). */}
            {(enCours || seance.statut === "effectuee") && (
              <FenetreExport
                libelle="Exporter la feuille d'appel"
                etats={[{ valeur: "presences", libelle: "Feuille d'appel", description: "Les étudiants de cette séance, avec leur statut et leur mode de pointage." }]}
                filtres={[]}
                fixes={{ seanceId: id }}
              />
            )}
          </>
        }
      />

      <Card className="mb-5 rounded-lg border border-border p-3 shadow-none" style={{ boxShadow: "none" }}>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center gap-2 rounded-md bg-paper/50 px-3 py-2">
            <BadgeSeance statut={seance.statut} />
            <span className="text-xs text-ink-muted">{formatDateLongue(seance.date)}</span>
          </div>
          <div className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-xs text-ink">
            <Users size={14} className="shrink-0 text-accent" /> {seance.classe.nom}
          </div>
          <div className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-xs text-ink">
            <MapPin size={14} className="shrink-0 text-accent" /> {seance.salle.nom}
          </div>
          <div className="rounded-md border border-line px-3 py-2 text-xs text-ink-muted">
            {seance.horodatageCloture
              ? `Clôturée ${formatHorodatage(seance.horodatageCloture)}`
              : seance.horodatageDemarrage
                ? `Démarrée ${formatHorodatage(seance.horodatageDemarrage)}`
                : `${seance.heureDebut}–${seance.heureFin}`}
          </div>
        </div>
      </Card>

      {seance.statut === "prevue" && !peutDemarrer(seance) && (
        <div className="mb-5">
          <Alerte ton="info">Le démarrage est possible le jour même, à partir de 30 minutes avant l&apos;heure de début.</Alerte>
        </div>
      )}
      {!enLigne && enCours && (
        <div className="mb-5">
          <Alerte ton="warning">Connexion perdue : le QR continue de tourner localement à partir du dernier secret reçu. Les présences scannées seront revalidées à la reconnexion.</Alerte>
        </div>
      )}
      {seance.clotureAutomatique && (
        <div className="mb-5">
          <Alerte ton="warning">
            Cette séance a été clôturée automatiquement à son heure de fin : les étudiants non pointés ont été comptés absents. Vous pouvez requalifier une absence
            en présence jusqu&apos;à 24 h après la clôture.
          </Alerte>
        </div>
      )}
      {seance.statut === "effectuee" && !seance.clotureAutomatique && ouverte && (
        <div className="mb-5">
          <Alerte ton="info">Séance clôturée. Vous pouvez encore corriger la feuille d&apos;appel pendant 24 h (saisie de secours).</Alerte>
        </div>
      )}

      <div className={`grid items-start gap-4 ${enCours ? "xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]" : ""}`}>
        {enCours && (
          <Card className="flex flex-col items-center gap-4 rounded-lg border border-border p-5 shadow-none" style={{ boxShadow: "none" }}>
            <div className="w-full text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Pointage en direct</p>
              <h2 className="mt-1 text-base font-semibold text-ink">QR de présence</h2>
            </div>
            <div className="rounded-md border border-line bg-white p-3">
              <QRDynamique qr={qr} seanceId={seance.id} taille={260} />
            </div>
            <p className="tabular text-xl font-semibold text-ink">
              {presents} / {appel.lignes.length} présents
            </p>
            <div className="w-full">
              <div className="mb-1 flex justify-between text-[11px] text-ink-muted">
                <span>Progression de l’appel</span><span className="tabular font-medium text-ink">{tauxPresence}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-paper">
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${tauxPresence}%` }} />
              </div>
            </div>
          </Card>
        )}

        <Card className="overflow-hidden rounded-lg border border-border p-0 shadow-none" style={{ boxShadow: "none" }}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper/50 px-4 py-4">
            <div>
              <h2 className="text-sm font-semibold text-ink">Feuille d&apos;appel</h2>
              <p className="mt-0.5 text-xs text-ink-muted">{appel.lignes.length} étudiants · suivi des présences et justificatifs</p>
            </div>
            {ouverte && nonPointes.length > 0 && enCours && <p className="text-xs text-ink-muted">Saisie de secours pour les étudiants qui n&apos;ont pas pu scanner.</p>}
          </div>
          <div className="grid grid-cols-3 gap-2 border-b border-line p-3">
            {[
              { label: "Présents", value: presents, className: "text-success" },
              { label: "Absents", value: absents, className: "text-danger" },
              { label: "Non pointés", value: nonPointes.length, className: "text-ink-muted" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-md border border-line bg-surface px-3 py-2">
                <p className="text-[10px] text-ink-muted">{stat.label}</p>
                <p className={`tabular mt-0.5 text-sm font-semibold ${stat.className}`}>{stat.value}</p>
              </div>
            ))}
          </div>
          <ul className="flex flex-col gap-2 p-3">
            {appel.lignes.map((l) => (
              <li key={l.etudiantId} className="grid gap-3 rounded-md border border-line p-3 sm:grid-cols-[minmax(160px,1fr)_minmax(160px,1fr)_auto] sm:items-center">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-paper text-[11px] font-semibold text-ink-muted">
                    {`${l.prenom.charAt(0)}${l.nom.charAt(0)}`.toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{l.nom} {l.prenom}</p>
                    <p className="truncate font-mono text-[10px] text-ink-muted">{l.matricule}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {l.presence ? (
                    <>
                      <BadgePresence statut={l.presence.statut} />
                      <span className="tabular text-[10px] text-ink-muted">
                        {l.presence.modeValidation === "automatique" ? (l.presence.statut === "present" ? "scan" : "constat") : "manuel"}
                        {l.presence.sansTelephone ? " · sans téléphone" : ""} · {formatHeure(l.presence.heureValidation)}
                      </span>
                      {l.presence.justificatif && <BadgeJustificatif statut={l.presence.justificatif} />}
                    </>
                  ) : (
                    <span className="rounded-sm border border-line bg-paper/60 px-2 py-1 text-[11px] text-ink-muted">Non pointé</span>
                  )}
                </div>
                {modifiable(l) && (
                  <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                    {l.presence?.statut !== "present" && (
                      <label className="mr-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-ink-muted">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 accent-[var(--color-accent)]"
                          checked={sansTelephone.has(l.etudiantId)}
                          onChange={() => basculerSansTelephone(l.etudiantId)}
                        />
                        Sans téléphone
                      </label>
                    )}
                    {l.presence?.statut !== "present" && (
                      <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<CheckCircle2 size={13} />} chargement={action === `${l.etudiantId}-present`} onClick={() => marquer(l, "present")}>
                        Présent
                      </Bouton>
                    )}
                    {l.presence?.statut !== "absent" && (
                      <Bouton className="rounded-md" taille="sm" variante="secondaire" icone={<XCircle size={13} />} chargement={action === `${l.etudiantId}-absent`} onClick={() => marquer(l, "absent")}>
                        Absent
                      </Bouton>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {tablette && seance && <ModeTablette qr={qr} seance={seance} onFermer={() => setTablette(false)} />}

      <Modal open={confirmation} onClose={() => setConfirmation(false)} title="Clôturer la séance ?" description={`${seance.ue.nom} · ${seance.classe.nom}`}>
        <p className="text-sm text-ink">
          Le QR cessera d&apos;être valide et les <strong>{nonPointes.length}</strong> étudiant{nonPointes.length > 1 ? "s" : ""} non pointé{nonPointes.length > 1 ? "s" : ""} seront
          enregistrés absents ; leurs parents seront notifiés par SMS.
        </p>
        <ModalFooter>
          <Bouton variante="secondaire" onClick={() => setConfirmation(false)}>
            Annuler
          </Bouton>
          <Bouton
            variante="danger"
            chargement={action === "cloture"}
            onClick={async () => {
              await executer("cloture", `seances/${id}/cloture`, undefined, (r) => {
                const { absencesCreees } = r as { absencesCreees: number };
                return `Séance clôturée : ${absencesCreees} absence${absencesCreees > 1 ? "s" : ""} enregistrée${absencesCreees > 1 ? "s" : ""}.`;
              });
              setConfirmation(false);
            }}
          >
            Clôturer
          </Bouton>
        </ModalFooter>
      </Modal>
    </div>
  );
}
