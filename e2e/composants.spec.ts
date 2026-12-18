import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { galerie } from "../src/textes/galerie.ts";
import { couleurs, taille } from "../src/theme/theme.ts";

const ECRANS = [
  { nom: "mobile", largeur: 390, hauteur: 844 },
  { nom: "ordinateur", largeur: 1280, hauteur: 900 },
] as const;
const THEMES = ["dark", "light"] as const;

const PIXELS_PAR_REM = 16;

function enRgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${String(r)}, ${String(g)}, ${String(b)})`;
}

/** Ouvre la galerie en gardant une trace des erreurs, des violations de sécurité et des requêtes. */
async function ouvrirGalerie(page: Page) {
  const erreurs: string[] = [];
  const hotesExternes: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") erreurs.push(m.text());
  });
  page.on("pageerror", (e) => erreurs.push(String(e)));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1") hotesExternes.push(url.hostname);
  });
  await page.exposeFunction("signalerViolation", (directive: string) => {
    erreurs.push(`Violation de sécurité : ${directive}`);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      const hote = window as unknown as { signalerViolation?: (directive: string) => void };
      hote.signalerViolation?.(e.violatedDirective);
    });
  });
  await page.goto("/app/#composants");
  await expect(page.getByRole("heading", { level: 1, name: galerie.titre })).toBeVisible();
  await page.evaluate(async () => document.fonts.ready);
  return { erreurs, hotesExternes };
}

for (const ecran of ECRANS) {
  for (const theme of THEMES) {
    test.describe(`galerie des composants, ${ecran.nom}, ${theme}`, () => {
      test.use({ viewport: { width: ecran.largeur, height: ecran.hauteur }, colorScheme: theme });

      test("n'a aucune erreur, aucune violation de sécurité, aucune requête externe", async ({ page }) => {
        const { erreurs, hotesExternes } = await ouvrirGalerie(page);
        await page.waitForLoadState("networkidle");
        expect(erreurs).toEqual([]);
        expect(hotesExternes).toEqual([]);
      });

      test("n'a aucun défaut d'accessibilité détecté par axe", async ({ page }) => {
        await ouvrirGalerie(page);
        const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
        expect(rapport.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      });

      test("ne dépasse pas la largeur de l'écran, même avec le texte à 200 %", async ({ page }) => {
        await ouvrirGalerie(page);
        const debordement = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(await debordement()).toBeLessThanOrEqual(0);
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        expect(await debordement()).toBeLessThanOrEqual(0);
      });

      test("chaque bouton et chaque champ se touche du doigt (48 au moins)", async ({ page }) => {
        await ouvrirGalerie(page);
        const trop_petits = await page.evaluate((minimum) => {
          const cibles = [...document.querySelectorAll<HTMLElement>("button, input, a[href]")];
          return cibles
            .map((c) => ({ c, boite: c.getBoundingClientRect() }))
            .filter(({ boite }) => boite.width > 0 && Math.min(boite.width, boite.height) < minimum)
            .map(({ c }) => c.outerHTML.slice(0, 80));
        }, taille.tactileMin);
        expect(trop_petits).toEqual([]);
      });
    });
  }
}

test.describe("comportement des composants", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("le sélecteur de thème change les couleurs de la page", async ({ page }) => {
    await ouvrirGalerie(page);
    const fond = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(await fond()).toBe(enRgb(couleurs.sombre.fond));

    await page.getByRole("button", { name: galerie.theme.clair }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
    expect(await fond()).toBe(enRgb(couleurs.clair.fond));
    await expect(page.getByRole("button", { name: galerie.theme.clair })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: galerie.theme.systeme }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await fond()).toBe(enRgb(couleurs.sombre.fond));
  });

  test("le bouton en attente garde son texte, est occupé, puis montre trois points", async ({ page }) => {
    await ouvrirGalerie(page);
    const bouton = page.locator("button[aria-busy='true']");
    await expect(bouton).toHaveText(galerie.boutons.chargement);
    await expect(bouton).toBeDisabled();
    await expect(bouton.locator(".bouton-point")).toHaveCount(3);
    await expect(bouton.locator(".bouton-points")).toHaveCSS("opacity", "1");
  });

  test("le bouton désactivé n'est pas cliquable et se distingue du bouton en attente", async ({ page }) => {
    await ouvrirGalerie(page);
    const inactif = page.locator("button:disabled:not([aria-busy])", { hasText: galerie.boutons.desactive });
    await expect(inactif).toHaveCount(1);
    await expect(inactif).not.toHaveAttribute("aria-busy");
  });

  test("le clavier montre un anneau de focus de 2 sur le premier bouton", async ({ page }) => {
    await ouvrirGalerie(page);
    await page.keyboard.press("Tab");
    const focus = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement ?? document.body);
      return { style: style.outlineStyle, largeur: style.outlineWidth };
    });
    expect(focus).toEqual({ style: "solid", largeur: "2px" });
  });

  test("le champ en erreur annonce son erreur et grossit son contour", async ({ page }) => {
    await ouvrirGalerie(page);
    const champ = page.getByLabel(galerie.champs.erreurLibelle);
    await expect(champ).toHaveAttribute("aria-invalid", "true");
    await expect(champ).toHaveAccessibleDescription(galerie.champs.erreur);
    await expect(champ).toHaveCSS("border-top-width", "2px");
    const normal = page.getByLabel(galerie.champs.libelle);
    await expect(normal).toHaveAccessibleDescription(galerie.champs.aide);
    await expect(normal).toHaveCSS("border-top-width", "1px");
  });

  test("la hauteur d'une heure de la semaine grandit avec l'écran", async ({ page }) => {
    await ouvrirGalerie(page);
    const heure = () => page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--semaine-heure")));
    const mobile = await heure();
    await page.setViewportSize({ width: 1280, height: 900 });
    const bureau = await heure();
    expect(bureau).toBeGreaterThan(mobile);
    expect(mobile * PIXELS_PAR_REM).toBe(24);
    expect(bureau * PIXELS_PAR_REM).toBe(40);
  });

  test("les titres des blocs de la semaine n'apparaissent qu'à partir de la tablette", async ({ page }) => {
    await ouvrirGalerie(page);
    const titre = page.locator(".semaine-bloc-titre").first();
    await expect(titre).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(titre).toBeVisible();
  });

  test("la semaine se lit comme une liste, jour par jour, en toutes lettres", async ({ page }) => {
    await ouvrirGalerie(page);
    const premiere = page.getByRole("group", { name: "Ta semaine" }).first();
    await expect(premiere.locator("li.semaine-bloc").filter({ hasText: "Mardi, course de 12:00 à 13:15" })).toHaveCount(1);
  });

  test("la trace donne sa version écrite pour les lecteurs d'écran", async ({ page }) => {
    await ouvrirGalerie(page);
    await expect(page.getByText("Semaine 14 : 6 h 40 de place libre").first()).toBeAttached();
    await expect(page.getByText("Semaine 14 : Horaire incomplet, place inconnue")).toHaveCount(1);
  });
});
