import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { couleurs } from "../theme/theme.ts";

import { iconeSvg, symbole, symboleSvg } from "./symbole.ts";

describe("symbole (charte, page 24)", () => {
  it("reprend exactement le code de la charte", () => {
    expect(symbole.largeur).toBe(96.8);
    expect(symbole.hauteur).toBe(100);
    expect(symbole.chemin).toBe("M0 28H28L42.8 65L68.8 0H96.8L56.8 100H28.8Z");
    expect(symbole.point).toEqual({ cx: 83.8, cy: 87, r: 13 });
  });

  it("le point a un diamètre de 26 et reste dans le cadre", () => {
    const { cx, cy, r } = symbole.point;
    expect(r * 2).toBe(26);
    expect(cx + r).toBeLessThanOrEqual(symbole.largeur);
    expect(cy + r).toBeLessThanOrEqual(symbole.hauteur);
  });

  it("symbole.svg a deux couleurs au maximum, une par forme", () => {
    const svg = symboleSvg({ forme: "#111111", point: "#222222" });
    expect(svg).toContain('viewBox="0 0 96.8 100"');
    expect(svg).toContain('fill="#111111"');
    expect(svg).toContain('fill="#222222"');
  });

  it("l'icône place le symbole au centre, à 50 % de la hauteur (page 20)", () => {
    const svg = iconeSvg({ fond: "#000000", forme: "#111111", point: "#222222" });
    expect(svg).toContain('viewBox="0 0 100 100"');
    expect(svg).toContain("translate(25.8 25) scale(0.5)");
    expect(svg).not.toContain("rx="); // angles droits : le système arrondit
  });

  it("l'image du README (docs/icone.svg) est celle que le code produit", () => {
    const attendu = iconeSvg({ fond: couleurs.marque.cobalt, forme: couleurs.marque.blanc, point: couleurs.marque.citron });
    const fichier = readFileSync(join(import.meta.dirname, "../../docs/icone.svg"), "utf8");
    expect(fichier).toBe(attendu);
  });
});
