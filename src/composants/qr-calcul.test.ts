import { encode } from "uqr";
import { describe, expect, it } from "vitest";

import { boiteQr, cheminQr, ZONE_CALME } from "./qr-calcul.ts";

describe("le tracé du QR code", () => {
  it("dessine un trait par suite de modules sombres", () => {
    const matrice = [
      [true, true, false, true],
      [false, false, false, false],
      [true, true, true, true],
    ];
    expect(cheminQr(matrice)).toBe("M0 0h2v1h-2zM3 0h1v1h-1zM0 2h4v1h-4z");
  });

  it("ne dessine rien pour une matrice vide ou toute claire", () => {
    expect(cheminQr([])).toBe("");
    expect(
      cheminQr([
        [false, false],
        [false, false],
      ]),
    ).toBe("");
  });

  it("couvre exactement les modules sombres d'un vrai code, ni plus ni moins", () => {
    const { data } = encode("https://exemple.test/app/#/relier/ABCDEF-GHJKMN-PQRSTV", { ecc: "M", border: 0 });
    const chemin = cheminQr(data);
    const sombres = data.flat().filter(Boolean).length;
    const aire = [...chemin.matchAll(/h(\d+)v1/g)].reduce((somme, m) => somme + Number(m[1]), 0);
    expect(aire).toBe(sombres);
    expect(sombres).toBeGreaterThan(100);
  });

  it("garde une zone calme de quatre modules tout autour", () => {
    expect(ZONE_CALME).toBe(4);
    expect(boiteQr(33)).toBe("-4 -4 41 41");
  });
});
