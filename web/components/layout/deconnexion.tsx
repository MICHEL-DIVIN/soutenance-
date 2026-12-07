"use client";

import { useState } from "react";
import { api } from "@/lib/client/api";
import { Modal, ModalButton, ModalFooter } from "@/components/ui/Modal";

async function deconnecter() {
  await api("auth/deconnexion", { methode: "POST" }).catch(() => null);
  window.location.href = "/connexion";
}

/** `demanderDeconnexion` ouvre la confirmation ; `confirmation` est la boîte de dialogue à rendre. */
export function useDeconnexion() {
  const [ouverte, setOuverte] = useState(false);
  const fermer = () => setOuverte(false);
  const confirmation = (
    <Modal open={ouverte} onClose={fermer} title="Se déconnecter ?" description="Vous devrez saisir à nouveau votre identifiant et votre mot de passe." width="max-w-md">
      <ModalFooter>
        <ModalButton variant="ghost" onClick={fermer}>
          Annuler
        </ModalButton>
        <ModalButton variant="danger" onClick={deconnecter}>
          Se déconnecter
        </ModalButton>
      </ModalFooter>
    </Modal>
  );
  return { demanderDeconnexion: () => setOuverte(true), confirmation };
}
