import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const t = fr.semestre;
const s = fr.semaine;

const seances = (page: Page) => page.getByRole("list", { name: s.seances.titre });
const ligne = (page: Page, sport: string) => seances(page).getByRole("button", { name: new RegExp(`^${sport}`) });

// Lundi 15 mars 2027, 08:00 à Zurich.
const MAINTENANT = new Date("2027-03-15T07:00:00Z");

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich" });

// Un calendrier entièrement inventé : deux cours par semaine et deux examens la semaine du 12 avril.
const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//Exemple inventé//FR",
  "BEGIN:VEVENT",
  "UID:cours-a@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;TZID=Europe/Zurich:20270315T081500",
  "DTEND;TZID=Europe/Zurich:20270315T100000",
  "RRULE:FREQ=WEEKLY;UNTIL=20270425T215959Z",
  "SUMMARY:Cours A",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:cours-b@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;TZID=Europe/Zurich:20270316T131500",
  "DTEND;TZID=Europe/Zurich:20270316T150000",
  "RRULE:FREQ=WEEKLY;UNTIL=20270425T215959Z",
  "SUMMARY:Cours B",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:examen-a@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;TZID=Europe/Zurich:20270414T160000",
  "DTEND;TZID=Europe/Zurich:20270414T180000",
  "SUMMARY:Examen A",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:examen-b@exemple.invalide",
  "DTSTAMP:20270101T000000Z",
  "DTSTART;TZID=Europe/Zurich:20270416T160000",
  "DTEND;TZID=Europe/Zurich:20270416T180000",
  "SUMMARY:Examen B",
  "END:VEVENT",
  "END:VCALENDAR",
  "",
].join("\r\n");

async function ouvrir(page: Page, adresse = "/app/#/semestre") {
  const surveillance = await surveiller(page);
  await page.clock.setFixedTime(MAINTENANT);
  await page.goto(adresse);
  await page.evaluate(async () => document.fonts.ready);
  return surveillance;
}

/** Importe le calendrier d'essai, puis ajoute les trois sports de départ. */
async function preparer(page: Page) {
  await page.goto("/app/#/importer");
  await page.locator("#fichier-ics").setInputFiles({ name: "horaire.ics", mimeType: "text/calendar", buffer: Buffer.from(ICS, "utf8") });
  await page.getByRole("button", { name: fr.importer.enregistrer(4) }).click();
  await expect(page.getByRole("status").filter({ hasText: fr.importer.fait(4) })).toBeVisible();
  await page.goto("/app/#/semaine");
  await page.getByRole("button", { name: fr.sports.commencer }).click();
  await page.goto("/app/#/semestre");
  await expect(page.getByRole("heading", { level: 1, name: fr.app.onglets.semestre })).toBeVisible();
}

