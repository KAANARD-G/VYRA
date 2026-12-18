import { describe, expect, it } from "vitest";

import { rapportContraste } from "./contraste.ts";
import { ajouts, couleurs, espace, seance, texte } from "./theme.ts";

const { marque, sombre, clair } = couleurs;

describe("jetons de la charte (page 23)", () => {
  it("toutes les couleurs sont au format #RRGGBB", () => {
    const toutes = [
      ...Object.values(marque),
      ...Object.values(sombre),
      ...Object.values(clair),
      ...Object.values(seance),
      ...Object.values(ajouts.couleurs.sombre),
      ...Object.values(ajouts.couleurs.clair),
    ];
    for (const couleur of toutes) {
      expect(couleur).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it("les deux thèmes ont exactement les mêmes rôles", () => {
    expect(Object.keys(clair).sort()).toEqual(Object.keys(sombre).sort());
    expect(Object.keys(ajouts.couleurs.clair).sort()).toEqual(Object.keys(ajouts.couleurs.sombre).sort());
  });

  it("le fond sombre est Midnight Navy et le fond clair est blanc", () => {
    expect(sombre.fond).toBe(marque.navy);
    expect(clair.fond).toBe("#FFFFFF");
  });

  it("l'échelle d'espacement est croissante et s'arrête à 72", () => {
    expect([...espace]).toEqual([4, 8, 12, 16, 24, 32, 48, 72]);
  });

  it("neuf styles de texte, avec une approche négative ou nulle", () => {
    const styles = Object.values(texte);
    expect(styles).toHaveLength(9);
    for (const [, , approche] of styles) {
      expect(approche).toBeLessThanOrEqual(0);
    }
  });
});

describe("contrastes de la charte (page 9), recalculés depuis les jetons", () => {
  const tableau: [string, string, string, number][] = [
    ["Blanc sur Midnight Navy", "#FFFFFF", marque.navy, 16.43],
    ["Acier clair sur Midnight Navy", sombre.texteSecondaire, marque.navy, 8.5],
    ["Rouge clair sur Midnight Navy", sombre.erreurTexte, marque.navy, 6.49],
    ["Léman Blue sur Midnight Navy", marque.bleu, marque.navy, 5.55],
    ["Midnight Navy sur Léman Blue", marque.navy, marque.bleu, 5.55],
    ["Midnight Navy sur Light Grey", marque.navy, clair.surface, 15.15],
    ["Acier sur blanc", clair.texteSecondaire, "#FFFFFF", 6.42],
    ["Bleu texte sur blanc", clair.actif, "#FFFFFF", 6.25],
    ["Rouge texte sur blanc", clair.erreurTexte, "#FFFFFF", 5.99],
    ["Blanc sur Vital Red", "#FFFFFF", marque.rouge, 4.21],
    ["Vital Red sur Midnight Navy", marque.rouge, marque.navy, 3.9],
    ["Blanc sur Léman Blue", "#FFFFFF", marque.bleu, 2.96],
    ["Léman Blue sur blanc", marque.bleu, "#FFFFFF", 2.96],
    ["Vital Red sur Léman Blue", marque.rouge, marque.bleu, 1.42],
  ];

  it.each(tableau)("%s", (_nom, avantPlan, arrierePlan, attendu) => {
    const mesure = rapportContraste(avantPlan, arrierePlan);
    expect(Math.abs(mesure - attendu)).toBeLessThan(0.011);
  });

  it("Slate Grey sur blanc fait 3,14 : réservé aux icônes, jamais au petit texte", () => {
    expect(rapportContraste(ajouts.couleurs.clair.inactif, "#FFFFFF")).toBeCloseTo(3.14, 2);
  });
});

describe("chaque rôle de texte respecte 4,5 sur son fond, dans les deux thèmes", () => {
  type Paire = [string, string, string];
  const themes = { sombre, clair } as const;

  for (const [nomTheme, theme] of Object.entries(themes)) {
    const paires: Paire[] = [
      ["texte sur fond", theme.texte, theme.fond],
      ["texte sur surface", theme.texte, theme.surface],
      ["texte secondaire sur fond", theme.texteSecondaire, theme.fond],
      ["texte secondaire sur surface", theme.texteSecondaire, theme.surface],
      ["erreur sur fond", theme.erreurTexte, theme.fond],
      ["erreur sur surface", theme.erreurTexte, theme.surface],
      ["lien et onglet actif sur fond", theme.actif, theme.fond],
      ["lien et onglet actif sur surface", theme.actif, theme.surface],
      ["libellé de bouton", theme.surAction, theme.action],
      ["libellé de bouton appuyé", theme.surAction, theme.actionAppuyee],
      ["logo sur fond", ajouts.couleurs[nomTheme as "sombre" | "clair"].logo, theme.fond],
    ];
    it.each(paires)(`thème ${nomTheme} : %s`, (_nom, avantPlan, arrierePlan) => {
      expect(rapportContraste(avantPlan, arrierePlan)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("l'écran de séance (fond bleu) est lisible : texte et bouton", () => {
    expect(rapportContraste(seance.texte, seance.fond)).toBeGreaterThanOrEqual(4.5);
    expect(rapportContraste(seance.surAction, seance.action)).toBeGreaterThanOrEqual(4.5);
  });

  it("les icônes inactives atteignent 3 sur le fond de chaque thème", () => {
    expect(rapportContraste(ajouts.couleurs.sombre.inactif, sombre.fond)).toBeGreaterThanOrEqual(3);
    expect(rapportContraste(ajouts.couleurs.clair.inactif, clair.fond)).toBeGreaterThanOrEqual(3);
  });
});
