/**
 * Le magasin tient en mémoire le profil actif et le réécrit sur l'appareil à chaque changement.
 * L'interface s'y abonne avec `useSyncExternalStore` (voir `utiliserMagasin.ts`).
 *
 * `donnees/` expose cette interface claire : pour ajouter une synchronisation à sa copie, on
 * remplace le `Depot`, rien d'autre.
 */

import type { Depot } from "./depot.ts";
import type { DonneesProfil, ProfilResume } from "./types.ts";

export interface Etat {
  readonly profilId: string;
  readonly profils: readonly ProfilResume[];
  readonly donnees: DonneesProfil;
  /** Faux si le navigateur a refusé la dernière écriture : les données sont seulement en mémoire. */
  readonly enregistre: boolean;
}

export interface Magasin {
  readonly abonner: (rappel: () => void) => () => void;
  readonly etat: () => Etat;
  /** Modifie le profil actif. */
  readonly modifier: (changer: (donnees: DonneesProfil) => DonneesProfil) => void;
  readonly creerProfil: (prenom: string | null) => void;
  readonly changerDeProfil: (id: string) => void;
  readonly supprimerProfil: (id: string) => void;
  /** Remplace le profil actif (import), en gardant une copie. */
  readonly remplacer: (donnees: DonneesProfil) => void;
  readonly restaurerCopie: () => void;
  readonly aUneCopie: () => boolean;
}

export function creerMagasin(depot: Depot): Magasin {
  const rappels = new Set<() => void>();

  const lireEtat = (enregistre: boolean): Etat => {
    const profilId = depot.actifId();
    return { profilId, profils: depot.profils(), donnees: depot.lire(profilId), enregistre };
  };

  let courant = lireEtat(true);

  const publier = (enregistre: boolean): void => {
    courant = lireEtat(enregistre);
    for (const rappel of rappels) rappel();
  };

  return {
    abonner: (rappel) => {
      rappels.add(rappel);
      return () => {
        rappels.delete(rappel);
      };
    },
    etat: () => courant,
    modifier: (changer) => {
      const suivant = changer(courant.donnees);
      const ok = depot.ecrire(courant.profilId, suivant);
      // En cas de refus d'écriture, on garde quand même la modification en mémoire.
      courant = { ...courant, donnees: suivant, enregistre: ok };
      for (const rappel of rappels) rappel();
    },
    creerProfil: (prenom) => {
      depot.creerProfil(prenom);
      publier(true);
    },
    changerDeProfil: (id) => {
      depot.changerDeProfil(id);
      publier(true);
    },
    supprimerProfil: (id) => {
      depot.supprimerProfil(id);
      publier(true);
    },
    remplacer: (donnees) => {
      const ok = depot.remplacer(courant.profilId, donnees);
      publier(ok);
    },
    restaurerCopie: () => {
      const ok = depot.restaurerCopie(courant.profilId);
      publier(ok);
    },
    aUneCopie: () => depot.aUneCopie(courant.profilId),
  };
}
