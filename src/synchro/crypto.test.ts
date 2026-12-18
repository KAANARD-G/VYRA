import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { concatener, depuisBase64, octetsEgaux, versBase64, versOctets } from "./codage.ts";
import {
  chiffrer,
  clePubliqueValide,
  cleDEchange,
  codeDeVerification,
  contexteCopie,
  dechiffrer,
  deriverCles,
  empreinte,
  empreinteDuJeton,
  engagement,
  nouveauSecret,
  nouvellePaire,
  octetsAleatoires,
  paireDepuisJwk,
} from "./crypto.ts";

const ctx = contexteCopie("compte", "appareil", 1);

describe("secret et clés dérivées", () => {
  it("tire 256 bits au hasard, jamais deux fois le même", () => {
    const a = nouveauSecret();
    const b = nouveauSecret();
    expect(a).toHaveLength(32);
    expect(octetsEgaux(a, b)).toBe(false);
  });

  it("dérive toujours les mêmes clés du même secret, et d'autres d'un autre secret", async () => {
    const secret = nouveauSecret();
    const a = await deriverCles(secret);
    const b = await deriverCles(secret);
    const c = await deriverCles(nouveauSecret());
    expect(a.idCompte).toBe(b.idCompte);
    expect(a.jeton).toBe(b.jeton);
    expect(a.idCompte).not.toBe(c.idCompte);
    expect(a.jeton).not.toBe(c.jeton);
    expect(depuisBase64(a.idCompte)).toHaveLength(16);
    expect(depuisBase64(a.jeton)).toHaveLength(32);
  });

  it("n'utilise jamais la même valeur pour le nom de la copie et pour la preuve", async () => {
    const cles = await deriverCles(nouveauSecret());
    expect(cles.idCompte).not.toBe(cles.jeton);
    expect(cles.jeton.startsWith(cles.idCompte)).toBe(false);
  });

  it("refuse un secret de la mauvaise taille", async () => {
    await expect(deriverCles(new Uint8Array(16))).rejects.toThrow();
  });

  it("ne garde du jeton qu'une empreinte, qui ne le contient pas", async () => {
    const { jeton } = await deriverCles(nouveauSecret());
    const e = await empreinteDuJeton(jeton);
    expect(e).not.toContain(jeton.slice(0, 10));
    expect(e).toBe(await empreinteDuJeton(jeton));
    expect(depuisBase64(e)).toHaveLength(32);
  });

  it("calcule SHA-256 comme tout le monde", async () => {
    const h = await empreinte(versOctets("abc"));
    expect(Array.from(h.subarray(0, 4))).toEqual([0xba, 0x78, 0x16, 0xbf]);
  });
});

describe("AES-GCM", () => {
  it("relit ce qu'il a chiffré", async () => {
    const { cleChiffrement } = await deriverCles(nouveauSecret());
    await fc.assert(
      fc.property(fc.uint8Array({ maxLength: 200 }), async (clair) => {
        const chiffre = await chiffrer(cleChiffrement, clair, ctx);
        const relu = await dechiffrer(cleChiffrement, chiffre, ctx);
        expect(relu).not.toBeNull();
        expect(octetsEgaux(relu ?? new Uint8Array(), clair)).toBe(true);
      }),
      { numRuns: 25 },
    );
  });

  it("change d'IV à chaque écriture : deux chiffrements du même texte diffèrent", async () => {
    const { cleChiffrement } = await deriverCles(nouveauSecret());
    const clair = versOctets("la même semaine");
    const a = await chiffrer(cleChiffrement, clair, ctx);
    const b = await chiffrer(cleChiffrement, clair, ctx);
    expect(octetsEgaux(a.subarray(0, 12), b.subarray(0, 12))).toBe(false);
    expect(octetsEgaux(a, b)).toBe(false);
  });

  it("ne laisse rien de lisible dans ce qui part sur le réseau", async () => {
    const { cleChiffrement } = await deriverCles(nouveauSecret());
    const texte = "Cours de mathématiques, mardi 08:15, Course à pied";
    const chiffre = await chiffrer(cleChiffrement, versOctets(texte), ctx);
    const vu = new TextDecoder("latin1").decode(chiffre);
    for (const mot of ["Cours", "mathématiques", "mardi", "Course"]) expect(vu).not.toContain(mot);
    expect(versBase64(chiffre)).not.toContain("Cours");
  });

  it("refuse tout ce qui a été touché, déplacé ou chiffré avec une autre clé", async () => {
    const { cleChiffrement } = await deriverCles(nouveauSecret());
    const autre = (await deriverCles(nouveauSecret())).cleChiffrement;
    const chiffre = await chiffrer(cleChiffrement, versOctets("secret"), ctx);

    for (const i of [0, 11, 12, chiffre.length - 1]) {
      const touche = Uint8Array.from(chiffre);
      touche[i] = (touche[i] ?? 0) ^ 1;
      expect(await dechiffrer(cleChiffrement, touche, ctx)).toBeNull();
    }
    expect(await dechiffrer(cleChiffrement, chiffre.subarray(0, chiffre.length - 1), ctx)).toBeNull();
    expect(await dechiffrer(cleChiffrement, new Uint8Array(5), ctx)).toBeNull();
    expect(await dechiffrer(autre, chiffre, ctx)).toBeNull();
    // Copie déplacée vers un autre appareil, un autre compte ou une autre version.
    expect(await dechiffrer(cleChiffrement, chiffre, contexteCopie("compte", "autre", 1))).toBeNull();
    expect(await dechiffrer(cleChiffrement, chiffre, contexteCopie("autre", "appareil", 1))).toBeNull();
    expect(await dechiffrer(cleChiffrement, chiffre, contexteCopie("compte", "appareil", 2))).toBeNull();
    expect(await dechiffrer(cleChiffrement, chiffre, ctx)).not.toBeNull();
  });
});

