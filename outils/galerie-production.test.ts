/**
 * La galerie des composants sert à relire le style : elle ne doit pas partir en production.
 * Ce test construit le site comme Netlify le fait pour `main` (CONTEXT=production) et vérifie
 * que le texte de la galerie n'apparaît dans aucun fichier produit.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { galerie } from "../src/textes/galerie.ts";

const racine = join(import.meta.dirname, "..");
const sortie = mkdtempSync(join(tmpdir(), "galerie-prod-"));

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(dossier, e.name)) : [join(dossier, e.name)]));
}

function construire(contexte: string): string[] {
  const dossier = mkdtempSync(join(sortie, `${contexte}-`));
  execFileSync("npx", ["vite", "build", "--outDir", dossier, "--emptyOutDir"], {
    cwd: racine,
    env: { ...process.env, CONTEXT: contexte },
    stdio: "pipe",
  });
  return fichiers(dossier).filter((f) => /\.(js|css|html)$/.test(f));
}

afterAll(() => {
  rmSync(sortie, { recursive: true, force: true });
});

describe("galerie des composants et publication", () => {
  it("n'est pas dans la version de production", () => {
    const trouves = construire("production").filter((f) => readFileSync(f, "utf8").includes(galerie.intro));
    expect(trouves).toEqual([]);
  });

  it("est bien présente dans un aperçu de demande de fusion", () => {
    const trouves = construire("deploy-preview").filter((f) => readFileSync(f, "utf8").includes(galerie.intro));
    expect(trouves.length).toBeGreaterThan(0);
  });
});
