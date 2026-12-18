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

export default defineConfig({
  base,
  plugins: [react(), pluginVyra({ base, contexte: process.env.CONTEXT })],
  build: {
    rolldownOptions: {
      input: {
        site: resolve(racine, "index.html"),
        app: resolve(racine, "app/index.html"),
      },
    },
  },
});
