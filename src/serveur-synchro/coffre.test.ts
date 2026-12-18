import { describe, expect, it } from "vitest";

import { coffreBlobs, type StoreBlobs } from "./coffre-blobs.ts";
import { coffreEnMemoire, type Coffre } from "./coffre.ts";

/** Un faux magasin qui se comporte comme Netlify Blobs : versions entre guillemets, écritures conditionnelles. */
function faussStoreBlobs(): StoreBlobs & { readonly cles: () => string[] } {
  const valeurs = new Map<string, { data: string; etag: string }>();
  let n = 0;
  return {
    cles: () => [...valeurs.keys()],
    getWithMetadata: (cle) => Promise.resolve(valeurs.get(cle) ?? null),
    set: (cle, data, options) => {
      const actuelle = valeurs.get(cle);
      if (options?.onlyIfNew === true && actuelle !== undefined) return Promise.resolve({ modified: false });
      if (options?.onlyIfMatch !== undefined && actuelle?.etag !== options.onlyIfMatch) return Promise.resolve({ modified: false });
      n += 1;
      valeurs.set(cle, { data, etag: `"${String(n)}"` });
      return Promise.resolve({ modified: true });
    },
    delete: (cle) => {
      valeurs.delete(cle);
      return Promise.resolve();
    },
    list: (options) =>
      Promise.resolve({
        blobs: [...valeurs].filter(([cle]) => cle.startsWith(options?.prefix ?? "")).map(([key, v]) => ({ key, etag: v.etag })),
      }),
  };
}

const realisations: [string, () => Coffre][] = [
  ["en mémoire", coffreEnMemoire],
  ["Netlify Blobs (faux magasin)", () => coffreBlobs(faussStoreBlobs())],
];

describe.each(realisations)("coffre %s", (_nom, creer) => {
  it("rend ce qu'on a écrit, avec une version qui change à chaque écriture", async () => {
    const c = creer();
    expect(await c.lire("a")).toBeNull();
    expect(await c.ecrire("a", "un")).toBe(true);
    const v1 = await c.lire("a");
    expect(v1?.texte).toBe("un");
    expect(await c.ecrire("a", "deux")).toBe(true);
    const v2 = await c.lire("a");
    expect(v2?.texte).toBe("deux");
    expect(v2?.version).not.toBe(v1?.version);
  });

  it("n'écrit « seulement si la clé n'existe pas » qu'une fois", async () => {
    const c = creer();
    expect(await c.ecrire("a", "un", null)).toBe(true);
    expect(await c.ecrire("a", "deux", null)).toBe(false);
    expect((await c.lire("a"))?.texte).toBe("un");
  });

  it("n'écrit « seulement si personne n'a écrit entre-temps » que si la version est restée la même", async () => {
    const c = creer();
    await c.ecrire("a", "un");
    const lue = await c.lire("a");
    expect(await c.ecrire("a", "deux", lue?.version)).toBe(true);
    // Un second appel avec la même ancienne version arrive trop tard.
    expect(await c.ecrire("a", "trois", lue?.version)).toBe(false);
    expect((await c.lire("a"))?.texte).toBe("deux");
    expect(await c.ecrire("absente", "x", "1")).toBe(false);
  });

  it("liste par préfixe et supprime", async () => {
    const c = creer();
    for (const cle of ["compte/1/meta", "compte/1/appareil/x", "compte/2/meta", "liaison/ABC"]) await c.ecrire(cle, "v");
    expect((await c.lister("compte/1/")).map((e) => e.cle).sort()).toEqual(["compte/1/appareil/x", "compte/1/meta"]);
    expect(await c.lister("rien/")).toEqual([]);
    await c.supprimer("compte/1/meta");
    await c.supprimer("n'existe pas");
    expect((await c.lister("compte/")).map((e) => e.cle).sort()).toEqual(["compte/1/appareil/x", "compte/2/meta"]);
  });
});

describe("adaptateur Netlify Blobs", () => {
  it("s'arrête plutôt que d'écraser si Blobs ne rend pas de version", async () => {
    const store: StoreBlobs = {
      getWithMetadata: () => Promise.resolve({ data: "x" }),
      set: () => Promise.resolve({ modified: true }),
      delete: () => Promise.resolve(),
      list: () => Promise.resolve({ blobs: [] }),
    };
    await expect(coffreBlobs(store).lire("a")).rejects.toThrow();
  });
});
