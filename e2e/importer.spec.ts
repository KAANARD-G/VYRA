import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const t = fr.importer;
const s = fr.semaine;

// Lundi 15 mars 2027, 08:00 à Zurich.
const MAINTENANT = new Date("2027-03-15T07:00:00Z");

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich" });

// Un calendrier entièrement inventé.
const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Exemple inventé//FR",
  "BEGIN:VEVENT",
  "UID:cours-a@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;TZID=Europe/Zurich:20270315T081500",
  "DTEND;TZID=Europe/Zurich:20270315T100000",
  "RRULE:FREQ=WEEKLY;UNTIL=20270620T215959Z",
  "SUMMARY:Cours A",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:cours-b@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;TZID=Europe/Zurich:20270316T131500",
  "DTEND;TZID=Europe/Zurich:20270316T150000",
  "RRULE:FREQ=WEEKLY;UNTIL=20270620T215959Z",
  "SUMMARY:<b>Cours B</b>",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:examen-1@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART:20270610T070000Z",
  "DTEND:20270610T090000Z",
  "SUMMARY:Examen final A",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:vacances@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;VALUE=DATE:20270405",
  "DTEND;VALUE=DATE:20270410",
  "SUMMARY:Vacances de Pâques",
  "END:VEVENT",
  "END:VCALENDAR",
  "",
].join("\r\n");

async function ouvrir(page: Page) {
  const surveillance = await surveiller(page);
  await page.clock.setFixedTime(MAINTENANT);
  await page.goto("/app/#/importer");
  await expect(page.getByRole("heading", { level: 1, name: t.titre })).toBeVisible();
  await page.evaluate(async () => document.fonts.ready);
  return surveillance;
}

const fichier = (texte: string, nom = "horaire.ics") => ({ name: nom, mimeType: "text/calendar", buffer: Buffer.from(texte, "utf8") });
const televerser = (page: Page, texte: string, nom?: string) => page.locator("#fichier-ics").setInputFiles(fichier(texte, nom));

