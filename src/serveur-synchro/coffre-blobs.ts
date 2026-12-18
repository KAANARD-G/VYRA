/**
 * Fait de Netlify Blobs un `Coffre`. On décrit seulement les quatre appels dont on se sert : le vrai magasin
 * (`getStore` ou `getDeployStore`) leur correspond, et un faux magasin sert aux tests.
 */

import type { ClePresente, Coffre, Entree } from "./coffre.ts";

export interface StoreBlobs {
  /** Sans option, le contenu est rendu en texte. */
  getWithMetadata(key: string): Promise<{ data: string; etag?: string | undefined } | null>;
  set(key: string, data: string, options?: { onlyIfNew?: boolean; onlyIfMatch?: string }): Promise<{ modified: boolean }>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string }): Promise<{ blobs: readonly { key: string; etag: string }[] }>;
}

export function coffreBlobs(store: StoreBlobs): Coffre {
  return {
    async lire(cle): Promise<Entree | null> {
      const r = await store.getWithMetadata(cle);
      if (r === null) return null;
      // Sans version, impossible d'écrire « seulement si personne n'a écrit entre-temps » : on s'arrête plutôt que d'écraser.
      if (r.etag === undefined) throw new Error("version absente");
      return { texte: r.data, version: r.etag };
    },
    async ecrire(cle, texte, version): Promise<boolean> {
      if (version === undefined) {
        await store.set(cle, texte);
        return true;
      }
      const r = await store.set(cle, texte, version === null ? { onlyIfNew: true } : { onlyIfMatch: version });
      return r.modified;
    },
    supprimer: (cle) => store.delete(cle),
    async lister(prefixe): Promise<ClePresente[]> {
      const { blobs } = await store.list({ prefix: prefixe });
      return blobs.map((b) => ({ cle: b.key, version: b.etag }));
    },
  };
}
