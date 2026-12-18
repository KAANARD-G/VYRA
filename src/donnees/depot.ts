/**
 * Le dépôt range les profils sur l'appareil. Un profil local n'a ni e-mail ni mot de passe :
 * il sépare les données de plusieurs personnes qui partagent un appareil, il ne les protège pas
 * contre quelqu'un qui tient l'appareil en main.
 *
 * Clés : `<préfixe>:index` (liste des profils et profil actif), `<préfixe>:profil:<id>` (données),
 * `<préfixe>:copie:<id>` (copie gardée avant un remplacement).
 */

import { marque } from "../personnaliser.ts";
import type { Stockage } from "../plateforme/stockage.ts";
import { donneesVides, type DonneesProfil, type ProfilResume } from "./types.ts";
import { verifierDonnees } from "./valider.ts";

const CLE_INDEX = `${marque.cleStockage}:index`;
const cleProfil = (id: string) => `${marque.cleStockage}:profil:${id}`;
const cleCopie = (id: string) => `${marque.cleStockage}:copie:${id}`;

interface Index {
  readonly actif: string | null;
  readonly ids: readonly string[];
}

export interface Depot {
  profils(): ProfilResume[];
  actifId(): string;
  lire(id: string): DonneesProfil;
  /** Renvoie `false` si le navigateur refuse d'écrire. */
  ecrire(id: string, donnees: DonneesProfil): boolean;
  creerProfil(prenom: string | null): string;
  changerDeProfil(id: string): void;
  supprimerProfil(id: string): void;
  /** Remplace les données d'un profil en gardant une copie de l'ancienne version. */
  remplacer(id: string, donnees: DonneesProfil): boolean;
  aUneCopie(id: string): boolean;
  /** Remet la copie gardée avant le dernier remplacement. */
  restaurerCopie(id: string): boolean;
}

function lireIndex(stockage: Stockage): Index {
  const brut = stockage.lire(CLE_INDEX);
  if (brut === null) return { actif: null, ids: [] };
  try {
    const o = JSON.parse(brut) as { actif?: unknown; ids?: unknown };
    const ids = Array.isArray(o.ids) ? o.ids.filter((i): i is string => typeof i === "string") : [];
    const actif = typeof o.actif === "string" && ids.includes(o.actif) ? o.actif : (ids[0] ?? null);
    return { actif, ids };
  } catch {
    return { actif: null, ids: [] };
  }
}

export function creerDepot(stockage: Stockage, nouvelId: () => string): Depot {
  const ecrireIndex = (index: Index): boolean => stockage.ecrire(CLE_INDEX, JSON.stringify(index));

  function lire(id: string): DonneesProfil {
    const brut = stockage.lire(cleProfil(id));
    if (brut === null) return donneesVides();
    try {
      return verifierDonnees(JSON.parse(brut));
    } catch {
      // Des données abîmées ne doivent pas empêcher d'ouvrir l'application.
      return donneesVides();
    }
  }

  function ecrire(id: string, donnees: DonneesProfil): boolean {
    return stockage.ecrire(cleProfil(id), JSON.stringify(donnees));
  }

  function creerProfil(prenom: string | null): string {
    const id = nouvelId();
    const index = lireIndex(stockage);
    ecrire(id, { ...donneesVides(), prenom });
    ecrireIndex({ actif: id, ids: [...index.ids, id] });
    return id;
  }

  return {
    profils: () => lireIndex(stockage).ids.map((id) => ({ id, prenom: lire(id).prenom })),
    actifId: () => {
      const { actif } = lireIndex(stockage);
      return actif ?? creerProfil(null);
    },
    lire,
    ecrire,
    creerProfil,
    changerDeProfil: (id) => {
      const index = lireIndex(stockage);
      if (index.ids.includes(id)) ecrireIndex({ ...index, actif: id });
    },
    supprimerProfil: (id) => {
      const index = lireIndex(stockage);
      stockage.supprimer(cleProfil(id));
      stockage.supprimer(cleCopie(id));
      const ids = index.ids.filter((i) => i !== id);
      ecrireIndex({ actif: index.actif === id ? (ids[0] ?? null) : index.actif, ids });
    },
    remplacer: (id, donnees) => {
      const ancien = stockage.lire(cleProfil(id));
      if (ancien !== null) stockage.ecrire(cleCopie(id), ancien);
      return ecrire(id, donnees);
    },
    aUneCopie: (id) => stockage.lire(cleCopie(id)) !== null,
    restaurerCopie: (id) => {
      const copie = stockage.lire(cleCopie(id));
      if (copie === null) return false;
      return stockage.ecrire(cleProfil(id), copie);
    },
  };
}
