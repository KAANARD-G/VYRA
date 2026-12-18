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

/** Un `Storage` du navigateur (`localStorage` ou `sessionStorage`), sans jamais lever d'erreur. */
function stockageWeb(web: Storage): Stockage {
  return {
    lire: (cle) => {
      try {
        return web.getItem(cle);
      } catch {
        return null;
      }
    },
    ecrire: (cle, valeur) => {
      try {
        web.setItem(cle, valeur);
        return true;
      } catch {
        return false;
      }
    },
    supprimer: (cle) => {
      try {
        web.removeItem(cle);
      } catch {
        // Rien à faire : la clé restera, sans conséquence.
      }
    },
    cles: (prefixe) => {
      const trouvees: string[] = [];
      try {
        for (let i = 0; i < web.length; i++) {
          const cle = web.key(i);
          if (cle?.startsWith(prefixe) === true) trouvees.push(cle);
        }
      } catch {
        // Stockage illisible : on renvoie ce qu'on a.
      }
      return trouvees;
    },
  };
}

function essayer(obtenir: () => Storage): Stockage {
  try {
    const web = obtenir();
    const essai = "__essai__";
    web.setItem(essai, essai);
    web.removeItem(essai);
    return stockageWeb(web);
  } catch {
    return stockageEnMemoire();
  }
}

/** `localStorage`, ou la mémoire si le navigateur le bloque (par exemple en navigation privée stricte). */
export const stockageNavigateur = (): Stockage => essayer(() => window.localStorage);

/** `sessionStorage` : tout disparaît à la fermeture de l'onglet. C'est le stockage de l'ordinateur partagé. */
export const stockageSession = (): Stockage => essayer(() => window.sessionStorage);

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
