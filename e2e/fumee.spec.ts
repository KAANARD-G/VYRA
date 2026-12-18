import { expect, test, type Page } from "@playwright/test";

import { marque } from "../src/personnaliser.ts";
import { fr } from "../src/textes/fr.ts";
import { couleurs } from "../src/theme/theme.ts";

function enRgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${String(r)}, ${String(g)}, ${String(b)})`;
}

async function fondDeLaPage(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
}

test.describe("page publique", () => {
  test("se lit sans JavaScript", async ({ browser, baseURL }) => {
    const contexte = await browser.newContext({ javaScriptEnabled: false, ...(baseURL === undefined ? {} : { baseURL }) });
    const page = await contexte.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fr.site.promesse);
    await expect(page.getByRole("link", { name: fr.site.accueilLibelle })).toHaveText(`${marque.nom}.`);
    await expect(page.getByRole("link", { name: fr.site.lienCode }).first()).toHaveAttribute("href", marque.lienCode);
    await contexte.close();
  });

  test("s'ouvre en sombre, et suit le réglage clair du téléphone", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    expect(await fondDeLaPage(page)).toBe(enRgb(couleurs.sombre.fond));

    await page.emulateMedia({ colorScheme: "light" });
    expect(await fondDeLaPage(page)).toBe(enRgb(couleurs.clair.fond));
  });

  test("charge ses polices depuis le projet", async ({ page }) => {
    await page.goto("/");
    const familles = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', ""));
    });
    expect(familles).toContain("Space Grotesk");
    expect(familles).toContain("Inter");
  });

  test("les chiffres sont à chasse fixe avec la classe .chiffres", async ({ page }) => {
    await page.goto("/");
    const largeurs = await page.evaluate(async () => {
      await document.fonts.ready;
      const mesurer = (texte: string, classe: string): number => {
        const span = document.createElement("span");
        span.className = classe;
        span.textContent = texte;
        span.style.position = "absolute";
        document.body.append(span);
        const largeur = span.getBoundingClientRect().width;
        span.remove();
        return largeur;
      };
      return {
        fixeUn: mesurer("1111", "chiffres"),
        fixeZero: mesurer("0000", "chiffres"),
        libreUn: mesurer("1111", ""),
        libreZero: mesurer("0000", ""),
      };
    });
    expect(largeurs.fixeUn).toBeCloseTo(largeurs.fixeZero, 1);
    expect(largeurs.libreUn).toBeLessThan(largeurs.libreZero); // contrôle : sans la classe, les chiffres varient
  });

  test("la page publique est indexable, l'application ne l'est pas", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await page.goto("/app/");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
});

test.describe("application", () => {
  test("s'ouvre sur la semaine, avec les quatre onglets", async ({ page }) => {
    await page.goto("/app/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(fr.app.onglets.semaine);
    const onglets = page.getByRole("navigation", { name: fr.app.navigation }).getByRole("link");
    await expect(onglets).toHaveText(Object.values(fr.app.onglets));
    await expect(page.getByRole("link", { name: fr.app.onglets.semaine })).toHaveAttribute("aria-current", "page");
  });
});

test.describe("confidentialité", () => {
  test("aucune requête ne part vers un autre site, ni erreur dans la console", async ({ page, baseURL }) => {
    expect(baseURL).toBeDefined();
    const origine = new URL(baseURL ?? "http://invalide").origin;
    const externes: string[] = [];
    const erreurs: string[] = [];

    page.on("request", (requete) => {
      const url = requete.url();
      if (!url.startsWith("data:") && new URL(url).origin !== origine) externes.push(url);
    });
    page.on("pageerror", (erreur) => erreurs.push(erreur.message));
    page.on("console", (message) => {
      if (message.type() === "error") erreurs.push(message.text());
    });

    for (const chemin of ["/", "/app/"]) {
      await page.goto(chemin);
      await page.waitForLoadState("networkidle");
    }

    expect(externes).toEqual([]);
    expect(erreurs).toEqual([]);
  });
});
