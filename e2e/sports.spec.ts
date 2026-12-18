import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const t = fr.sports;

async function ouvrir(page: Page) {
  const surveillance = await surveiller(page);
  await page.goto("/app/#/sports");
  await expect(page.getByRole("heading", { level: 1, name: t.titre })).toBeVisible();
  await page.evaluate(async () => document.fonts.ready);
  return surveillance;
}

const liste = (page: Page) => page.getByRole("list", { name: t.liste });
const annonce = (page: Page) => page.locator("p.annonce");

test.describe("les sports, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("commencer avec trois séances, puis les retrouver après rechargement", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrir(page);
    await expect(page.getByText(t.vide)).toBeVisible();
    await page.getByRole("button", { name: t.commencer }).click();
    await expect(liste(page).getByRole("button")).toHaveCount(3);
    await expect(annonce(page)).toHaveText(t.annonces.ajoute);
    await page.reload();
    await expect(annonce(page)).toHaveText(`${t.resume(3, "4 h 30")} ${t.resumeNote}`);
    await expect(liste(page).getByRole("button").nth(0)).toContainText("Course");
    await expect(liste(page).getByRole("button").nth(1)).toContainText("Muscu");
    await expect(liste(page).getByRole("button").nth(2)).toContainText("Natation");
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("modifier un sport : durée, fois, trajet et moments", async ({ page }) => {
    await ouvrir(page);
    await page.getByRole("button", { name: t.commencer }).click();
    await liste(page).getByRole("button", { name: /^Muscu/ }).click();
    await page.getByLabel(t.champs.duree).fill("90");
    await page.getByLabel(t.champs.fois).fill("2");
    await page.getByLabel(t.champs.trajet).fill("20");
    await page.getByRole("group", { name: t.champs.interdits }).getByLabel(/^Matin/).check();
    await page.getByRole("button", { name: t.enregistrer }).click();
    await expect(annonce(page)).toHaveText(t.annonces.enregistre);
    await expect(liste(page).getByRole("button", { name: /^Muscu/ })).toContainText(`${t.fois(2)}, 1 h 50`);
    await expect(liste(page).getByRole("button", { name: /^Muscu/ })).toContainText("3 h 40");

    await page.reload();
    await liste(page).getByRole("button", { name: /^Muscu/ }).click();
    await expect(page.getByLabel(t.champs.duree)).toHaveValue("90");
    await expect(page.getByLabel(t.champs.fois)).toHaveValue("2");
    await expect(page.getByLabel(t.champs.trajet)).toHaveValue("20");
    await expect(page.getByRole("group", { name: t.champs.interdits }).getByLabel(/^Matin/)).toBeChecked();
    // Les moments préférés de départ viennent du modèle : le soir.
    await expect(page.getByRole("group", { name: t.champs.preferes }).getByLabel(/^Soir/)).toBeChecked();
  });

  test("refuse un sport sans nom, une durée absurde ou un moment à la fois préféré et interdit", async ({ page }) => {
    await ouvrir(page);
    await page.getByRole("button", { name: t.commencer }).click();
    await liste(page).getByRole("button", { name: /^Course/ }).click();
    await page.getByLabel(t.champs.nom).fill("   ");
    await page.getByLabel(t.champs.duree).fill("2");
    await page.getByLabel(t.champs.fois).fill("0");
    await page.getByLabel(t.champs.trajet).fill("999");
    await page.getByRole("group", { name: t.champs.interdits }).getByLabel(/^Midi/).check();
    await page.getByRole("button", { name: t.enregistrer }).click();
    await expect(page.getByText(t.erreurs.nom)).toBeVisible();
    await expect(page.getByText(t.erreurs.duree)).toBeVisible();
    await expect(page.getByText(t.erreurs.fois)).toBeVisible();
    await expect(page.getByText(t.erreurs.trajet)).toBeVisible();
    await expect(page.getByText(t.erreurs.conflit)).toBeVisible();
    // Rien n'a été enregistré.
    await expect(annonce(page)).not.toHaveText(t.annonces.enregistre);

    await page.getByLabel(t.champs.nom).fill("Course à pied");
    await page.getByLabel(t.champs.duree).fill("50");
    await page.getByLabel(t.champs.fois).fill("2");
    await page.getByLabel(t.champs.trajet).fill("");
    await page.getByRole("group", { name: t.champs.interdits }).getByLabel(/^Midi/).uncheck();
    await page.getByRole("button", { name: t.enregistrer }).click();
    await expect(annonce(page)).toHaveText(t.annonces.enregistre);
    await expect(liste(page).getByRole("button", { name: /^Course à pied/ })).toBeVisible();
  });

  test("le texte d'un nom reste du texte, jamais du HTML", async ({ page }) => {
    await ouvrir(page);
    await page.getByRole("button", { name: t.commencer }).click();
    await liste(page).getByRole("button", { name: /^Course/ }).click();
    await page.getByLabel(t.champs.nom).fill("<img src=x onerror=alert(1)>");
    await page.getByRole("button", { name: t.enregistrer }).click();
    await expect(liste(page).getByText("<img src=x onerror=alert(1)>")).toBeVisible();
    await expect(page.locator("img[src='x']")).toHaveCount(0);
  });

  test("monter et descendre un sport change sa priorité, et c'est gardé", async ({ page }) => {
    await ouvrir(page);
    await page.getByRole("button", { name: t.commencer }).click();
    await liste(page).getByRole("button", { name: /^Natation/ }).click();
    await expect(page.getByRole("button", { name: t.descendre })).toBeDisabled();
    await page.getByRole("button", { name: t.monter }).click();
    await page.getByRole("button", { name: t.monter }).click();
    await expect(page.getByRole("button", { name: t.monter })).toBeDisabled();
    await expect(annonce(page)).toHaveText(t.annonces.deplace);
    await page.getByRole("button", { name: t.annuler }).click();
    await expect(liste(page).getByRole("button").nth(0)).toContainText("Natation");
    await expect(liste(page).getByRole("button").nth(1)).toContainText("Course");
    await page.reload();
    await expect(liste(page).getByRole("button").nth(0)).toContainText("Natation");
  });

  test("ajouter un sport depuis la liste de départ, puis le supprimer après confirmation", async ({ page }) => {
    await ouvrir(page);
    await page.getByRole("button", { name: t.commencer }).click();
    await page.getByRole("button", { name: "Yoga", exact: true }).click();
    await expect(page.getByLabel(t.champs.nom)).toHaveValue("Yoga");
    await page.getByRole("button", { name: t.annuler }).click();
    await expect(liste(page).getByRole("button")).toHaveCount(4);

    await liste(page).getByRole("button", { name: /^Yoga/ }).click();
    await page.getByRole("button", { name: t.supprimer }).click();
    await expect(page.getByText(t.avertissement)).toBeVisible();
    await page.getByRole("button", { name: t.garder }).click();
    await expect(liste(page).getByRole("button")).toHaveCount(4);
    await page.getByRole("button", { name: t.supprimer }).click();
    await page.getByRole("button", { name: t.confirmer }).click();
    await expect(annonce(page)).toHaveText(t.annonces.supprime);
    await expect(liste(page).getByRole("button")).toHaveCount(3);
  });

  test("supprimer un sport retire aussi ses séances de la semaine", async ({ page }) => {
    await ouvrir(page);
    await page.goto("/app/#/semaine");
    await page.getByRole("button", { name: fr.semaine.exemple }).click();
    await page.getByRole("button", { name: fr.semaine.accepter(3) }).click();
    await page.goto("/app/#/sports");
    await liste(page).getByRole("button", { name: /^Natation/ }).click();
    await page.getByRole("button", { name: t.supprimer }).click();
    await page.getByRole("button", { name: t.confirmer }).click();
    await page.goto("/app/#/semaine");
    await expect(page.getByRole("list", { name: fr.semaine.seances.titre }).getByRole("button")).toHaveCount(2);
    await expect(page.getByRole("list", { name: fr.semaine.seances.titre }).getByText("Natation")).toHaveCount(0);
  });
});

