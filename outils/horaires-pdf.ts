/**
 * Fabrique les PDF d'horaire inventés des tests (`e2e/fixtures/`). Les cours, les salles et les noms sont
 * imaginaires. Chromium écrit les PDF : le texte y est du vrai texte, comme dans un horaire d'école.
 * À lancer à la main si une mise en page change : VYRA_CHROMIUM=/opt/pw-browsers/chromium node --experimental-strip-types outils/horaires-pdf.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { chromium } from "@playwright/test";

const dossier = resolve(import.meta.dirname, "../e2e/fixtures");
mkdirSync(dossier, { recursive: true });

const STYLE = `<style>
  body { font-family: Helvetica, Arial, sans-serif; font-size: 11px; margin: 24px; }
  h1 { font-size: 16px; margin: 0 0 12px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #888; padding: 6px; vertical-align: top; text-align: left; }
  th { background: #eee; }
  td small { display: block; color: #555; }
  p, li { margin: 4px 0; }
</style>`;

/** Grille : un jour par colonne, chaque cours porte son horaire. */
const GRILLE = `<h1>Horaire du semestre de printemps (exemple inventé)</h1>
<table>
  <tr><th>Lundi</th><th>Mardi</th><th>Mercredi</th><th>Jeudi</th><th>Vendredi</th></tr>
  <tr>
    <td>08:15 - 10:00<small>Analyse I</small><small>Salle A1</small></td>
    <td>10:15 - 12:00<small>Algèbre linéaire</small><small>Salle B2</small></td>
    <td>08:15 - 10:00<small>Chimie générale</small></td>
    <td>14:15 - 16:00<small>Physique</small></td>
    <td>08:15 - 10:00<small>Examen de biologie</small></td>
  </tr>
  <tr>
    <td>14:15 - 16:00<small>Programmation</small></td>
    <td></td>
    <td>10:15 - 12:00<small>Statistiques</small></td>
    <td></td>
    <td></td>
  </tr>
</table>`;

/** Grille : les heures à gauche, les cours dans les colonnes. */
const GRILLE_HEURES = `<h1>Mon horaire (exemple inventé)</h1>
<table>
  <tr><th>Heures</th><th>Lundi</th><th>Mardi</th><th>Mercredi</th><th>Jeudi</th><th>Vendredi</th></tr>
  <tr><td>08h15 - 10h00</td><td>Analyse I</td><td></td><td>Chimie générale</td><td></td><td>Examen de biologie</td></tr>
  <tr><td>10h15 - 12h00</td><td></td><td>Algèbre linéaire</td><td>Statistiques</td><td></td><td></td></tr>
  <tr><td>14h15 - 16h00</td><td>Programmation</td><td></td><td></td><td>Physique</td><td></td></tr>
</table>`;

/** Liste : un titre par jour, un cours par ligne. */
const LISTE = `<h1>Mon planning de la semaine (exemple inventé)</h1>
<h2>Lundi</h2>
<p>08:15 - 10:00 Analyse I</p>
<p>14:15 - 16:00 Programmation</p>
<h2>Mardi</h2>
<p>10:15 - 12:00 Algèbre linéaire</p>
<h2>Mercredi</h2>
<p>08:15 - 10:00 Chimie générale</p>
<p>10:15 - 12:00 Statistiques</p>
<h2>Jeudi</h2>
<p>14:15 - 16:00 Physique</p>
<h2>Vendredi</h2>
<p>08:15 - 10:00 Examen de biologie</p>`;

/** Une image seule : aucun texte, comme un scan. */
const IMAGE = `<canvas id="c" width="600" height="300"></canvas>
<script>
  const ctx = document.getElementById("c").getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, 600, 300);
  ctx.fillStyle = "#000"; ctx.font = "24px sans-serif"; ctx.fillText("Lundi 08:15 - 10:00 Analyse I", 20, 60);
  const img = new Image(); img.src = document.getElementById("c").toDataURL(); img.id = "i";
  document.body.append(img); document.getElementById("c").remove();
</script>`;

const FICHIERS: readonly [string, string][] = [
  ["horaire-grille.pdf", GRILLE],
  ["horaire-grille-heures.pdf", GRILLE_HEURES],
  ["horaire-liste.pdf", LISTE],
  ["horaire-image.pdf", IMAGE],
];

const navigateur = await chromium.launch({ executablePath: process.env.VYRA_CHROMIUM ?? "" });
try {
  for (const [nom, corps] of FICHIERS) {
    const page = await navigateur.newPage();
    await page.setContent(`<!doctype html><html lang="fr"><meta charset="utf-8">${STYLE}<body>${corps}</body></html>`);
    if (nom === "horaire-image.pdf") await page.waitForSelector("#i");
    writeFileSync(resolve(dossier, nom), await page.pdf({ format: "A4", landscape: true, printBackground: false }));
    await page.close();
  }
} finally {
  await navigateur.close();
}
