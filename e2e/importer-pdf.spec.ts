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

// Des PDF entièrement inventés, écrits par `outils/horaires-pdf.ts` : trois mises en page et une image sans texte (la lecture des images est dans `importer-image.spec.ts`).
const pdf = (nom: string) => ({
  name: nom,
  mimeType: "application/pdf",
  buffer: readFileSync(resolve(import.meta.dirname, "fixtures", nom)),
});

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

const COURS_ATTENDUS = [
  "Analyse I, Lundi 08:15 à 10:00, chaque semaine",
  "Programmation, Lundi 14:15 à 16:00, chaque semaine",
  "Algèbre linéaire, Mardi 10:15 à 12:00, chaque semaine",
  "Chimie générale, Mercredi 08:15 à 10:00, chaque semaine",
  "Statistiques, Mercredi 10:15 à 12:00, chaque semaine",
  "Physique, Jeudi 14:15 à 16:00, chaque semaine",
  "Examen de biologie, Vendredi 08:15 à 10:00, chaque semaine",
];

test.describe("importer un PDF d'horaire, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  for (const nom of ["horaire-grille.pdf", "horaire-grille-heures.pdf", "horaire-liste.pdf"]) {
    test(`${nom} : les sept cours sont lus, avec leur jour et leurs heures`, async ({ page }) => {
      const { erreurs, hotesExternes } = await ouvrir(page);
      await page.locator("#fichier-ics").setInputFiles(pdf(nom));

      await expect(page.getByText(t.resume(7))).toBeVisible();
      const liste = page.getByRole("list", { name: t.liste });
      await expect(liste.getByRole("listitem")).toHaveCount(7);
      for (const cours of COURS_ATTENDUS) await expect(liste.getByText(cours, { exact: true })).toBeVisible();
      // Un PDF n'a pas de dates : on le dit, et le titre « Examen » est proposé comme examen.
      await expect(page.getByText(t.avertissements["pdf-chaque-semaine"]())).toBeVisible();
      await expect(page.getByRole("checkbox", { name: /Examen de biologie/ })).toBeChecked();

      await page.getByRole("button", { name: t.enregistrer(7) }).click();
      await expect(page.getByRole("status").filter({ hasText: t.fait(7) })).toBeVisible();
      expect(sansAvertissementDeFirefox(erreurs)).toEqual([]);
      expect(hotesExternes).toEqual([]);
    });
  }

  test("un PDF enregistré remplace l'exemple et apparaît dans l'horaire", async ({ page }) => {
    await ouvrir(page);
    await page.locator("#fichier-ics").setInputFiles(pdf("horaire-liste.pdf"));
    await page.getByRole("button", { name: t.enregistrer(7) }).click();
    await page.getByRole("link", { name: t.voirHoraire }).click();
    const liste = page.getByRole("list", { name: fr.horaire.liste });
    await expect(liste.getByText("Analyse I")).toBeVisible();
    await expect(liste.getByText("Physique")).toBeVisible();
  });

  test("un PDF qui est une image sans horaire est lu, puis refusé avec une phrase claire, sans rien enregistrer", async ({ page }) => {
    test.setTimeout(60_000);
    const { erreurs } = await ouvrir(page);
    await page.locator("#fichier-ics").setInputFiles(pdf("horaire-image.pdf"));
    await expect(page.getByRole("alert")).toHaveText(t.refus["aucun-cours"], { timeout: 45_000 });
    await expect(page.getByRole("button", { name: /^Enregistrer/ })).toHaveCount(0);
    expect(sansAvertissementDeFirefox(erreurs)).toEqual([]);
  });

  test("un fichier .pdf qui n'est pas un PDF est refusé", async ({ page }) => {
    await ouvrir(page);
    await page
      .locator("#fichier-ics")
      .setInputFiles({ name: "faux.pdf", mimeType: "application/pdf", buffer: Buffer.from("Lundi 08:15 - 10:00 Cours", "utf8") });
    await expect(page.getByRole("alert")).toHaveText(t.refus["pas-un-pdf"]);
  });

  test("un PDF sans horaire reconnu est refusé", async ({ page }) => {
    await ouvrir(page);
    // Un PDF minimal et valide, avec un seul texte sans heure.
    const objets = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
      "<< /Length 44 >>\nstream\nBT /F1 14 Tf 20 100 Td (Rapport annuel) Tj ET\nendstream",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ];
    let corps = "%PDF-1.4\n";
    const positions: number[] = [];
    objets.forEach((o, i) => {
      positions.push(corps.length);
      corps += `${String(i + 1)} 0 obj\n${o}\nendobj\n`;
    });
    const xref = corps.length;
    corps += `xref\n0 ${String(objets.length + 1)}\n0000000000 65535 f \n${positions.map((p) => `${String(p).padStart(10, "0")} 00000 n \n`).join("")}`;
    corps += `trailer\n<< /Size ${String(objets.length + 1)} /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`;
    await page
      .locator("#fichier-ics")
      .setInputFiles({ name: "rapport.pdf", mimeType: "application/pdf", buffer: Buffer.from(corps, "latin1") });
    await expect(page.getByRole("alert")).toHaveText(t.refus["aucun-cours"]);
  });

  test("un fichier .ics fonctionne toujours à côté des PDF", async ({ page }) => {
    await ouvrir(page);
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      "UID:a@exemple.invalide",
      "DTSTAMP:20270101T000000Z",
      "DTSTART;TZID=Europe/Zurich:20270315T081500",
      "DTEND;TZID=Europe/Zurich:20270315T100000",
      "RRULE:FREQ=WEEKLY",
      "SUMMARY:Cours A",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n");
    await page.locator("#fichier-ics").setInputFiles({ name: "horaire.ics", mimeType: "text/calendar", buffer: Buffer.from(ics, "utf8") });
    await expect(page.getByText(t.resume(1))).toBeVisible();
  });
});

for (const [nomEcran, viewport] of [
  ["mobile", { width: 390, height: 844 }],
  ["ordinateur", { width: 1280, height: 800 }],
] as const) {
  for (const colorScheme of ["dark", "light"] as const) {
    test.describe(`accessibilité de l'import PDF, ${nomEcran}, ${colorScheme}`, () => {
      test.use({ viewport, colorScheme });

      test("l'aperçu d'un PDF est sans défaut détecté par axe et sans débordement", async ({ page }) => {
        await ouvrir(page);
        await page.locator("#fichier-ics").setInputFiles(pdf("horaire-grille.pdf"));
        await expect(page.getByText(t.resume(7))).toBeVisible();
        const resultat = await new AxeBuilder({ page }).analyze();
        expect(resultat.violations.map((v) => v.id)).toEqual([]);
        const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        expect(deborde).toBe(false);
      });
    });
  }
}
