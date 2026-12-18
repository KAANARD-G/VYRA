import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

import type { EtatSynchro, Synchro } from "../synchro/synchro.ts";

const ContexteSynchro = createContext<Synchro | null>(null);

export function FournisseurSynchro({ synchro, children }: { synchro: Synchro; children: ReactNode }) {
  return <ContexteSynchro value={synchro}>{children}</ContexteSynchro>;
}

/** La synchronisation de cet appareil, et son état courant. */
export function useSynchro(): { etat: EtatSynchro; synchro: Synchro } {
  const synchro = useContext(ContexteSynchro);
  if (synchro === null) throw new Error("useSynchro doit être utilisé dans un FournisseurSynchro.");
  const etat = useSyncExternalStore(synchro.abonner, synchro.etat);
  return { etat, synchro };
}
