import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const t = fr.importer;

// Lundi 15 mars 2027, 08:00 à Zurich.
const MAINTENANT = new Date("2027-03-15T07:00:00Z");

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich" });
// Le moteur de lecture de texte s'installe puis lit : quelques secondes, et plus sur une machine lente.
test.setTimeout(90_000);

/**
 * Un horaire entièrement inventé, écrit par `outils/horaires-pdf.ts` : une capture d'écran par périodes (heures de début
 * à gauche, aucune heure de fin) et un PDF qui ne contient que cette image.
 */
const fichier = (nom: string, mimeType: string) => ({
  name: nom,
  mimeType,
  buffer: readFileSync(resolve(import.meta.dirname, "fixtures", nom)),
});
const IMAGE = () => fichier("horaire-periodes.png", "image/png");
const PDF_IMAGE = () => fichier("horaire-periodes.pdf", "application/pdf");

/**
 * Firefox écrit cet avertissement quand pdf.js travaille : il vient de la bibliothèque, le résultat est juste, et il
 * n'existe ni dans Chromium ni dans WebKit. On le met de côté, et seulement lui : toute autre erreur fait échouer le test.
 */
const sansAvertissementDeFirefox = (messages: readonly string[]): string[] =>
  messages.filter((m) => !m.includes("microtasks on this page was reordered"));

async function ouvrir(page: Page) {
  const surveillance = await surveiller(page);
  await page.clock.setFixedTime(MAINTENANT);
  await page.goto("/app/#/importer");
  await expect(page.getByRole("heading", { level: 1, name: t.titre })).toBeVisible();
  await page.evaluate(async () => document.fonts.ready);
  return surveillance;
}

// La lecture est automatique : une lettre peut être fausse. On vérifie les jours et les heures, que les cases donnent
// sans lecture de texte, et les titres assez longs pour être sûrs.
const COURS_ATTENDUS = [
  /^Analyse.*, Lundi 08:15 à 09:50, chaque semaine$/,
  /^Pro.*, Lundi 10:10 à 10:55, chaque semaine$/,
  /^Algèbre linéaire, Mardi 10:10 à 11:45, chaque semaine$/,
  /^Chimie générale, Mercredi 08:15 à 09:00, chaque semaine$/,
  /^Statistiques, Mercredi 10:10 à 10:55, chaque semaine$/,
  /^Physique, Jeudi 13:00 à 14:35, chaque semaine$/,
  /^Examen de biologie, Vendredi 08:15 à 09:50, chaque semaine$/,
];

async function verifierLApercu(page: Page): Promise<void> {
  await expect(page.getByText(t.resume(7))).toBeVisible({ timeout: 75_000 });
  const lignes = await page.getByRole("list", { name: t.liste }).getByRole("listitem").allInnerTexts();
  expect(lignes).toHaveLength(7);
  for (const attendu of COURS_ATTENDUS) expect(lignes.some((l) => attendu.test(l.trim()))).toBe(true);
  // On dit que le texte est reconnu par un programme, et que les heures de fin sont devinées.
  await expect(page.getByText(t.avertissements["image-reconnue"]())).toBeVisible();
  await expect(page.getByText(t.avertissements["image-fins-devinees"](45))).toBeVisible();
  await expect(page.getByText(t.avertissements["pdf-chaque-semaine"]())).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Examen de biologie/ })).toBeChecked();
}

test.describe("importer une image d'horaire, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("une capture d'écran est lue : jours, heures de début, fins devinées", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrir(page);
    await page.locator("#fichier-ics").setInputFiles(IMAGE());
    await expect(page.getByRole("status").filter({ hasText: t.lectureImage })).toBeVisible();
    await verifierLApercu(page);

    await page.getByRole("button", { name: t.enregistrer(7) }).click();
    await expect(page.getByRole("status").filter({ hasText: t.fait(7) })).toBeVisible();
    // Rien n'est chargé ailleurs que sur le site, et aucune règle de sécurité n'est enfreinte.
    expect(sansAvertissementDeFirefox(erreurs)).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("un PDF qui ne contient qu'une image est lu de la même façon", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrir(page);
    await page.locator("#fichier-ics").setInputFiles(PDF_IMAGE());
    await verifierLApercu(page);
    expect(sansAvertissementDeFirefox(erreurs)).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("une image qui n'est pas un horaire est refusée, sans rien enregistrer", async ({ page }) => {
    const { erreurs } = await ouvrir(page);
    // Un carré blanc de 8 pixels : une image valide, sans horaire.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAFUlEQVR4nGP8//8/AzbAhFV00EoAAFbUAw037MyjAAAAAElFTkSuQmCC";
    await page.locator("#fichier-ics").setInputFiles({ name: "blanc.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await expect(page.getByRole("alert")).toHaveText(t.refus["aucun-cours"], { timeout: 75_000 });
    await expect(page.getByRole("button", { name: /^Enregistrer/ })).toHaveCount(0);
    expect(sansAvertissementDeFirefox(erreurs)).toEqual([]);
  });

  test("un fichier .png qui n'est pas une image est refusé", async ({ page }) => {
    await ouvrir(page);
    await page
      .locator("#fichier-ics")
      .setInputFiles({ name: "faux.png", mimeType: "image/png", buffer: Buffer.from("pas une image", "utf8") });
    await expect(page.getByRole("alert")).toHaveText(t.refus.illisible, { timeout: 30_000 });
  });
});

for (const [nomEcran, viewport] of [
  ["mobile", { width: 390, height: 844 }],
  ["ordinateur", { width: 1280, height: 800 }],
] as const) {
  for (const colorScheme of ["dark", "light"] as const) {
    test.describe(`accessibilité de l'import d'image, ${nomEcran}, ${colorScheme}`, () => {
      test.use({ viewport, colorScheme });

      test("l'aperçu d'une image est sans défaut détecté par axe et sans débordement", async ({ page }) => {
        await ouvrir(page);
        await page.locator("#fichier-ics").setInputFiles(IMAGE());
        await expect(page.getByText(t.resume(7))).toBeVisible({ timeout: 75_000 });
        const resultat = await new AxeBuilder({ page }).analyze();
        expect(resultat.violations.map((v) => v.id)).toEqual([]);
        const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(deborde).toBe(false);
      });
    });
  }
}