test.describe("importer un calendrier, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("de l'aperçu à la semaine : cours répétés, examen proposé, vacances choisies", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrir(page);
    await expect(page.getByRole("button", { name: t.choisir })).toHaveClass(/bouton-principal/);
    await televerser(page, ICS);

    await expect(page.getByText(t.resume(3))).toBeVisible();
    // Un titre HTML reste du texte.
    await expect(page.getByText("<b>Cours B</b>, Mardi", { exact: false })).toBeVisible();
    await expect(page.locator("main b")).toHaveCount(0);
    // L'examen est reconnu et coché ; les vacances sont une journée entière à décider.
    const examen = page.getByRole("checkbox", { name: /Examen final A/ });
    await expect(examen).toBeChecked();
    await expect(page.getByLabel(/Vacances de Pâques/)).toHaveValue("ignorer");
    await page.getByLabel(/Vacances de Pâques/).selectOption("vacances");
    // Un seul bouton principal : enregistrer.
    await expect(page.locator(".bouton-principal")).toHaveCount(1);
    await page.getByRole("button", { name: t.enregistrer(3) }).click();
    await expect(page.getByRole("status").filter({ hasText: t.fait(3) })).toBeVisible();

    await page.getByRole("link", { name: t.voirSemaine }).click();
    await expect(page.getByRole("button", { name: /^Lundi, cours a de 08:15 à 10:00$/ })).toBeVisible();
    // Sans sport, la semaine le dit d'abord : on en ajoute trois.
    await expect(page.getByText(s.etats["sans-sport"])).toBeVisible();
    await page.getByRole("button", { name: fr.sports.commencer }).click();
    // La semaine de Pâques est une semaine de vacances.
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: s.suivanteLong }).click();
    await expect(page.getByText("Du 5 au 11 avril")).toBeVisible();
    await expect(page.getByText(s.etats.vacances)).toBeVisible();

    // Un rechargement retrouve tout.
    await page.reload();
    await expect(page.getByRole("button", { name: /^Lundi, cours a de 08:15 à 10:00$/ })).toBeVisible();
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("importer deux fois le même fichier remplace, il n'ajoute pas", async ({ page }) => {
    await ouvrir(page);
    await televerser(page, ICS);
    await page.getByRole("button", { name: t.enregistrer(3) }).click();
    await expect(page.getByRole("status").filter({ hasText: t.fait(3) })).toBeVisible();

    await page.goto("/app/#/importer");
    await televerser(page, ICS);
    await expect(page.getByText(t.remplace(3))).toBeVisible();
    await page.getByRole("button", { name: t.enregistrer(3) }).click();
    await page.goto("/app/#/horaire");
    await expect(page.getByText(fr.horaire.resume(2), { exact: false })).toBeVisible();
  });

  test("décocher un examen proposé en fait un cours, et ça se voit dans le bilan", async ({ page }) => {
    await ouvrir(page);
    await televerser(page, ICS);
    await page.getByRole("checkbox", { name: /Examen final A/ }).uncheck();
    await page.getByRole("button", { name: t.enregistrer(3) }).click();
    await page.goto("/app/#/horaire");
    await expect(page.getByText("Examen final A").first()).toBeVisible();
  });

  test("un fichier qui n'est pas un calendrier est refusé sans citer son contenu", async ({ page }) => {
    await ouvrir(page);
    await televerser(page, "mot de passe : secret-à-ne-pas-montrer", "notes.ics");
    await expect(page.getByRole("alert")).toHaveText(t.refus["pas-un-calendrier"]);
    await expect(page.getByText("secret-à-ne-pas-montrer")).toHaveCount(0);
    await televerser(page, "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", "vide.ics");
    await expect(page.getByRole("alert")).toHaveText(t.refus["aucun-evenement"]);
    await televerser(page, "x".repeat(3 * 1024 * 1024), "gros.ics");
    await expect(page.getByRole("alert")).toHaveText(t.refus["trop-gros"]);
  });

  test("le profil mène à l'import", async ({ page }) => {
    await surveiller(page);
    await page.goto("/app/#/profil");
    await page.getByRole("link", { name: fr.profil.importerCalendrier }).click();
    await expect(page).toHaveURL(/#\/importer$/);
    await expect(page.getByRole("heading", { level: 1, name: t.titre })).toBeVisible();
  });
});

for (const [nom, largeur, hauteur] of [["mobile", 390, 844], ["ordinateur", 1400, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité de l'import, ${nom}, ${theme}`, () => {
      test.use({ viewport: { width: largeur, height: hauteur }, colorScheme: theme });

      test("choix du fichier, aperçu, refus et fin", async ({ page }) => {
        const { erreurs } = await ouvrir(page);
        const controler = async (): Promise<void> => {
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(rapport.violations.map((v) => `${v.id} : ${v.nodes.map((n) => `${n.target.join(" ")} ${n.html.slice(0, 120)} ${JSON.stringify(n.any.map((a): unknown => a.data))}`).join(" | ")}`)).toEqual([]);
          const debordement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(debordement).toBeLessThanOrEqual(0);
          const petits = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>("button:not(.semaine-bloc-contenu), input:not(.visuellement-cache):not(.case-saisie), select, a[href]")]
              .map((c) => ({ c, b: c.getBoundingClientRect() }))
              .filter(({ b }) => b.width > 0 && !(b.height >= 48 && b.width >= 48))
              .map(({ c }) => c.outerHTML.slice(0, 90)),
          );
          expect(petits).toEqual([]);
        };
        await controler();
        await televerser(page, "pas un calendrier", "a.ics");
        await expect(page.getByRole("alert")).toBeVisible();
        await controler();
        await televerser(page, ICS);
        await expect(page.getByText(t.resume(3))).toBeVisible();
        await controler();
        await page.getByRole("button", { name: t.enregistrer(3) }).click();
        await expect(page.getByRole("status").filter({ hasText: t.fait(3) })).toBeVisible();
        await controler();
        expect(erreurs).toEqual([]);
      });
    });
  }
}
