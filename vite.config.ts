import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { pluginVyra } from "./outils/plugin-vyra.ts";

const racine = import.meta.dirname;

/** VYRA_BASE permet de publier ailleurs qu'à la racine d'un domaine (ex. "/VYRA/"). */
function normaliserBase(valeur: string | undefined): string {
  const brut = (valeur ?? "/").trim();
  const avecDebut = brut.startsWith("/") ? brut : `/${brut}`;
  return avecDebut.endsWith("/") ? avecDebut : `${avecDebut}/`;
}

const base = normaliserBase(process.env.VYRA_BASE);

/**
 * La règle de sécurité du navigateur (Content-Security-Policy) vit dans netlify.toml. On la lit ici
 * pour que l'aperçu local et les tests du navigateur appliquent exactement la même règle qu'en ligne.
 */
function lireCsp(): string {
  const toml = readFileSync(resolve(racine, "netlify.toml"), "utf8");
  const trouve = /Content-Security-Policy\s*=\s*"([^"]+)"/.exec(toml)?.[1];
  if (trouve === undefined) {
    throw new Error("Content-Security-Policy introuvable dans netlify.toml.");
  }
  return trouve;
}

export default defineConfig({
  base,
  // La galerie des composants (/app/#composants) sert à relire le style : elle n'est pas publiée en production.
  define: {
    __GALERIE__: JSON.stringify(process.env.CONTEXT !== "production"),
    __VERSION__: JSON.stringify((JSON.parse(readFileSync(resolve(racine, "package.json"), "utf8")) as { version: string }).version),
  },
  plugins: [react(), pluginVyra({ base, contexte: process.env.CONTEXT })],
  preview: { headers: { "Content-Security-Policy": lireCsp() } },
  build: {
    rolldownOptions: {
      input: {
        site: resolve(racine, "index.html"),
        app: resolve(racine, "app/index.html"),
        confidentialite: resolve(racine, "confidentialite/index.html"),
        aide: resolve(racine, "aide/index.html"),
      },
    },
  },
});
