import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { marque } from "../src/personnaliser.ts";
import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const t = fr.site;

test.use({ locale: "fr-CH" });

test.describe("le site public", () => {
  test("se lit sans JavaScript : promesse, bouton, trois étapes, questions, liens", async ({ browser, baseURL }) => {
    const contexte = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
    const page = await contexte.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.promesse);
    // Un seul bouton : il mène à l'application.
    await expect(page.getByRole("link", { name: t.cta })).toHaveAttribute("href", "/app/");
    await expect(page.locator(".bouton-site")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2, name: t.etapes.titre })).toBeVisible();
    for (const etape of t.etapes.liste) await expect(page.getByRole("heading", { level: 3, name: etape.titre })).toBeVisible();
    await expect(page.locator("details.question")).toHaveCount(t.faq.liste.length);
    // Une question s'ouvre sans JavaScript.
    const premiere = page.locator("details.question").first();
    await premiere.locator("summary").click();
    await expect(premiere.getByText(t.faq.liste[0].r)).toBeVisible();
    await expect(page.getByRole("navigation", { name: t.pied }).getByRole("link", { name: t.lienConfidentialite })).toHaveAttribute(
      "href",
      "/confidentialite/",
    );
    await expect(page.getByRole("navigation", { name: t.pied }).getByRole("link", { name: t.lienAide })).toHaveAttribute("href", "/aide/");
    await expect(page.getByRole("link", { name: t.lienCode }).first()).toHaveAttribute("href", marque.lienCode);
    await contexte.close();
  });

  test("n'affirme rien qu'on ne peut pas prouver : pas de partenariat, pas de chiffre d'utilisateurs", async ({ page }) => {
    await page.goto("/");
    // textContent garde aussi les réponses des questions encore fermées.
    const texte = ((await page.locator("body").textContent()) ?? "").toLowerCase();
    for (const interdit of ["partenaire de", "utilisateurs", "témoignage", "unil", "epfl", "ehl", "!"]) {
      expect(texte, interdit).not.toContain(interdit);
    }
    expect(texte).toContain("aucun partenariat");
  });

  test("la confidentialité et l'aide se lisent, et ramènent à l'accueil", async ({ page }) => {
    const { erreurs, hotesExternes } = await surveiller(page);
    await page.goto("/");
    await page.getByRole("navigation", { name: t.pied }).getByRole("link", { name: t.lienConfidentialite }).click();
    await expect(page).toHaveURL(/\/confidentialite\/$/);
    await expect(page.getByRole("heading", { level: 1, name: fr.confidentialite.titre })).toBeVisible();
    for (const section of fr.confidentialite.sections)
      await expect(page.getByRole("heading", { level: 2, name: section.titre })).toBeVisible();

    await page.getByRole("navigation", { name: t.pied }).getByRole("link", { name: t.lienAide }).click();
    await expect(page).toHaveURL(/\/aide\/$/);
    await expect(page.getByRole("heading", { level: 1, name: fr.aide.titre })).toBeVisible();
    await expect(page.getByRole("link", { name: fr.aide.problemeLien })).toHaveAttribute("href", `${marque.lienCode}/issues`);

    await page.getByRole("link", { name: t.accueilLibelle }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(t.promesse);
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("le bouton ouvre l'application", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: t.cta }).click();
    await expect(page).toHaveURL(/\/app\/$/);
    await expect(page.locator("#racine")).not.toBeEmpty();
  });
});

test.describe("le dessin de la semaine", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("s'arrête sur la bonne place : le cours en dessous de midi jeudi, la séance vendredi en fin de journée", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("img", { name: t.semaineLibelle })).toBeVisible();
    // Attendre la fin de toutes les animations de la page.
    await page.evaluate(async () => Promise.all(document.getAnimations().map(async (a) => a.finished)));
    const boite = async (selecteur: string) => {
      const b = await page.locator(selecteur).boundingBox();
      if (b === null) throw new Error(`${selecteur} absent`);
      return b;
    };
    const sport = await boite(".hero-sport");
    const cours = await boite(".hero-cours-mobile");
    const filet = await boite(".hero-filet");
    // Le cours est sous le filet de midi (12 h) ; la séance est plus bas et une colonne plus à droite.
    expect(cours.y).toBeGreaterThanOrEqual(filet.y - 1);
    expect(sport.y).toBeGreaterThan(cours.y + cours.height);
    expect(sport.x).toBeGreaterThan(cours.x);
    // Le signal rouge a disparu : il n'y a plus de conflit.
    expect(await page.locator(".hero-conflit").evaluate((e) => getComputedStyle(e).opacity)).toBe("0");
  });

  test("si le téléphone demande moins d'animations, le dessin apparaît en fondu, sans glissement ni signal rouge", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const nom = async (selecteur: string) => page.locator(selecteur).evaluate((e) => getComputedStyle(e).animationName);
    expect(await nom(".hero-cours-mobile")).toBe("hero-fondu");
    expect(await nom(".hero-sport")).toBe("hero-fondu");
    expect(await nom(".hero-conflit")).toBe("none");
  });

  test("se voit sans JavaScript", async ({ browser, baseURL }) => {
    const contexte = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
    const page = await contexte.newPage();
    await page.goto("/");
    await expect(page.getByRole("img", { name: t.semaineLibelle })).toBeVisible();
    await contexte.close();
  });
});

for (const [nom, largeur, hauteur] of [
  ["mobile", 390, 844],
  ["ordinateur", 1400, 900],
] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité du site public, ${nom}, ${theme}`, () => {
      test.use({ viewport: { width: largeur, height: hauteur }, colorScheme: theme });

      for (const adresse of ["/", "/confidentialite/", "/aide/"]) {
        test(`${adresse} sans défaut détecté par axe, sans débordement`, async ({ page }) => {
          await page.goto(adresse);
          await page.evaluate(async () => document.fonts.ready);
          if (adresse === "/") await page.locator("details.question").first().locator("summary").click();
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(
            rapport.violations.map((v) => `${v.id} : ${v.nodes.map((n) => `${n.target.join(" ")} ${n.html.slice(0, 100)}`).join(" | ")}`),
          ).toEqual([]);
          const debordement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(debordement).toBeLessThanOrEqual(0);
        });
      }
    });
  }
}
