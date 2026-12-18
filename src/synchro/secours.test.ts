import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { nettoyerBase32, octetsEgaux } from "./codage.ts";
import { lireCodeLiaison, ecrireCodeLiaison, nouveauCodeLiaison } from "./code-liaison.ts";
import { nouveauSecret } from "./crypto.ts";
import { ecrireCodeDeSecours, lireCodeDeSecours } from "./secours.ts";

describe("code de secours", () => {
  it("rend le même secret qu'on lui a donné", async () => {
    const secret = nouveauSecret();
    const code = await ecrireCodeDeSecours(secret);
    expect(code).toMatch(/^([0-9A-Z]{5}-){11}[0-9A-Z]{3}$/);
    const relu = await lireCodeDeSecours(code);
    expect(relu).not.toBeNull();
    expect(octetsEgaux(relu ?? new Uint8Array(), secret)).toBe(true);
  });

  it("se lit même recopié sans tirets, en minuscules ou avec des O à la place des zéros", async () => {
    const secret = nouveauSecret();
    const code = await ecrireCodeDeSecours(secret);
    const recopie = code.replaceAll("-", " ").toLowerCase().replaceAll("0", "o").replaceAll("1", "l");
    expect(octetsEgaux((await lireCodeDeSecours(recopie)) ?? new Uint8Array(), secret)).toBe(true);
  });

  it("repère une faute de frappe, un caractère manquant ou en trop", async () => {
    const code = nettoyerBase32(await ecrireCodeDeSecours(nouveauSecret()));
    const autre = code.startsWith("2") ? "3" : "2";
    expect(await lireCodeDeSecours(autre + code.slice(1))).toBeNull();
    expect(await lireCodeDeSecours(code.slice(1))).toBeNull();
    expect(await lireCodeDeSecours(code + "2")).toBeNull();
    expect(await lireCodeDeSecours("")).toBeNull();
  });

  it("repère toute faute sur un seul caractère", async () => {
    const code = nettoyerBase32(await ecrireCodeDeSecours(nouveauSecret()));
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: code.length - 1 }), fc.integer({ min: 1, max: 31 }), async (i, decalage) => {
        const ancien = alphabet.indexOf(code.charAt(i));
        const faux = alphabet.charAt((ancien + decalage) % 32);
        expect(await lireCodeDeSecours(code.slice(0, i) + faux + code.slice(i + 1))).toBeNull();
      }),
      { numRuns: 40 },
    );
  });
});

describe("code de liaison", () => {
  it("fait 18 caractères en trois groupes, et se relit", async () => {
    const code = nouveauCodeLiaison();
    const texte = await ecrireCodeLiaison(code);
    expect(texte).toMatch(/^[0-9A-Z]{6}-[0-9A-Z]{6}-[0-9A-Z]{6}$/);
    expect(await lireCodeLiaison(texte)).toEqual(code);
    expect(code.idLiaison).toHaveLength(8);
    expect(code.jetonLiaison).toHaveLength(8);
  });

  it("ne se ressemble jamais d'une fois à l'autre", () => {
    const vus = new Set(Array.from({ length: 50 }, () => nouveauCodeLiaison().jetonLiaison));
    expect(vus.size).toBe(50);
  });

  it("repère une faute de frappe avant tout envoi, pour qu'elle ne compte pas parmi les cinq essais", async () => {
    // Un code fixe : le résultat ne dépend pas du hasard.
    const texte = nettoyerBase32(await ecrireCodeLiaison({ idLiaison: "3F9K2M7Q", jetonLiaison: "A8C0XZ4N" }));
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let acceptes = 0;
    for (let i = 0; i < texte.length; i++) {
      for (let d = 1; d < 32; d++) {
        const faux = alphabet.charAt((alphabet.indexOf(texte.charAt(i)) + d) % 32);
        if ((await lireCodeLiaison(texte.slice(0, i) + faux + texte.slice(i + 1))) !== null) acceptes += 1;
      }
    }
    // Deux caractères de contrôle (10 bits) : une faute sur 1 024 environ peut passer, jamais une faute simple sur le contrôle.
    expect(acceptes).toBeLessThanOrEqual(2);
    expect(await lireCodeLiaison(texte.slice(1))).toBeNull();
    expect(await lireCodeLiaison(texte + "0")).toBeNull();
    expect(await lireCodeLiaison("")).toBeNull();
  });

  it("ne contient jamais le secret : il n'y a pas de place pour lui", async () => {
    const texte = nettoyerBase32(await ecrireCodeLiaison(nouveauCodeLiaison()));
    // 16 caractères de code, soit 80 bits, contre 256 bits de secret.
    expect(texte.length).toBe(18);
  });
});
