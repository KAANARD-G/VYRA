/**
 * Règles du projet, vérifiées sur le code source :
 *  1. aucune couleur ni longueur écrite en dur en dehors de src/theme/theme.ts ;
 *  2. le nom de la marque n'est écrit qu'à un seul endroit (src/personnaliser.ts).
 *
 * Limite connue : une valeur numérique écrite dans un style en ligne (par exemple
 * style={{ width: 20 }}) n'est pas détectée. La relecture reste nécessaire.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

const racine = join(import.meta.dirname, "..");

const FICHIERS_DE_JETONS = ["src/theme/theme.ts", "src/theme/css.ts", "src/theme/contraste.ts"];

function lister(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((entree) => {
    const chemin = join(dossier, entree.name);
    return entree.isDirectory() ? lister(chemin) : [chemin];
  });
}

function relatif(chemin: string): string {
  return relative(racine, chemin).split(sep).join("/");
}

const estTest = (chemin: string) => /\.test\.tsx?$/.test(chemin);

const fichiersSource = [
  ...lister(join(racine, "src")).filter((f) => /\.(ts|tsx|css)$/.test(f)),
  join(racine, "index.html"),
  join(racine, "app/index.html"),
].filter((f) => !estTest(f));

function sansCommentaires(texte: string): string {
  return texte.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
}

function contenu(chemin: string): string {
  return readFileSync(chemin, "utf8");
}

describe("aucune valeur de design en dur", () => {
  const aVerifier = fichiersSource.filter((f) => !FICHIERS_DE_JETONS.includes(relatif(f)));

  it("regarde bien des fichiers", () => {
    expect(aVerifier.length).toBeGreaterThan(5);
    expect(aVerifier.map(relatif)).toContain("src/theme/base.css");
  });

  it.each(aVerifier.map((f) => [relatif(f), f] as const))("%s : pas de couleur écrite à la main", (_nom, chemin) => {
    const texte = sansCommentaires(contenu(chemin));
    const hexa = texte.match(/#[0-9a-fA-F]{3,8}\b/g)?.filter((m) => [4, 5, 7, 9].includes(m.length)) ?? [];
    const fonctions = texte.match(/\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/g) ?? [];
    expect([...hexa, ...fonctions]).toEqual([]);
  });

  it.each(aVerifier.map((f) => [relatif(f), f] as const))("%s : pas de taille ni de marge écrite à la main", (_nom, chemin) => {
    const texte = sansCommentaires(contenu(chemin));
    const longueurs = texte.match(/(?<![\w.#-])-?\d*\.?\d+(?:px|rem|em|pt|ch|cm|mm)\b/g) ?? [];
    const nonNulles = longueurs.filter((m) => Number.parseFloat(m) !== 0);
    expect(nonNulles).toEqual([]);
  });
});

describe("le nom de la marque est écrit à un seul endroit", () => {
  const aVerifier = fichiersSource.filter((f) => relatif(f) !== "src/personnaliser.ts");

  it.each(aVerifier.map((f) => [relatif(f), f] as const))("%s : n'écrit pas le nom en toutes lettres", (_nom, chemin) => {
    expect(contenu(chemin)).not.toContain("VYRA");
  });
});
