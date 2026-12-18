"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { RotateCcw, Save } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Alerte, Bouton, Chargement, PageHeader, useToast } from "@/components/ui/Kit";
import { FormField, inputClasses } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { ErreurChargement } from "@/components/ui/EcranErreur";
import { api, messageErreur, useDonnees } from "@/lib/client/api";
import type { ParametreVue, ParametresVue } from "@/lib/api-types";
import { formatHorodatage } from "@/lib/dates";

/** La carte (Leaflet) n'existe que dans le navigateur : pas de rendu côté serveur. */
const CarteCampus = dynamic(() => import("@/components/admin/CarteCampus"), {
  ssr: false,
  loading: () => <div className="h-72 animate-pulse rounded-xl border border-line bg-paper sm:h-80" />,
});

type Cle = ParametreVue["cle"];
type Saisie = Record<Cle, string>;

const versSaisie = (p: ParametresVue): Saisie =>
  Object.fromEntries(p.parametres.map((x) => [x.cle, x.valeur === null ? "" : String(x.valeur)])) as Saisie;

/** Valeur envoyée à l'API : nombre pour les coordonnées, le rayon et la tolérance du GPS, texte sinon. */
const versApi = (cle: Cle, v: string): string | number | null => {
  if (v.trim() === "") return null;
  return cle === "campus_lat" || cle === "campus_lng" || cle === "campus_rayon" || cle === "campus_precision" ? Number(v) : v.trim();
};

/**
 * CU45 - Réglages de la plateforme (RG42). Une valeur saisie ici remplace celle de la configuration du serveur,
 * sans redéploiement ; « Valeur du serveur » l'efface. Les secrets (clé de chiffrement, jetons SMS) n'y sont pas.
 */
