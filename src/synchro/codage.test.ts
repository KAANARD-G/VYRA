import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  concatener,
  depuisBase32,
  depuisBase64,
  grouper,
  jsonCanonique,
  nettoyerBase32,
  octetsEgaux,
  versBase32,
  versBase64,
  versOctets,
  versTexte,
} from "./codage.ts";

describe("base64", () => {
  it("relit ce qu'il a écrit, pour tous les octets", () => {
    void fc.assert(
      fc.property(fc.uint8Array({ maxLength: 80 }), (octets) => {
        const relu = depuisBase64(versBase64(octets));
        expect(relu).not.toBeNull();
        expect(octetsEgaux(relu ?? new Uint8Array(), octets)).toBe(true);
      }),
    );
  });
  it("n'utilise que l'alphabet des adresses, sans remplissage", () => {
    expect(versBase64(Uint8Array.from([251, 255, 254]))).toBe("-__-");
    expect(versBase64(Uint8Array.from([1]))).toBe("AQ");
  });
  it("refuse un caractère étranger, une longueur impossible et des bits en trop", () => {
    expect(depuisBase64("AQ+/")).toBeNull();
    expect(depuisBase64("AQ==")).toBeNull();
    expect(depuisBase64("A")).toBeNull();
    // « AR » décode en 0x01 avec des bits non nuls en queue : une autre écriture du même octet.
    expect(depuisBase64("AR")).toBeNull();
  });
});

describe("base 32 de Crockford", () => {
  it("relit ce qu'il a écrit", () => {
    void fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 40 }), (octets) => {
        const relu = depuisBase32(versBase32(octets), octets.length);
        expect(relu).not.toBeNull();
        expect(octetsEgaux(relu ?? new Uint8Array(), octets)).toBe(true);
      }),
    );
  });
  it("lit I et L comme 1, O comme 0, sans tenir compte des espaces, des tirets ni de la casse", () => {
    const octets = Uint8Array.from([0, 1, 2, 3, 4]);
    const texte = versBase32(octets);
    expect(texte).toBe("000G40R4");
    expect(depuisBase32("0o0-g4o r4", 5)).toEqual(octets);
    expect(nettoyerBase32(" o i-l ")).toBe("011");
  });
  it("refuse la mauvaise longueur, U et les bits en trop", () => {
    expect(depuisBase32("000G40R", 5)).toBeNull();
    expect(depuisBase32("000G40U4", 5)).toBeNull();
    // Quatre octets : sept caractères, dont les trois derniers bits doivent être nuls.
    expect(depuisBase32("0000000", 4)).toEqual(new Uint8Array(4));
    expect(depuisBase32("0000001", 4)).toBeNull();
  });
});

describe("outils", () => {
  it("groupe un texte", () => {
    expect(grouper("ABCDEFGH", 3)).toBe("ABC-DEF-GH");
  });
  it("concatène", () => {
    expect(concatener(Uint8Array.from([1]), Uint8Array.from([2, 3]))).toEqual(Uint8Array.from([1, 2, 3]));
  });
  it("compare des octets", () => {
    expect(octetsEgaux(Uint8Array.from([1, 2]), Uint8Array.from([1, 2]))).toBe(true);
    expect(octetsEgaux(Uint8Array.from([1, 2]), Uint8Array.from([1, 3]))).toBe(false);
    expect(octetsEgaux(Uint8Array.from([1, 2]), Uint8Array.from([1]))).toBe(false);
  });
  it("refuse un texte qui n'est pas de l'UTF-8", () => {
    expect(versTexte(versOctets("é"))).toBe("é");
    expect(versTexte(Uint8Array.from([0xff, 0xfe]))).toBeNull();
  });
  it("écrit le même JSON quel que soit l'ordre des clés, et ignore ce qui n'est pas défini", () => {
    expect(jsonCanonique({ b: 1, a: { d: [3, { y: 1, x: 2 }], c: undefined } })).toBe('{"a":{"d":[3,{"x":2,"y":1}]},"b":1}');
  });
});
