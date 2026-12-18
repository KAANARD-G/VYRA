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

  it("le fond sombre est le bleu cobalt, le fond clair est blanc et le fond de l'accueil clair est le jaune citron", () => {
    expect(sombre.fond).toBe(marque.cobalt);
    expect(clair.fond).toBe(marque.blanc);
    expect(clair.fondAccueil).toBe(marque.citron);
  });

  it("le rose n'existe que dans le thème clair, pour la prochaine séance", () => {
    expect(clair.prochaine).toBe(marque.rose);
    const rose = marque.rose.toLowerCase();
    const emplois = (theme: Record<string, string>) => Object.values(theme).filter((c) => c.toLowerCase() === rose);
    expect(emplois(clair)).toHaveLength(1);
    expect(emplois(sombre)).toHaveLength(0);
  });

  it("aucun rôle de couleur n'est rouge ou rosé hors de la prochaine séance : un conflit ou une erreur n'est jamais rose", () => {
    for (const theme of [clair, sombre]) {
      expect(theme.erreurTexte).toBe(theme.texte);
      expect(theme.placeManque).toBe(theme.texte);
    }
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

describe("contrastes de la palette, recalculés depuis les jetons", () => {
  const tableau: [string, string, string, number][] = [
    ["Bleu cobalt sur jaune citron", marque.cobalt, marque.citron, 7.15],
    ["Bleu cobalt sur blanc", marque.cobalt, marque.blanc, 9.25],
    ["Blanc sur bleu cobalt", marque.blanc, marque.cobalt, 9.25],
    ["Jaune citron sur bleu cobalt", marque.citron, marque.cobalt, 7.15],
    ["Blanc sur rose vif : seulement dès 24 px, ou 19 px en gras", marque.blanc, marque.rose, 3.94],
    ["Texte secondaire clair sur blanc", clair.texteSecondaire, clair.fond, 5.47],
    ["Texte secondaire clair sur la surface", clair.texteSecondaire, clair.surface, 4.95],
    ["Texte secondaire sombre sur cobalt", sombre.texteSecondaire, sombre.fond, 6.83],
    ["Texte secondaire sombre sur la surface", sombre.texteSecondaire, sombre.surface, 9.02],
    ["Blanc sur bouton appuyé clair", clair.surAction, clair.actionAppuyee, 12.22],
    ["Bleu cobalt sur bouton appuyé sombre", sombre.surAction, sombre.actionAppuyee, 6.07],
  ];

  it.each(tableau)("%s", (_nom, avantPlan, arrierePlan, attendu) => {
    const mesure = rapportContraste(avantPlan, arrierePlan);
    expect(Math.abs(mesure - attendu)).toBeLessThan(0.011);
  });

  it("les couleurs interdites ensemble restent hors de portée des rôles : pas de rose sur cobalt, de jaune sur blanc, de blanc sur jaune", () => {
    expect(rapportContraste(marque.rose, marque.cobalt)).toBeLessThan(3);
    expect(rapportContraste(marque.citron, marque.blanc)).toBeLessThan(1.5);
    expect(rapportContraste(marque.blanc, marque.citron)).toBeLessThan(1.5);
  });

  it("le texte et le texte secondaire de l'accueil respectent 4,5 sur son fond, dans les deux thèmes", () => {
    for (const theme of [clair, sombre]) {
      expect(rapportContraste(theme.texte, theme.fondAccueil)).toBeGreaterThanOrEqual(4.5);
      expect(rapportContraste(theme.texteSecondaireAccueil, theme.fondAccueil)).toBeGreaterThanOrEqual(4.5);
      expect(rapportContraste(theme.texte, theme.bandeAccueil)).toBeGreaterThanOrEqual(4.5);
      expect(rapportContraste(theme.texteSecondaireAccueil, theme.bandeAccueil)).toBeGreaterThanOrEqual(4.5);
      expect(rapportContraste(theme.ligneAccueil, theme.fondAccueil)).toBeGreaterThanOrEqual(3);
    }
  });

  it("la prochaine séance : texte lisible sur son fond (rose : texte large seulement)", () => {
    expect(rapportContraste(clair.surProchaine, clair.prochaine)).toBeGreaterThanOrEqual(3.9);
    expect(rapportContraste(sombre.surProchaine, sombre.prochaine)).toBeGreaterThanOrEqual(4.5);
  });

  it("l'icône inactive claire (cobalt clair) atteint 3 sur blanc", () => {
    expect(rapportContraste(ajouts.couleurs.clair.inactif, clair.fond)).toBeGreaterThanOrEqual(3);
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

describe("le QR code", () => {
  it("garde du sombre sur du clair, assez contrasté pour qu'un téléphone le lise, quel que soit le thème", () => {
    expect(rapportContraste(ajouts.qr.module, ajouts.qr.fond)).toBeGreaterThanOrEqual(7);
    expect(rapportContraste(ajouts.qr.module, ajouts.qr.fond)).toBe(rapportContraste(clair.texte, clair.fond));
  });
});

describe("contrastes des composants, dans les deux thèmes", () => {
  const themes = [
    ["sombre", sombre],
    ["clair", clair],
  ] as const;

  it.each(themes)("thème %s : le contour d'un champ atteint 3 sur le fond et sur la surface", (_nom, c) => {
    expect(rapportContraste(c.texteSecondaire, c.fond)).toBeGreaterThanOrEqual(3);
    expect(rapportContraste(c.texteSecondaire, c.surface)).toBeGreaterThanOrEqual(3);
  });

  it.each(themes)("thème %s : le texte d'un bloc de semaine respecte 4,5 sur son bloc", (_nom, c) => {
    expect(rapportContraste(c.texte, c.cours)).toBeGreaterThanOrEqual(4.5);
    expect(rapportContraste(c.surSport, c.sport)).toBeGreaterThanOrEqual(4.5);
    expect(rapportContraste(c.texte, c.fond)).toBeGreaterThanOrEqual(4.5);
    expect(rapportContraste(c.examen, c.fond)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(themes)("thème %s : le contour d'une proposition et d'un conflit atteint 3 sur le fond", (_nom, c) => {
    expect(rapportContraste(c.texte, c.fond)).toBeGreaterThanOrEqual(3);
    expect(rapportContraste(c.placeManque, c.fond)).toBeGreaterThanOrEqual(3);
  });

  it.each(themes)("thème %s : le texte d'une erreur et d'un bouton « supprimer » respecte 4,5", (_nom, c) => {
    expect(rapportContraste(c.erreurTexte, c.fond)).toBeGreaterThanOrEqual(4.5);
    expect(rapportContraste(c.erreurTexte, c.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(themes)("thème %s : le point de la semaine en cours se voit sur le fond", (_nom, c) => {
    expect(rapportContraste(c.placeLarge, c.fond)).toBeGreaterThanOrEqual(3);
    expect(rapportContraste(c.placeJuste, c.fond)).toBeGreaterThanOrEqual(3);
  });

  it("un jour de semaine tient dans la grille : la hauteur d'une heure grandit avec l'écran", () => {
    const { semaineHeure } = ajouts.composants;
    expect(semaineHeure.mobile).toBeLessThan(semaineHeure.tablette);
    expect(semaineHeure.tablette).toBeLessThan(semaineHeure.bureau);
  });
});
