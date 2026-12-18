/**
 * Stockage sur l'appareil. `plateforme/` est le seul dossier qui touche au système (stockage,
 * fichiers, partage, notifications) : pour une application de store, c'est lui qu'on remplace.
 *
 * Le reste du code ne connaît que l'interface `Stockage`.
 */

export interface Stockage {
  lire(cle: string): string | null;
  /** Renvoie `false` si le navigateur refuse d'écrire (stockage plein ou bloqué). */
  ecrire(cle: string, valeur: string): boolean;
  supprimer(cle: string): void;
  /** Toutes les clés qui commencent par ce préfixe. */
  cles(prefixe: string): string[];
}

/** Stockage qui disparaît à la fermeture : sert aux tests et quand le navigateur refuse tout. */
export function stockageEnMemoire(): Stockage {
  const valeurs = new Map<string, string>();
  return {
    lire: (cle) => valeurs.get(cle) ?? null,
    ecrire: (cle, valeur) => {
      valeurs.set(cle, valeur);
      return true;
    },
    supprimer: (cle) => {
      valeurs.delete(cle);
    },
    cles: (prefixe) => [...valeurs.keys()].filter((c) => c.startsWith(prefixe)),
  };
}

/** `localStorage`, ou la mémoire si le navigateur le bloque (par exemple en navigation privée stricte). */
export function stockageNavigateur(): Stockage {
  try {
    const essai = "__essai__";
    window.localStorage.setItem(essai, essai);
    window.localStorage.removeItem(essai);
  } catch {
    return stockageEnMemoire();
  }
  const local = window.localStorage;
  return {
    lire: (cle) => {
      try {
        return local.getItem(cle);
      } catch {
        return null;
      }
    },
    ecrire: (cle, valeur) => {
      try {
        local.setItem(cle, valeur);
        return true;
      } catch {
        return false;
      }
    },
    supprimer: (cle) => {
      try {
        local.removeItem(cle);
      } catch {
        // Rien à faire : la clé restera, sans conséquence.
      }
    },
    cles: (prefixe) => {
      const trouvees: string[] = [];
      try {
        for (let i = 0; i < local.length; i++) {
          const cle = local.key(i);
          if (cle?.startsWith(prefixe) === true) trouvees.push(cle);
        }
      } catch {
        // Stockage illisible : on renvoie ce qu'on a.
      }
      return trouvees;
    },
  };
}

/**
 * Demande au navigateur de ne pas effacer les données quand il manque de place.
 * Safari l'accorde surtout aux sites installés sur l'écran d'accueil.
 */
export async function demanderStockagePersistant(): Promise<boolean> {
  try {
    // Un navigateur sans cette fonction lève une erreur, rattrapée plus bas.
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
