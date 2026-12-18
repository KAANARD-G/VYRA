import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const h = fr.horaire;
const p = fr.profil;

async function ouvrir(page: Page, route: "horaire" | "profil") {
  const surveillance = await surveiller(page);
  await page.goto(`/app/#/${route}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(async () => document.fonts.ready);
  return surveillance;
}

async function ajouterCours(page: Page, titre: string, jour: string, debut: string, fin: string) {
  await page.getByRole("button", { name: h.ajouter }).click();
  await page.getByLabel(h.champs.titre).fill(titre);
  await page.getByLabel(h.champs.jour).selectOption({ label: jour });
  await page.getByLabel(h.champs.debut).fill(debut);
  await page.getByLabel(h.champs.fin).fill(fin);
  await page.getByRole("button", { name: h.enregistrer }).click();
}

test.describe("saisie de l'horaire", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("ajouter un cours, le copier sur d'autres jours, le retrouver après rechargement", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrir(page, "horaire");
    await ajouterCours(page, "Cours A", "Lundi", "08:15", "10:00");
    await expect(page.getByRole("button", { name: "Lundi, cours a de 08:15 à 10:00" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText(h.annonces.enregistre);

    await page.getByRole("button", { name: "Lundi, cours a de 08:15 à 10:00" }).click();
    await page.getByRole("button", { name: h.copier }).click();
    await page.getByRole("button", { name: "Mardi", exact: true }).click();
    await page.getByRole("button", { name: "Jeudi", exact: true }).click();
    await page.getByRole("button", { name: h.copierConfirmer }).click();
    await expect(page.getByRole("status")).toHaveText(h.annonces.copie);
    await expect(page.getByRole("button", { name: "Mardi, cours a de 08:15 à 10:00" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Jeudi, cours a de 08:15 à 10:00" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mercredi, cours a de 08:15 à 10:00" })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("button", { name: "Jeudi, cours a de 08:15 à 10:00" })).toBeVisible();
    await expect(page.getByRole("status")).toHaveText(h.resume(3));
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("un horaire de 8 cours se saisit vite : exemple, puis modification", async ({ page }) => {
    await ouvrir(page, "horaire");
    await page.getByRole("button", { name: h.exemple }).click();
    await expect(page.getByRole("status")).toHaveText(h.annonces.exemple);
    await page.getByRole("button", { name: /^Mardi, cours c/i }).click();
    await page.getByLabel(h.champs.fin).fill("10:30");
    await page.getByRole("button", { name: h.enregistrer }).click();
    await expect(page.getByRole("button", { name: "Mardi, cours c de 08:15 à 10:30" })).toBeVisible();
    await page.getByRole("button", { name: h.viderExemple }).click();
    await expect(page.getByRole("status")).toHaveText(h.resume(0));
  });

  test("refuse une fin avant le début et un cours sans heure", async ({ page }) => {
    await ouvrir(page, "horaire");
    await page.getByRole("button", { name: h.ajouter }).click();
    await page.getByLabel(h.champs.fin).fill("07:00");
    await expect(page.getByText(h.erreurs.fin)).toBeVisible();
    await expect(page.getByRole("button", { name: h.enregistrer })).toBeDisabled();
    await page.getByLabel(h.champs.fin).fill("09:00");
    await expect(page.getByText(h.erreurs.fin)).toHaveCount(0);
    await expect(page.getByRole("button", { name: h.enregistrer })).toBeEnabled();
  });

  test("supprimer un cours demande rien de plus et le retire", async ({ page }) => {
    await ouvrir(page, "horaire");
    await ajouterCours(page, "À retirer", "Vendredi", "14:00", "16:00");
    await page.getByRole("button", { name: /^Vendredi, à retirer/i }).click();
    await page.getByRole("button", { name: h.supprimer }).click();
    await expect(page.getByRole("status")).toHaveText(h.annonces.supprime);
    await expect(page.getByRole("button", { name: /à retirer/i })).toHaveCount(0);
  });

  test("tout se fait au clavier : ajout, saisie, envoi avec Entrée", async ({ page }) => {
    await ouvrir(page, "horaire");
    await page.getByRole("button", { name: h.ajouter }).focus();
    await page.keyboard.press("Enter");
    await page.getByLabel(h.champs.titre).fill("Clavier");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /^Lundi, clavier de 08:15 à 10:00/i })).toBeVisible();
  });

  test("un texte qui ressemble à du HTML reste du texte", async ({ page }) => {
    await ouvrir(page, "horaire");
    await ajouterCours(page, '<img src=x onerror="document.title=1">', "Lundi", "08:00", "09:00");
    await expect(page.locator("img[src='x']")).toHaveCount(0);
    expect(await page.title()).not.toBe("1");
    await expect(page.getByRole("button", { name: /<img src=x/ }).first()).toBeVisible();
  });
});

test.describe("dessiner à la souris", () => {
  test.use({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });

  test("tirer dans une colonne ouvre le cours avec les bonnes heures", async ({ page }) => {
    await ouvrir(page, "horaire");
    const mardi = page.locator(".semaine-jour").nth(1);
    const boite = await mardi.boundingBox();
    if (boite === null) throw new Error("Colonne du mardi introuvable.");
    // La grille va de 8 h à 20 h : 10 h est à 2/12 de la hauteur, 12 h à 4/12.
    await page.mouse.move(boite.x + boite.width / 2, boite.y + boite.height * (2 / 12));
    await page.mouse.down();
    await page.mouse.move(boite.x + boite.width / 2, boite.y + boite.height * (4 / 12), { steps: 8 });
    await page.mouse.up();
    await expect(page.getByLabel(h.champs.debut)).toHaveValue("10:00");
    await expect(page.getByLabel(h.champs.fin)).toHaveValue("12:00");
    await expect(page.getByLabel(h.champs.jour)).toHaveValue("1");
  });

  test("un simple clic donne un cours de 1 h 30", async ({ page }) => {
    await ouvrir(page, "horaire");
    const jeudi = page.locator(".semaine-jour").nth(3);
    const boite = await jeudi.boundingBox();
    if (boite === null) throw new Error("Colonne du jeudi introuvable.");
    await page.mouse.click(boite.x + boite.width / 2, boite.y + boite.height * (6 / 12));
    await expect(page.getByLabel(h.champs.debut)).toHaveValue("14:00");
    await expect(page.getByLabel(h.champs.fin)).toHaveValue("15:30");
  });
});

test.describe("profil, sauvegarde et profils locaux", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("exporter, puis importer sur un autre appareil retrouve l'horaire", async ({ browser, baseURL }, testInfo) => {
    const options = baseURL === undefined ? {} : { baseURL };
    const a = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, ...options });
    const pageA = await a.newPage();
    await ouvrir(pageA, "horaire");
    await pageA.getByRole("button", { name: h.exemple }).click();
    await pageA.goto("/app/#/profil");
    await pageA.getByLabel(p.prenom, { exact: true }).fill("Alex");
    const telechargement = pageA.waitForEvent("download");
    await pageA.getByRole("button", { name: p.sauvegarde.exporter }).click();
    const fichier = await telechargement;
    expect(fichier.suggestedFilename()).toBe("profil.vyra.json");
    const chemin = testInfo.outputPath("profil.vyra.json");
    await fichier.saveAs(chemin);
    await a.close();

    const b = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
    const pageB = await b.newPage();
    const { erreurs, hotesExternes } = await ouvrir(pageB, "profil");
    await pageB.locator("#fichier-profil").setInputFiles(chemin);
    const apercu = pageB.getByRole("region", { name: p.sauvegarde.apercuTitre });
    await expect(apercu).toBeVisible();
    await expect(apercu).toContainText("Cours : 0 → 8");
    await apercu.getByRole("button", { name: p.sauvegarde.remplacer }).click();
    await expect(pageB.getByRole("status").last()).toHaveText(p.sauvegarde.reussi);
    await expect(pageB.getByLabel(p.prenom, { exact: true })).toHaveValue("Alex");

    await pageB.goto("/app/#/horaire");
    await expect(pageB.getByRole("status")).toHaveText(h.resume(8));

    await pageB.goto("/app/#/profil");
    await pageB.getByRole("button", { name: p.sauvegarde.restaurer }).click();
    await expect(pageB.getByLabel(p.prenom, { exact: true })).toHaveValue("");
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
    await b.close();
  });

  test("refuse un fichier qui n'est pas un profil, sans rien changer", async ({ page }) => {
    await ouvrir(page, "profil");
    await page.locator("#fichier-profil").setInputFiles({ name: "autre.json", mimeType: "application/json", buffer: Buffer.from('{"bonjour": 1}') });
    await expect(page.getByRole("alert")).toHaveText(p.sauvegarde.refus["pas-un-profil"]);
    await page.locator("#fichier-profil").setInputFiles({ name: "casse.json", mimeType: "application/json", buffer: Buffer.from("{pas du json") });
    await expect(page.getByRole("alert")).toHaveText(p.sauvegarde.refus.illisible);
    await expect(page.getByRole("region", { name: p.sauvegarde.apercuTitre })).toHaveCount(0);
  });

  test("refuse un fichier de plus de 2 Mo", async ({ page }) => {
    await ouvrir(page, "profil");
    await page.locator("#fichier-profil").setInputFiles({ name: "gros.json", mimeType: "application/json", buffer: Buffer.alloc(2 * 1024 * 1024 + 10, 32) });
    await expect(page.getByRole("alert")).toHaveText(p.sauvegarde.refus["trop-gros"]);
  });

  test("le thème choisi est gardé après un rechargement", async ({ page }) => {
    await ouvrir(page, "profil");
    await page.getByRole("button", { name: p.theme.clair }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
    await expect(page.getByRole("button", { name: p.theme.clair })).toHaveAttribute("aria-pressed", "true");
  });

  test("deux profils sur un appareil gardent chacun leurs cours, et on peut en supprimer un", async ({ page }) => {
    await ouvrir(page, "horaire");
    await ajouterCours(page, "Pour le premier", "Lundi", "08:15", "10:00");
    await page.goto("/app/#/profil");
    await page.getByRole("button", { name: p.profils.ajouter }).click();
    await page.getByLabel(p.profils.nouveauPrenom).fill("Sam");
    await page.getByRole("button", { name: p.profils.creer }).click();

    await page.goto("/app/#/horaire");
    await expect(page.getByRole("status")).toHaveText(h.resume(0));
    await ajouterCours(page, "Pour Sam", "Mardi", "10:15", "12:00");
    await expect(page.getByRole("status")).toHaveText(h.annonces.enregistre);

    await page.goto("/app/#/profil");
    await page.getByRole("button", { name: new RegExp(`${p.profils.utiliser} : ${p.profils.sansNom}`) }).click();
    await page.goto("/app/#/horaire");
    await expect(page.getByRole("button", { name: /pour le premier/i }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /pour sam/i })).toHaveCount(0);

    await page.goto("/app/#/profil");
    await page.getByRole("button", { name: p.profils.supprimer }).click();
    await expect(page.getByText(p.profils.avertissement)).toBeVisible();
    await page.getByRole("button", { name: p.profils.confirmer }).click();
    await expect(page.getByLabel(p.prenom, { exact: true })).toHaveValue("Sam");
  });

  test("le profil dit que l'horaire reste sur l'appareil et qu'un profil local ne protège pas", async ({ page }) => {
    await ouvrir(page, "profil");
    await expect(page.getByText(p.reste).first()).toBeVisible();
    await expect(page.getByText(p.profils.note)).toBeVisible();
  });
});

for (const [nom, largeur, hauteur] of [["mobile", 390, 844], ["ordinateur", 1280, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité des écrans, ${nom}, ${theme}`, () => {
      test.use({ viewport: { width: largeur, height: hauteur }, colorScheme: theme });

      for (const route of ["profil", "horaire", "semaine"] as const) {
        test(`écran « ${route} » sans défaut détecté par axe, sans débordement, cibles de 48`, async ({ page }) => {
          const { erreurs } = await ouvrir(page, route === "semaine" ? "profil" : route);
          if (route === "semaine") await page.goto("/app/#/semaine");
          if (route === "horaire") {
            await page.getByRole("button", { name: h.exemple }).click();
            await page.getByRole("button", { name: /^Lundi, cours a/i }).click();
          }
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(rapport.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
          const debordement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(debordement).toBeLessThanOrEqual(0);
          // Les blocs de la grille sont petits par conception (charte, page 13) : la liste « Tes cours »
          // donne les mêmes actions avec des lignes de 56. La case à cocher est couverte par sa ligne.
          const petits = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLElement>("button:not(.semaine-bloc-contenu), input:not(.visuellement-cache):not(.case-saisie), select, a[href]")]
              .map((c) => ({ c, b: c.getBoundingClientRect() }))
              .filter(({ b }) => b.width > 0 && !(b.height >= 48 && b.width >= 48) && !(b.width >= 48 && b.height >= 48))
              .map(({ c }) => c.outerHTML.slice(0, 90)),
          );
          expect(petits).toEqual([]);
          expect(erreurs).toEqual([]);
        });
      }
    });
  }
}
