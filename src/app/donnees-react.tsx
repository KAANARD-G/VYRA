import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";

import type { Etat, Magasin } from "../donnees/magasin.ts";

const ContexteMagasin = createContext<Magasin | null>(null);

export function FournisseurDonnees({ magasin, children }: { magasin: Magasin; children: ReactNode }) {
  return <ContexteMagasin value={magasin}>{children}</ContexteMagasin>;
}

/** Le magasin des données du profil actif, et son état courant. */
export function useDonnees(): { etat: Etat; magasin: Magasin } {
  const magasin = useContext(ContexteMagasin);
  if (magasin === null) throw new Error("useDonnees doit être utilisé dans un FournisseurDonnees.");
  const etat = useSyncExternalStore(magasin.abonner, magasin.etat);
  return { etat, magasin };
}
