import { expect, test } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich", viewport: { width: 390, height: 844 } });

test.describe("installation et hors ligne", () => {
  test("le manifeste et les icônes permettent d'ajouter l'application à l'écran d'accueil", async ({ page, request }) => {
    await page.goto("/app/");
    const lienManifeste = await page.locator('link[rel="manifest"]').getAttribute("href");
    expect(lienManifeste).toBe("/manifest.webmanifest");
    expect(await page.locator('link[rel="apple-touch-icon"]').getAttribute("href")).toBe("/icones/apple-touch-icon.png");

    const reponse = await request.get("/manifest.webmanifest");
    expect(reponse.ok()).toBe(true);
    const manifeste = (await reponse.json()) as {
      name: string;
      start_url: string;
      scope: string;
      display: string;
      lang: string;
      icons: { src: string; sizes: string; type: string; purpose?: string }[];
    };
    expect(manifeste.name).toBe("VYRA");
    expect(manifeste.lang).toBe("fr");
    expect(manifeste.display).toBe("standalone");
    expect(manifeste.start_url).toBe("/app/");
    expect(manifeste.scope).toBe("/app/");
    expect(manifeste.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(manifeste.icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const icone of manifeste.icons) {
      const fichier = await request.get(icone.src);
      expect(fichier.ok(), icone.src).toBe(true);
      expect(fichier.headers()["content-type"]).toContain("image/png");
    }
  });

  test("le service worker ne parle qu'à ce site", async ({ request }) => {
    const texte = await (await request.get("/sw.js")).text();
    expect(texte).not.toMatch(/https?:\/\//);
    expect(texte).toContain("self.location.origin");
    // La page publique n'a pas besoin du hors ligne : seule l'application est gardée.
    expect(texte).toContain('"/app/index.html"');
    expect(texte).not.toContain('"/index.html"');
    // Les appels de synchronisation passent toujours par le réseau : jamais de réponse gardée en cache.
    expect(texte).toContain('"/api/"');
    expect(texte).toContain("startsWith(API)");
  });

  test("après une première visite, l'application s'ouvre sans réseau et retrouve ses données", async ({ page, context }) => {
    const { erreurs, hotesExternes } = await surveiller(page);
    await page.goto("/app/#/semaine");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await page.getByRole("button", { name: fr.semaine.exemple }).click();
    await expect(page.getByText(fr.semaine.etats.proposition(3))).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await expect(
      page.getByRole("heading", { level: 1, name: fr.composants.semaine.titre }).or(page.getByText(fr.semaine.etats.proposition(3))),
    ).toBeVisible();
    await expect(page.getByText(fr.semaine.etats.proposition(3))).toBeVisible();
    await expect(page.getByText(fr.semaine.notes["hors-ligne"])).toBeVisible();

    // Les autres écrans marchent aussi, et la mise en page garde ses polices et ses couleurs.
    await page.getByRole("link", { name: fr.app.onglets.semestre }).click();
    await expect(page.getByRole("heading", { level: 1, name: fr.app.onglets.semestre })).toBeVisible();
    const police = await page.evaluate(() => getComputedStyle(document.querySelector("h1") as Element).fontFamily);
    expect(police).toContain("Space Grotesk");

    await context.setOffline(false);
    expect(hotesExternes).toEqual([]);
    expect(erreurs.filter((e) => !e.includes("net::ERR_INTERNET_DISCONNECTED"))).toEqual([]);
  });
});
