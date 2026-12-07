"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { Modal, ModalButton, ModalFooter } from "./Modal";

/** Demande de confirmation affichée dans une vraie fenêtre de l'application (jamais `window.confirm`). */
export type DemandeConfirmation = {
  titre: string;
  texte?: ReactNode;
  /** Libellé du bouton qui confirme, par exemple « Supprimer ». */
  bouton?: string;
  /** Libellé du bouton qui renonce. */
  annuler?: string;
  /** Action irréversible : bouton rouge et icône d'alerte. */
  danger?: boolean;
};

type Confirmer = (demande: DemandeConfirmation) => Promise<boolean>;

const ConfirmationContext = createContext<Confirmer>(() => Promise.resolve(false));

export function ConfirmationProvider({ children }: { children: ReactNode }) {
  const [demande, setDemande] = useState<DemandeConfirmation | null>(null);
  const resoudre = useRef<((ok: boolean) => void) | null>(null);

  const confirmer = useCallback<Confirmer>((d) => {
    // Une demande encore ouverte est considérée comme refusée.
    resoudre.current?.(false);
    setDemande(d);
    return new Promise<boolean>((resolve) => {
      resoudre.current = resolve;
    });
  }, []);

  const fermer = useCallback((ok: boolean) => {
    resoudre.current?.(ok);
    resoudre.current = null;
    setDemande(null);
  }, []);

  const Icone = demande?.danger ? AlertTriangle : HelpCircle;

  return (
    <ConfirmationContext.Provider value={confirmer}>
      {children}
      <Modal open={demande !== null} onClose={() => fermer(false)} title={demande?.titre ?? ""} width="max-w-xl">
        {demande && (
          <>
            <div className="flex items-start gap-4">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${demande.danger ? "bg-danger/10 text-danger" : "bg-accent/10 text-accent"}`}
              >
                <Icone size={20} />
              </span>
              <div className="pt-1 text-sm leading-relaxed text-ink">{demande.texte ?? "Voulez-vous continuer ?"}</div>
            </div>
            <ModalFooter>
              <ModalButton variant="ghost" onClick={() => fermer(false)}>
                {demande.annuler ?? "Annuler"}
              </ModalButton>
              <ModalButton variant={demande.danger ? "danger" : "primary"} autoFocus onClick={() => fermer(true)}>
                {demande.bouton ?? "Confirmer"}
              </ModalButton>
            </ModalFooter>
          </>
        )}
      </Modal>
    </ConfirmationContext.Provider>
  );
}

/** `const confirmer = useConfirmation(); if (await confirmer({ titre, texte, bouton, danger })) …` */
export const useConfirmation = () => useContext(ConfirmationContext);