test.describe("le semestre, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("sans horaire, puis sans sport : une phrase et un seul bouton qui mène à la suite", async ({ page }) => {
    const { erreurs } = await ouvrir(page);
    await expect(page.getByText(t.etats["sans-horaire"])).toBeVisible();
    await expect(page.locator(".bouton-principal")).toHaveCount(1);
    await expect(page.getByRole("link", { name: fr.app.versHoraire })).toHaveClass(/bouton-principal/);
    await expect(page.locator("figure.trace")).toHaveCount(0);
    expect(erreurs).toEqual([]);
  });

  test("un examen saisi à la main entre dans le semestre, et se retrouve dans l'horaire", async ({ page }) => {
    const { erreurs } = await ouvrir(page, "/app/#/horaire");
    await page.getByRole("button", { name: fr.horaire.ajouter }).click();
    await page.getByLabel(fr.horaire.champs.titre).fill("Examen d’essai");
    await page.getByRole("checkbox", { name: fr.horaire.champs.examen }).check();
    // Un examen n'est pas répété : la case « Chaque semaine » se décoche, la date apparaît.
    await expect(page.getByRole("checkbox", { name: fr.horaire.champs.chaqueSemaine })).not.toBeChecked();
    await page.getByLabel(fr.horaire.champs.date).fill("2027-04-14");
    await page.getByRole("button", { name: fr.horaire.enregistrer }).click();
    await expect(page.getByRole("list", { name: fr.horaire.liste }).getByText("Examen d’essai")).toBeVisible();
    await expect(page.getByRole("list", { name: fr.horaire.liste }).getByText("Mercredi 14 avril", { exact: false })).toBeVisible();

    await page.goto("/app/#/semaine");
    await page.getByRole("button", { name: fr.sports.commencer }).click();
    await page.goto("/app/#/semestre");
    const examens = page.getByRole("list", { name: t.examens.titre });
    await expect(examens.getByText("Examen d’essai")).toBeVisible();
    await expect(examens.getByText("Mercredi 14 avril, 08:15")).toBeVisible();

    // Décocher la case en refait un cours, qui sort de la liste des examens.
    await page.goto("/app/#/horaire");
    await page.getByRole("list", { name: fr.horaire.liste }).getByRole("button", { name: /Examen d’essai/ }).click();
    await expect(page.getByRole("checkbox", { name: fr.horaire.champs.examen })).toBeChecked();
    await page.getByRole("checkbox", { name: fr.horaire.champs.examen }).uncheck();
    await page.getByRole("button", { name: fr.horaire.enregistrer }).click();
    await page.goto("/app/#/semestre");
    await expect(page.getByText(t.examens.vide)).toBeVisible();
    expect(erreurs).toEqual([]);
  });

  test("la trace, la semaine serrée, les examens et un seul bouton principal", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrir(page);
    await preparer(page);

    await expect(page.getByText(t.etats["des-semaines-serrees"](1))).toBeVisible();
    // La trace est un dessin : sa version lisible dit la place de chaque semaine.
    await expect(page.locator("figure.trace")).toBeVisible();
    await expect(page.locator("figure.trace").getByText("Semaine 15 : 5 h 40 de place libre", { exact: false })).toBeAttached();
    await expect(page.getByText(t.trace.note("4\u00a0h\u00a030"))).toBeVisible();

    const serrees = page.getByRole("list", { name: t.serrees.titre });
    await expect(serrees.getByRole("listitem")).toHaveCount(1);
    await expect(serrees.getByText(t.serrees.semaine("15"))).toBeVisible();
    await expect(serrees.getByText("2 examens.")).toBeVisible();

    const examens = page.getByRole("list", { name: t.examens.titre });
    await expect(examens.getByRole("listitem")).toHaveCount(2);
    await expect(examens.getByText("Examen A")).toBeVisible();
    await expect(examens.getByText("Mercredi 14 avril, 16:00")).toBeVisible();

    await expect(page.locator(".bouton-principal")).toHaveCount(1);
    await expect(page.getByRole("button", { name: t.mode.alleger })).toHaveClass(/bouton-principal/);
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("alléger la semaine : la personne choisit, la semaine propose moins, tout se défait", async ({ page }) => {
    await ouvrir(page);
    await preparer(page);

    await page.getByRole("button", { name: t.mode.alleger }).click();
    await expect(page.getByLabel(t.mode.garder)).toHaveValue("1");
    await expect(page.getByText(t.mode.reprise(2, 3))).toBeVisible();
    await expect(page.locator(".bouton-principal")).toHaveCount(1);
    await page.getByLabel(t.mode.garder).selectOption("2");
    await expect(page.getByText(t.mode.reprise(3, 3))).toBeVisible();
    await page.getByLabel(t.mode.garder).selectOption("1");
    // Annuler ne change rien.
    await page.getByRole("button", { name: t.mode.annuler }).click();
    await expect(page.getByRole("button", { name: t.mode.remettre })).toHaveCount(0);

    await page.getByRole("button", { name: t.mode.alleger }).click();
    await page.getByRole("button", { name: t.mode.confirmer(1) }).click();
    await expect(page.getByRole("status").filter({ hasText: t.mode.annonces.allegees(1) })).toBeVisible();
    await expect(page.getByText("Allégée : une séance.", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: t.mode.remettre })).toBeVisible();
    await expect(page.getByRole("button", { name: t.mode.alleger })).toHaveCount(0);

    // La semaine du 12 avril le dit, et ne propose qu'une séance.
    await page.goto("/app/#/semaine");
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: s.suivanteLong }).click();
    await expect(page.getByText("Du 12 au 18 avril")).toBeVisible();
    await expect(page.getByText(s.notes.allegee(1))).toBeVisible();
    await expect(page.getByText(s.etats.examens)).toBeVisible();
    await expect(seances(page).getByText(s.seances.etats.proposee)).toHaveCount(1);
    await page.getByRole("button", { name: s.suivanteLong }).click();
    await expect(page.getByText(s.notes.reprise(2))).toBeVisible();

    // Un rechargement retrouve le choix ; remettre le rythme normal le défait.
    await page.goto("/app/#/semestre");
    await page.reload();
    await expect(page.getByText("Allégée : une séance.", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: t.mode.remettre }).click();
    await expect(page.getByRole("status").filter({ hasText: t.mode.annonces.remises })).toBeVisible();
    await expect(page.getByRole("button", { name: t.mode.alleger })).toBeVisible();
    await expect(page.getByText("Allégée", { exact: false })).toHaveCount(0);
  });

  test("le bilan du dimanche : une phrase, une question, rien d'autre ne change", async ({ page }) => {
    const { erreurs } = await ouvrir(page, "/app/#/semaine");
    await preparer(page);
    await page.goto("/app/#/semaine");
    await page.getByRole("button", { name: s.accepter(3) }).click();
    await ligne(page, "Course").click();
    await page.getByRole("region", { name: "Course" }).getByRole("button", { name: s.detail.faite }).click();

    // Le même profil, un dimanche soir.
    await page.clock.setFixedTime(new Date("2027-03-21T17:00:00Z"));
    await page.reload();
    const bilan = page.getByRole("region", { name: fr.bilan.titre });
    await expect(bilan.getByText(`${fr.bilan.phrase(1, 3)} ${fr.bilan.question}`)).toBeVisible();
    await expect(bilan.getByRole("button")).toHaveCount(2);
    await expect(bilan.locator(".bouton-principal")).toHaveCount(0);

    await bilan.getByRole("button", { name: fr.bilan.garder }).click();
    await expect(bilan).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("region", { name: fr.bilan.titre })).toHaveCount(0);
    // Aucune semaine n'est allégée.
    await page.goto("/app/#/semestre");
    await expect(page.getByText("Allégée", { exact: false })).toHaveCount(0);
    expect(erreurs).toEqual([]);
  });

  test("« Alléger la semaine prochaine » garde une séance de moins", async ({ page }) => {
    await ouvrir(page, "/app/#/semaine");
    await preparer(page);
    await page.goto("/app/#/semaine");
    await page.getByRole("button", { name: s.accepter(3) }).click();
    await page.clock.setFixedTime(new Date("2027-03-21T17:00:00Z"));
    await page.reload();
    await page.getByRole("button", { name: fr.bilan.alleger }).click();
    await expect(page.getByRole("status").filter({ hasText: fr.bilan.annonces.allegee })).toBeVisible();
    await page.getByRole("button", { name: s.suivanteLong }).click();
    await expect(page.getByText(s.notes.allegee(2))).toBeVisible();
  });
});

for (const [nom, largeur, hauteur] of [["mobile", 390, 844], ["ordinateur", 1400, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité du semestre, ${nom}, ${theme}`, () => {
      test.use({ viewport: { width: largeur, height: hauteur }, colorScheme: theme });

      test("vide, avec la trace, le formulaire du mode examens et les semaines allégées", async ({ page }) => {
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
        await preparer(page);
        await controler();
        await page.getByRole("button", { name: t.mode.alleger }).click();
        await controler();
        await page.getByRole("button", { name: t.mode.confirmer(1) }).click();
        await expect(page.getByRole("button", { name: t.mode.remettre })).toBeVisible();
        await controler();
        expect(erreurs).toEqual([]);
      });
    });
  }
}
