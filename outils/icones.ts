/**
 * Dessine les icônes en PNG (installation sur téléphone) à partir du symbole du code.
 * À relancer seulement si le symbole ou les couleurs de la marque changent :
 *
 *   VYRA_CHROMIUM=/chemin/du/navigateur node --experimental-strip-types outils/icones.ts
 *
 * Les PNG sont dans public/icones/ et sont versionnés : la construction ne lance pas ce script.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { chromium } from "@playwright/test";

import { iconeSvg } from "../src/marque/symbole.ts";
import { couleurs } from "../src/theme/theme.ts";

const TAILLES: readonly { readonly nom: string; readonly cote: number }[] = [
  { nom: "icone-192.png", cote: 192 },
  { nom: "icone-512.png", cote: 512 },
  { nom: "apple-touch-icon.png", cote: 180 },
];

const dossier = resolve(import.meta.dirname, "../public/icones");
mkdirSync(dossier, { recursive: true });

const svg = iconeSvg({ fond: couleurs.marque.cobalt, forme: couleurs.marque.blanc, point: couleurs.marque.citron });
const navigateur = await chromium.launch({ executablePath: process.env.VYRA_CHROMIUM ?? "" });
try {
  for (const { nom, cote } of TAILLES) {
    const page = await navigateur.newPage({ viewport: { width: cote, height: cote }, deviceScaleFactor: 1 });
    await page.setContent(
      `<!doctype html><body style="margin:0">${svg.replace("<svg ", `<svg width="${String(cote)}" height="${String(cote)}" `)}</body>`,
    );
    writeFileSync(resolve(dossier, nom), await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: cote, height: cote } }));
    await page.close();
  }
} finally {
  await navigateur.close();
}
