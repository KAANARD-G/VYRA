import { describe, expect, it } from "vitest";

import { codeDepuisTexte, lienDeLiaison, tempsRestant } from "./relier-calcul.ts";

describe("le code de liaison, lu de plusieurs façons", () => {
  it("rend le code tel quel quand on l'a recopié", () => {
    expect(codeDepuisTexte("  ABCDEF-GHJKMN-PQRSTV ")).toBe("ABCDEF-GHJKMN-PQRSTV");
  });

  it("le retrouve dans un lien, comme celui du QR code", () => {
    const lien = lienDeLiaison("https://exemple.test", "/", "ABCDEF-GHJKMN-PQRSTV");
    expect(lien).toBe("https://exemple.test/app/#/relier/ABCDEF-GHJKMN-PQRSTV");
    expect(codeDepuisTexte(lien)).toBe("ABCDEF-GHJKMN-PQRSTV");
  });

  it("ne plante pas sur un texte étrange", () => {
    expect(codeDepuisTexte("#/relier/%E0%A4%A")).toBe("%E0%A4%A");
    expect(codeDepuisTexte("")).toBe("");
  });
});

describe("le temps restant", () => {
  it("s'écrit en minutes et secondes, sans jamais être négatif", () => {
    expect(tempsRestant(112_000)).toBe("1 min 52 s");
    expect(tempsRestant(120_000)).toBe("2 min 00 s");
    expect(tempsRestant(45_500)).toBe("46 s");
    expect(tempsRestant(-5000)).toBe("0 s");
  });
});