describe("ECDH P-256", () => {
  it("donne la même clé aux deux appareils, et pas à un tiers", async () => {
    const e = await nouvellePaire();
    const n = await nouvellePaire();
    const tiers = await nouvellePaire();
    expect(e.publique).toHaveLength(65);
    const cleE = await cleDEchange(e.privee, n.publique, "liaison-1");
    const cleN = await cleDEchange(n.privee, e.publique, "liaison-1");
    const cleTiers = await cleDEchange(tiers.privee, e.publique, "liaison-1");
    const chiffre = await chiffrer(cleE, versOctets("S"), ctx);
    expect(await dechiffrer(cleN, chiffre, ctx)).not.toBeNull();
    expect(await dechiffrer(cleTiers, chiffre, ctx)).toBeNull();
  });

  it("sépare les usages par le sel : une autre liaison donne une autre clé", async () => {
    const e = await nouvellePaire();
    const n = await nouvellePaire();
    const a = await cleDEchange(e.privee, n.publique, "liaison-1");
    const b = await cleDEchange(n.privee, e.publique, "liaison-2");
    expect(await dechiffrer(b, await chiffrer(a, versOctets("S"), ctx), ctx)).toBeNull();
  });

  it("refuse une clé publique qui n'en est pas une", async () => {
    const bonne = (await nouvellePaire()).publique;
    expect(await clePubliqueValide(bonne)).toBe(true);
    expect(await clePubliqueValide(bonne.subarray(0, 64))).toBe(false);
    expect(await clePubliqueValide(Uint8Array.from([5, ...bonne.subarray(1)]))).toBe(false);
    expect(await clePubliqueValide(concatener(Uint8Array.from([4]), octetsAleatoires(64)))).toBe(false);
    expect(await clePubliqueValide(new Uint8Array(65))).toBe(false);
  });

  it("range la clé privée d'un appareil et la reprend", async () => {
    const paire = await nouvellePaire(true);
    expect(paire.jwkPrive?.d).toBeTypeOf("string");
    const reprise = await paireDepuisJwk(paire.jwkPrive ?? {});
    expect(reprise).not.toBeNull();
    expect(octetsEgaux(reprise?.publique ?? new Uint8Array(), paire.publique)).toBe(true);
    const autre = await nouvellePaire();
    const cleA = await cleDEchange(paire.privee, autre.publique, "x");
    const cleB = await cleDEchange(reprise?.privee ?? paire.privee, autre.publique, "x");
    expect(await dechiffrer(cleB, await chiffrer(cleA, versOctets("ok"), ctx), ctx)).not.toBeNull();
    expect(await paireDepuisJwk({ kty: "EC" })).toBeNull();
  });

  it("une paire jetable ne peut pas être sortie de l'appareil", async () => {
    const paire = await nouvellePaire();
    expect(paire.jwkPrive).toBeUndefined();
    expect(paire.privee.extractable).toBe(false);
  });
});

describe("code de vérification à 6 chiffres", () => {
  it("est le même des deux côtés, avec six chiffres", async () => {
    const e = await nouvellePaire();
    const n = await nouvellePaire();
    const nonce = octetsAleatoires(16);
    const cote1 = await codeDeVerification(e.publique, n.publique, nonce, "ID123456");
    const cote2 = await codeDeVerification(e.publique, n.publique, nonce, "ID123456");
    expect(cote1).toMatch(/^\d{6}$/);
    expect(cote1).toBe(cote2);
  });

  it("diffère dès qu'une clé, le nonce ou la liaison a changé", async () => {
    const e = await nouvellePaire();
    const n = await nouvellePaire();
    const nonce = octetsAleatoires(16);
    const ref = await codeDeVerification(e.publique, n.publique, nonce, "ID123456");
    let differents = 0;
    for (let i = 0; i < 20; i++) {
      const intrus = await nouvellePaire();
      if ((await codeDeVerification(e.publique, intrus.publique, nonce, "ID123456")) !== ref) differents += 1;
    }
    // Une chance sur un million de tomber sur le même : 20 essais ne le font jamais.
    expect(differents).toBe(20);
    expect(await codeDeVerification(e.publique, n.publique, octetsAleatoires(16), "ID123456")).not.toBe(ref);
    expect(await codeDeVerification(e.publique, n.publique, nonce, "ID123457")).not.toBe(ref);
  });

  it("s'engage sur la clé et le nonce : on ne peut ni changer l'une ni l'autre après coup", async () => {
    const n = await nouvellePaire();
    const nonce = octetsAleatoires(16);
    const c = await engagement(n.publique, nonce, "ID123456");
    expect(c).toHaveLength(32);
    expect(octetsEgaux(c, await engagement(n.publique, nonce, "ID123456"))).toBe(true);
    expect(octetsEgaux(c, await engagement((await nouvellePaire()).publique, nonce, "ID123456"))).toBe(false);
    expect(octetsEgaux(c, await engagement(n.publique, octetsAleatoires(16), "ID123456"))).toBe(false);
    expect(octetsEgaux(c, await engagement(n.publique, nonce, "AUTRE000"))).toBe(false);
  });
});
