import { describe, expect, it } from "vitest";

import { enKebab, enRem, genererCssTheme } from "./css.ts";
import { ajouts, couleurs, duree, texte } from "./theme.ts";

const css = genererCssTheme({ base: "/" });

describe("conversions", () => {
  it("convertit les pixels en rem sur une base de 16", () => {
    expect(enRem(16)).toBe("1rem");
    expect(enRem(24)).toBe("1.5rem");
    expect(enRem(13)).toBe("0.8125rem");
    expect(enRem(0)).toBe("0");
  });

  it("écrit les noms de variables en minuscules séparées par des tirets", () => {
    expect(enKebab("fondModal")).toBe("fond-modal");
    expect(enKebab("texteSecondaire")).toBe("texte-secondaire");
    expect(enKebab("chiffreXL")).toBe("chiffre-xl");
  });
});

describe("CSS généré", () => {
  it("est identique à chaque appel", () => {
    expect(genererCssTheme({ base: "/" })).toBe(css);
  });

  it("ne contient ni valeur indéfinie ni nombre invalide", () => {
    expect(css).not.toMatch(/undefined|NaN|\[object/);
  });

  it("définit chaque rôle de couleur pour le thème sombre (par défaut) et le thème clair", () => {
    for (const role of Object.keys(couleurs.sombre)) {
      expect(css).toContain(`--couleur-${enKebab(role)}:`);
    }
    for (const [role, valeur] of Object.entries(couleurs.clair)) {
      expect(css).toContain(`--couleur-${enKebab(role)}: ${valeur};`);
    }
    expect(css).toContain("--couleur-fond: #03203D;");
  });

  it("suit le réglage du téléphone, et sombre par défaut", () => {
    expect(css).toContain("color-scheme: dark;");
    expect(css).toContain("@media (prefers-color-scheme: light)");
    expect(css).toContain(":root:not([data-theme])");
    expect(css).toContain(':root[data-theme="sombre"]');
    expect(css).toContain(':root[data-theme="clair"]');
  });

  it("écrit les styles de texte avec l'approche en em", () => {
    const [taille, , approche] = texte.titre1;
    expect(css).toContain(`--texte-titre1-approche: ${Number((approche / taille).toFixed(4))}em;`);
    expect(css).toContain("font-variant-numeric: tabular-nums;");
  });

  it("règle la mise en page sur les deux points de rupture de la charte", () => {
    expect(css).toContain(`@media (min-width: ${ajouts.rupture.tablette}px)`);
    expect(css).toContain(`@media (min-width: ${ajouts.rupture.bureau}px)`);
  });

  it("écrit les mesures des composants, avec la hauteur d'une heure qui grandit avec l'écran", () => {
    const { semaineHeure } = ajouts.composants;
    expect(css).toContain(`--semaine-heure: ${enRem(semaineHeure.mobile)};`);
    expect(css).toContain(`--semaine-heure: ${enRem(semaineHeure.tablette)};`);
    expect(css).toContain(`--semaine-heure: ${enRem(semaineHeure.bureau)};`);
    expect(css).toContain("--chargement-delai: 400ms;");
    expect(css).toContain("--champ-contour-erreur: 2px;");
  });

  it("cache les éléments « masque-mobile » sous la tablette et les montre au-dessus", () => {
    expect(css).toMatch(/\.masque-mobile \{\n {2}display: none;\n\}/);
    const apresTablette = css.slice(css.indexOf(`min-width: ${ajouts.rupture.tablette}px`));
    expect(apresTablette).toMatch(/\.masque-mobile \{\n {4}display: block;/);
  });

  it("réduit tous les mouvements à un fondu si le téléphone le demande", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain(`--duree-deplacement: ${ajouts.fonduReduit}ms;`);
    expect(css).toContain(`--duree-deplacement: ${duree.deplacement}ms;`);
  });

  it("charge les polices depuis le projet, jamais depuis un autre site", () => {
    expect(css).toContain('url("/polices/space-grotesk-700.woff2")');
    expect(css).toContain('url("/polices/inter-variable.woff2")');
    expect(css).not.toMatch(/https?:\/\//);
  });

  it("tient compte du dossier de publication", () => {
    expect(genererCssTheme({ base: "/VYRA/" })).toContain('url("/VYRA/polices/space-grotesk-700.woff2")');
  });
});
