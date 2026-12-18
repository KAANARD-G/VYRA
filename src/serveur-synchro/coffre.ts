/**
 * Ce que le serveur de synchronisation demande à son stockage. Netlify Blobs en est une réalisation
 * (`netlify/functions/`), la mémoire en est une autre (tests). Le serveur ne stocke que du texte :
 * des copies déjà chiffrées par les appareils.
 */

export interface Entree {
  readonly texte: string;
  /** Change à chaque écriture. Sert à écrire « seulement si personne n'a écrit entre-temps ». */
  readonly version: string;
}

export interface ClePresente {
  readonly cle: string;
  readonly version: string;
}

export interface Coffre {
  lire(cle: string): Promise<Entree | null>;
  /**
   * `version` absent : écrit dans tous les cas. `null` : écrit seulement si la clé n'existe pas.
   * Une chaîne : écrit seulement si la clé a encore cette version. Renvoie `false` si l'écriture a été refusée.
   */
  ecrire(cle: string, texte: string, version?: string | null): Promise<boolean>;
  supprimer(cle: string): Promise<void>;
  /** Toutes les clés qui commencent par ce préfixe. */
  lister(prefixe: string): Promise<ClePresente[]>;
}

/** Un coffre en mémoire, qui se comporte comme Blobs pour les écritures conditionnelles. Sert aux tests. */
export function coffreEnMemoire(): Coffre & { readonly contenu: ReadonlyMap<string, Entree> } {
  const valeurs = new Map<string, Entree>();
  let compteur = 0;
  return {
    contenu: valeurs,
    lire: (cle) => Promise.resolve(valeurs.get(cle) ?? null),
    ecrire: (cle, texte, version) => {
      const actuelle = valeurs.get(cle);
      if (version === null && actuelle !== undefined) return Promise.resolve(false);
      if (typeof version === "string" && actuelle?.version !== version) return Promise.resolve(false);
      compteur += 1;
      valeurs.set(cle, { texte, version: String(compteur) });
      return Promise.resolve(true);
    },
    supprimer: (cle) => {
      valeurs.delete(cle);
      return Promise.resolve();
    },
    lister: (prefixe) =>
      Promise.resolve([...valeurs].filter(([cle]) => cle.startsWith(prefixe)).map(([cle, e]) => ({ cle, version: e.version }))),
  };
}