for (const [nom, largeur, hauteur] of [["mobile", 390, 844], ["ordinateur", 1280, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité des sports, ${nom}, ${theme}`, () => {
      test.use({ viewport: { width: largeur, height: hauteur }, colorScheme: theme });

      test("liste et formulaire sans défaut détecté par axe, sans débordement, cibles de 48", async ({ page }) => {
        const { erreurs } = await ouvrir(page);
        const controler = async (): Promise<void> => {
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(rapport.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
          const debordement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(debordement).toBeLessThanOrEqual(0);
          const petits = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>("button, input:not(.case-saisie), select, a[href]")]
              .map((c) => ({ c, b: c.getBoundingClientRect() }))
              .filter(({ b }) => b.width > 0 && !(b.height >= 48 && b.width >= 48))
              .map(({ c }) => c.outerHTML.slice(0, 90)),
          );
          expect(petits).toEqual([]);
        };
        await controler();
        await page.getByRole("button", { name: t.commencer }).click();
        await controler();
        await liste(page).getByRole("button", { name: /^Course/ }).click();
        await controler();
        await page.getByLabel(t.champs.duree).fill("1");
        await page.getByRole("button", { name: t.enregistrer }).click();
        await expect(page.getByText(t.erreurs.duree)).toBeVisible();
        await controler();
        expect(erreurs).toEqual([]);
      });
    });
  }
}