export default function PageParametres() {
  const notifier = useToast();
  const { donnees, erreur, nature, recharger, setDonnees } = useDonnees<ParametresVue>("administration/parametres");
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  const [erreurForm, setErreurForm] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [recentrage, setRecentrage] = useState(0);

  // Nouvelles valeurs reçues du serveur (chargement, enregistrement) : le formulaire repart de celles-ci.
  const [valeursRecues, setValeursRecues] = useState<ParametresVue | null>(null);
  if (donnees !== valeursRecues) {
    setValeursRecues(donnees);
    setSaisie(donnees ? versSaisie(donnees) : null);
  }

  const choisirSurCarte = useCallback((lat: string, lng: string) => setSaisie((s) => (s ? { ...s, campus_lat: lat, campus_lng: lng } : s)), []);

  const parametre = (cle: Cle) => donnees?.parametres.find((p) => p.cle === cle);
  const modifies = donnees && saisie ? (Object.keys(saisie) as Cle[]).filter((cle) => saisie[cle] !== versSaisie(donnees)[cle]) : [];

  const enregistrer = async (corps: Partial<Record<Cle, string | number | null>>, succes: string) => {
    setErreurForm(null);
    setEnCours(true);
    try {
      // La réponse contient les valeurs enregistrées : pas de second chargement qui pourrait arriver en retard.
      setDonnees(await api<ParametresVue>("administration/parametres", { methode: "PATCH", corps }));
      notifier(succes);
      setRecentrage((n) => n + 1);
    } catch (e) {
      setErreurForm(messageErreur(e));
    } finally {
      setEnCours(false);
    }
  };

  const champ = (cle: Cle, controle: React.ReactNode, aide?: string) => {
    const p = parametre(cle);
    return (
      <div className="flex flex-col gap-1.5">
        <FormField label={p?.libelle ?? cle}>{controle}</FormField>
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          {p?.source === "plateforme" ? (
            <>
              <Badge tone="accent">Saisi ici</Badge>
              <span>
                par {p.modifiePar ?? "?"}, le {formatHorodatage(p.modifieLe)}
              </span>
              <button type="button" className="inline-flex items-center gap-1 text-accent hover:underline" disabled={enCours} onClick={() => enregistrer({ [cle]: null }, "Valeur du serveur rétablie.")}>
                <RotateCcw size={12} /> Valeur du serveur
              </button>
            </>
          ) : (
            <Badge tone="neutral">Configuration du serveur</Badge>
          )}
          {aide && <span className="basis-full">{aide}</span>}
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        titre="Paramètres de la plateforme"
        cas="CU45"
        description="Une valeur saisie ici remplace celle de la configuration du serveur, sans redéploiement. Chaque changement est inscrit au journal."
      />
      <ErreurChargement erreur={erreur} nature={nature} aDesDonnees={donnees !== null} onReessayer={recharger} accueil="/administration" />
      {!donnees && !erreur && <Chargement />}
      {donnees && saisie && (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="space-y-5 lg:col-span-2">
            <div>
              <h2 className="text-base font-semibold text-ink">Pointage</h2>
              <p className="text-sm text-ink-muted">Le scan du QR n&apos;est accepté que dans ce rayon autour du campus.</p>
            </div>
            {erreurForm && <Alerte>{erreurForm}</Alerte>}
            <div className="grid gap-5 sm:grid-cols-2">
              {champ(
                "geofence",
                <Select
                  value={saisie.geofence}
                  onChange={(v) => setSaisie({ ...saisie, geofence: v })}
                  options={[
                    { value: "on", label: "Activé" },
                    { value: "off", label: "Désactivé (tout scan accepté)" },
                  ]}
                />,
              )}
              {champ("campus_rayon", <input className={inputClasses} inputMode="numeric" value={saisie.campus_rayon} onChange={(e) => setSaisie({ ...saisie, campus_rayon: e.target.value })} />, "De 10 à 5 000 mètres.")}
              {champ("campus_lat", <input className={inputClasses} inputMode="decimal" value={saisie.campus_lat} onChange={(e) => setSaisie({ ...saisie, campus_lat: e.target.value })} placeholder="-4.2634" />)}
              {champ("campus_lng", <input className={inputClasses} inputMode="decimal" value={saisie.campus_lng} onChange={(e) => setSaisie({ ...saisie, campus_lng: e.target.value })} placeholder="15.2429" />)}
              {champ(
                "campus_precision",
                <input className={inputClasses} inputMode="numeric" value={saisie.campus_precision} onChange={(e) => setSaisie({ ...saisie, campus_precision: e.target.value })} />,
                "De 0 à 100 mètres. Le téléphone annonce la précision de sa position ; le serveur en pardonne au plus cette valeur. Plus elle est basse, plus le contrôle est strict.",
              )}
            </div>
            {Number(saisie.campus_rayon) > 5000 && (
              <Alerte ton="warning">Avec un rayon de {Number(saisie.campus_rayon).toLocaleString("fr-FR")} m, presque tout scan est accepté : le contrôle de la position ne protège plus le pointage. Ramenez-le au périmètre réel du campus (5 000 m au plus).</Alerte>
            )}
            {Number(saisie.campus_rayon) > 0 && Number(saisie.campus_rayon) < 50 && (
              <Alerte ton="info">
                Rayon très serré ({saisie.campus_rayon} m) : il ne couvre que le bâtiment. Le serveur tolère {saisie.campus_precision || 0} m d&apos;imprécision du GPS : faites un essai de scan sur place avant
                la mise en service.
              </Alerte>
            )}
            <CarteCampus lat={saisie.campus_lat} lng={saisie.campus_lng} rayon={saisie.campus_rayon} onChoisir={choisirSurCarte} recentrage={recentrage} />
            <div className="border-t border-line pt-5">
              <h2 className="mb-3 text-base font-semibold text-ink">SMS</h2>
              {champ("sms_expediteur", <input className={inputClasses} value={saisie.sms_expediteur} maxLength={15} onChange={(e) => setSaisie({ ...saisie, sms_expediteur: e.target.value })} placeholder="CFI-CIRAS" />, "11 caractères au plus (lettres, chiffres, espace, point, tiret), ou un numéro de téléphone.")}
            </div>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Bouton variante="secondaire" disabled={modifies.length === 0 || enCours} onClick={() => setSaisie(versSaisie(donnees))}>
                Annuler
              </Bouton>
              <Bouton
                icone={<Save size={14} />}
                chargement={enCours}
                disabled={modifies.length === 0}
                onClick={() => enregistrer(Object.fromEntries(modifies.map((cle) => [cle, versApi(cle, saisie[cle])])), "Paramètres enregistrés.")}
              >
                Enregistrer
              </Bouton>
            </div>
          </Card>
          <Card className="space-y-3 self-start">
            <h2 className="text-base font-semibold text-ink">Non modifiable ici</h2>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-ink-muted">Fuseau horaire</dt>
                <dd className="font-medium text-ink">{donnees.lectureSeule.fuseau}</dd>
              </div>
              <div>
                <dt className="text-ink-muted">Fournisseur des SMS</dt>
                <dd className="font-medium text-ink">{donnees.lectureSeule.fournisseurSms ?? "Aucun (SMS simulés)"}</dd>
              </div>
            </dl>
            <p className="text-xs text-ink-muted">Le fuseau demande un redémarrage du serveur ; la clé de chiffrement et les accès du fournisseur de SMS sont des secrets qui ne quittent jamais la configuration du serveur.</p>
          </Card>
        </div>
      )}
    </div>
  );
}
