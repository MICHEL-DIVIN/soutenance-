"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, SendHorizontal, Sparkles, X } from "lucide-react";
import { createPortal } from "react-dom";
import { useSidebar } from "@/components/layout/SidebarContext";
import { Bouton } from "@/components/ui/Kit";
import { api, messageErreur } from "@/lib/client/api";

type Reponse = { paragraphes: string[]; suggestions: string[] };
type Message = { id: number; auteur: "vous" | "assistant"; paragraphes: string[]; suggestions?: string[]; heure: string };

const heureCourante = () => new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const EVENEMENT = "eduka:assistant";

/** Ouvre l'assistant de la page avec une question déjà posée (bouton d'une classe, d'un ECUE, du détail d'un cours). */
export function demanderAssistant(question: string) {
  window.dispatchEvent(new CustomEvent<string>(EVENEMENT, { detail: question }));
}

/** Petit bouton « assistant » à placer sur une classe ou un ECUE : il ouvre le panneau avec la question donnée. */
export function BoutonAssistant({ question, libelle = "Demander à l'assistant", compact = false, avant }: { question: string; libelle?: string; compact?: boolean; /** Appelé avant d'ouvrir le panneau (fermer la fenêtre qui porte le bouton). */ avant?: () => void }) {
  return (
    <button
      type="button"
      title={libelle}
      aria-label={`${libelle} : ${question}`}
      onClick={(e) => {
        e.stopPropagation();
        avant?.();
        demanderAssistant(question);
      }}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent/25 bg-surface text-xs font-medium text-accent transition hover:bg-accent-soft/60 ${compact ? "h-7 w-7 justify-center" : "h-8 px-3"}`}
    >
      <Sparkles size={13} />
      {!compact && <span className="hidden sm:inline">{libelle}</span>}
    </button>
  );
}

/**
 * CU25 - Interroger l'assistant sur l'avancement d'un cours. Un bouton ouvre un panneau de conversation : la
 * question part au serveur, qui repère le cours et la classe visés et répond avec les chiffres de l'avancement
 * (fiches signées, heures, séances prévues). Aucun service extérieur n'est appelé.
 */
export function AssistantAvancement() {
  const [ouvert, setOuvert] = useState(false);
  const { reserverPanneau } = useSidebar();

  // Grand écran : la page se resserre à gauche du panneau ; elle reprend sa place à la fermeture ou en quittant la page.
  useEffect(() => {
    if (!ouvert) return;
    reserverPanneau(true);
    return () => reserverPanneau(false);
  }, [ouvert, reserverPanneau]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [saisie, setSaisie] = useState("");
  const [attente, setAttente] = useState(false);
  const compteur = useRef(0);
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);

  const ajouter = (m: Omit<Message, "id" | "heure">) => setMessages((liste) => [...liste, { ...m, id: ++compteur.current, heure: heureCourante() }]);

  const interroger = async (question: string, afficherQuestion = true) => {
    const texte = question.trim();
    if (!texte || attente) return;
    if (afficherQuestion) ajouter({ auteur: "vous", paragraphes: [texte] });
    setSaisie("");
    setAttente(true);
    try {
      // Les derniers échanges accompagnent la question : « et en L2 ? » se comprend grâce à la question d'avant.
      // Fil envoyé en paires (question, réponse) qui commencent toujours par une question : l'accueil est écarté.
      const echanges = messages.slice(Math.max(0, messages.findIndex((m) => m.auteur === "vous")));
      const fil = echanges[0]?.auteur === "vous" ? echanges.slice(-10) : [];
      const historique = (fil[0]?.auteur === "vous" ? fil : fil.slice(1)).map((m) => m.paragraphes.join(" ").slice(0, 1500));
      const r = await api<Reponse>("assistant/avancement", { methode: "POST", corps: { question: texte, ...(historique.length && { historique }) } });
      ajouter({ auteur: "assistant", paragraphes: r.paragraphes, suggestions: r.suggestions });
    } catch (e) {
      ajouter({ auteur: "assistant", paragraphes: [messageErreur(e)] });
    } finally {
      setAttente(false);
      champ.current?.focus();
    }
  };

  useEffect(() => {
    if (ouvert) champ.current?.focus();
  }, [ouvert]);

  // Question envoyée par un bouton de la page (classe, ECUE) : le panneau s'ouvre et la pose aussitôt.
  const interrogerRef = useRef(interroger);
  useEffect(() => {
    interrogerRef.current = interroger;
  });
  useEffect(() => {
    const surDemande = (e: Event) => {
      const question = (e as CustomEvent<string>).detail;
      setOuvert(true);
      if (question) void interrogerRef.current(question);
    };
    window.addEventListener(EVENEMENT, surDemande);
    return () => window.removeEventListener(EVENEMENT, surDemande);
  }, []);

  // Sur téléphone, le panneau prend tout l'écran : la page dessous ne défile plus tant qu'il est ouvert.
  useEffect(() => {
    if (!ouvert || window.matchMedia("(min-width: 640px)").matches) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = avant;
    };
  }, [ouvert]);

  // À la première ouverture, l'assistant se présente avec des exemples tirés des cours réels.
  const basculer = () => {
    setOuvert(!ouvert);
    if (!ouvert && messages.length === 0) void interroger("?", false);
  };

  useEffect(() => {
    fil.current?.scrollTo({ top: fil.current.scrollHeight, behavior: "smooth" });
  }, [messages, attente]);

  useEffect(() => {
    if (!ouvert) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOuvert(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ouvert]);

  const envoyer = (event: FormEvent) => {
    event.preventDefault();
    void interroger(saisie);
  };

  const derniere = [...messages].reverse().find((m) => m.auteur === "assistant");
  // Une question déjà posée dans la conversation n'est plus proposée.
  const cle = (t: string) => t.trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");
  const dejaPosees = new Set(messages.filter((m) => m.auteur === "vous").map((m) => cle(m.paragraphes[0] ?? "")));
  const suggestionsNeuves = (derniere?.suggestions ?? []).filter((s) => !dejaPosees.has(cle(s)));

  return (
    <>
      <Bouton icone={<Sparkles size={15} />} onClick={basculer} aria-expanded={ouvert}>
        Assistant
      </Bouton>
      {/* Rendu dans <body> : dans la page, l'animation d'entrée (transform) calerait le panneau sur la page et non
          sur l'écran, avec le haut caché sous l'en-tête. */}
      {ouvert && createPortal(
        <>
        <div className="modal-backdrop-enter fixed inset-0 z-[54] hidden bg-accent/25 backdrop-blur-[3px] sm:block xl:hidden print:hidden" onClick={() => setOuvert(false)} />
        <section
          role="dialog"
          aria-label="Assistant d'avancement"
          // Téléphone : plein écran (hauteur dynamique, zones sûres). Tablette : volet à droite sur un voile. Grand
          // écran : colonne à droite, à côté de la page qui se resserre (largeurs liées à AppShellBody).
          className="fixed inset-0 z-[55] flex h-[100dvh] flex-col overflow-hidden bg-surface pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-2xl sm:inset-auto sm:bottom-4 sm:right-4 sm:top-4 sm:h-auto sm:w-[420px] sm:rounded-3xl sm:border sm:border-border sm:pb-0 sm:pt-0 xl:w-[380px] xl:shadow-lg 2xl:w-[440px] print:hidden"
        >
          <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-white">
                <Sparkles size={18} />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-ink">Assistant d&apos;avancement</h2>
                <p className="text-xs text-ink-muted">Répond à partir des fiches de cours signées</p>
              </div>
            </div>
            <button type="button" onClick={() => setOuvert(false)} aria-label="Fermer l'assistant" className="rounded-full p-1.5 text-ink-muted transition hover:bg-paper hover:text-ink">
              <X size={18} />
            </button>
          </header>

          <div ref={fil} className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4" aria-live="polite">
            {messages.map((m) =>
              m.auteur === "vous" ? (
                <div key={m.id} className="ml-6 max-w-[90%] self-end sm:ml-10">
                  <p className="mb-1 text-right text-[11px] text-ink-muted">Vous · {m.heure}</p>
                  <div className="rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm text-white">{m.paragraphes[0]}</div>
                </div>
              ) : (
                <div key={m.id} className="mr-2 sm:mr-6">
                  <p className="mb-1 text-[11px] text-ink-muted">Assistant · {m.heure}</p>
                  <div className="flex flex-col gap-1.5 rounded-2xl rounded-bl-md bg-paper px-4 py-3 text-sm leading-relaxed text-ink">
                    {m.paragraphes.map((p, i) => (
                      <p key={i} className={i === 0 ? "font-medium" : ""}>
                        {p}
                      </p>
                    ))}
                  </div>
                  {m === derniere && suggestionsNeuves.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {suggestionsNeuves.map((s) => (
                        <button key={s} type="button" disabled={attente} onClick={() => void interroger(s)} className="rounded-full border border-accent/25 bg-surface px-3.5 py-1.5 text-left text-xs font-medium text-accent transition hover:bg-accent-soft/60 disabled:opacity-50">
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
            {attente && (
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <Loader2 size={14} className="animate-spin" /> L&apos;assistant consulte les fiches…
              </div>
            )}
          </div>

          <form onSubmit={envoyer} className="flex items-center gap-2 border-t border-border px-4 py-3">
            <input
              ref={champ}
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              maxLength={300}
              placeholder="Posez votre question sur un cours…"
              aria-label="Question pour l'assistant"
              className="h-11 min-w-0 flex-1 rounded-full border border-border bg-paper px-4 text-base text-ink outline-none transition focus:border-accent/50 focus:bg-surface sm:text-sm"
            />
            <button type="submit" disabled={attente || !saisie.trim()} aria-label="Envoyer la question" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition hover:opacity-90 disabled:opacity-40">
              <SendHorizontal size={17} />
            </button>
          </form>
        </section>
        </>,
        document.body,
      )}
    </>
  );
}
