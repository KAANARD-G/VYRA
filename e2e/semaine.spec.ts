import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const s = fr.semaine;
const sp = fr.sports;
const h = fr.horaire;

// Lundi 15 mars 2027, 08:00 à Zurich : la semaine est devant nous, et le résultat ne change pas.
const MAINTENANT = new Date("2027-03-15T07:00:00Z");

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich" });

async function ouvrirSemaine(page: Page) {
  const surveillance = await surveiller(page);
  await page.clock.setFixedTime(MAINTENANT);
  await page.goto("/app/#/semaine");
  await expect(page.getByRole("heading", { level: 1, name: s.titre })).toBeVisible();
  await page.evaluate(async () => document.fonts.ready);
  return surveillance;
}

const annonce = (page: Page) => page.locator("p.annonce");
const seances = (page: Page) => page.getByRole("list", { name: s.seances.titre });
const ligne = (page: Page, sport: string) => seances(page).getByRole("button", { name: new RegExp(`^${sport}`) });

async function chargerEtAccepter(page: Page) {
  await page.getByRole("button", { name: s.exemple }).click();
  await expect(page.getByText(s.etats.proposition(3))).toBeVisible();
  await page.getByRole("button", { name: s.accepter(3) }).click();
  await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();
}

test.describe("la semaine, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("de l'écran vide à une semaine acceptée, puis après rechargement", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrirSemaine(page);
    await expect(page.getByText(s.etats["sans-horaire"])).toBeVisible();
    await expect(page.getByRole("link", { name: s.pourCommencer.saisirHoraire })).toBeVisible();
    await expect(page.getByText(s.seances.aucune)).toHaveCount(0);

    await page.getByRole("button", { name: s.exemple }).click();
    await expect(annonce(page)).toHaveText(s.exempleCharge);
    await expect(page.getByText(s.etats.proposition(3))).toBeVisible();
    await expect(seances(page).getByRole("button")).toHaveCount(3);
    await expect(seances(page).getByText(s.seances.etats.proposee)).toHaveCount(3);

    await page.getByRole("button", { name: s.accepter(3) }).click();
    await expect(annonce(page)).toHaveText(s.annonces.toutes);
    await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();
    await expect(seances(page).getByText(s.seances.etats.acceptee)).toHaveCount(3);
    // Plus rien à accepter : le bouton principal disparaît.
    await expect(page.getByRole("button", { name: /^Accepter/ })).toHaveCount(0);

    await page.reload();
    await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();
    await expect(seances(page).getByText(s.seances.etats.acceptee)).toHaveCount(3);
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("le détail d'une séance : faite, sautée, retour en arrière, remise en proposition", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);

    await ligne(page, "Course").click();
    const detail = page.getByRole("region", { name: "Course" });
    await expect(detail).toBeFocused();
    await expect(detail.getByText(/^Lundi 15 mars, départ à \d\d:\d\d$/)).toBeVisible();
    await detail.getByRole("button", { name: s.detail.faite }).click();
    await expect(annonce(page)).toHaveText(s.annonces.faite);
    await expect(ligne(page, "Course")).toContainText(s.seances.etats.faite);

    await ligne(page, "Muscu").click();
    await page.getByRole("region", { name: "Muscu" }).getByRole("button", { name: s.detail.sauter }).click();
    await expect(annonce(page)).toHaveText(s.annonces.sautee);
    await expect(ligne(page, "Muscu")).toContainText(s.seances.etats.sautee);
    // Sauter n'est jamais un échec : aucun mot de reproche, aucun compteur.
    await expect(page.getByText(/échec|raté|dommage|série/i)).toHaveCount(0);

    await ligne(page, "Muscu").click();
    await page.getByRole("button", { name: s.detail.retour }).click();
    await expect(annonce(page)).toHaveText(s.annonces.retour);
    await expect(ligne(page, "Muscu")).toContainText(s.seances.etats.acceptee);

    await ligne(page, "Natation").click();
    await page.getByRole("button", { name: s.detail.remettre }).click();
    await expect(annonce(page)).toHaveText(s.annonces.remise);
    await expect(ligne(page, "Natation")).toContainText(s.seances.etats.proposee);
    await expect(page.getByText(s.etats.proposition(1))).toBeVisible();

    // Le détail d'une proposition peut l'accepter seule.
    await ligne(page, "Natation").click();
    await page.getByRole("button", { name: s.detail.accepter }).click();
    await expect(annonce(page)).toHaveText(s.annonces.acceptee);
    await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();
  });

  test("toucher un bloc de la grille ouvre son détail", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await page.getByRole("button", { name: /^Lundi, course de \d\d:\d\d à \d\d:\d\d$/ }).click();
    await expect(page.getByRole("region", { name: "Course" })).toBeVisible();
  });

  test("déplacer une séance : sans avertissement, puis avec un avertissement que la personne peut passer", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);

    await ligne(page, "Course").click();
    await page.getByRole("button", { name: s.detail.deplacer }).click();
    await page.getByLabel(s.deplacement.jour).selectOption({ label: "Samedi 20 mars" });
    await page.getByLabel(s.deplacement.heure).fill("10:00");
    await expect(page.getByText(s.deplacement.attention)).toHaveCount(0);
    await page.getByRole("button", { name: s.deplacement.confirmer, exact: true }).click();
    await expect(annonce(page)).toHaveText(s.annonces.deplacee);
    await expect(ligne(page, "Course")).toContainText("Samedi, 10:00");

    await ligne(page, "Course").click();
    await expect(page.getByText(/^Déplacée depuis Lundi 15 mars, \d\d:\d\d\.$/)).toBeVisible();
    await page.getByRole("button", { name: s.detail.deplacer }).click();
    await page.getByLabel(s.deplacement.heure).fill("03:00");
    await expect(page.getByText(s.deplacement.attention)).toBeVisible();
    await expect(page.getByText(s.deplacement.problemes["hors-fenetre"])).toBeVisible();
    await page.getByRole("button", { name: s.deplacement.confirmerQuandMeme }).click();
    await expect(ligne(page, "Course")).toContainText("Samedi, 03:00");

    await ligne(page, "Course").click();
    await page.getByRole("button", { name: s.detail.deplacer }).click();
    await page.getByRole("button", { name: s.deplacement.annuler }).click();
    await expect(page.getByRole("button", { name: s.detail.deplacer })).toBeVisible();
  });

  test("changer de semaine avec les boutons et le clavier, et voir une semaine passée", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    const cetteSemaine = page.getByRole("button", { name: s.cetteSemaine });
    await expect(cetteSemaine).toBeDisabled();

    await page.getByRole("button", { name: s.suivanteLong }).click();
    await expect(page.getByText("Du 22 au 28 mars")).toBeVisible();
    await expect(cetteSemaine).toBeEnabled();
    await expect(page.getByText(s.etats.proposition(3))).toBeVisible();

    await cetteSemaine.click();
    await expect(page.getByText("Du 15 au 21 mars")).toBeVisible();

    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByText("Du 1er au 7 mars")).toBeVisible();
    await expect(page.getByText(s.etats.passee(0))).toBeVisible();
    await page.keyboard.press("a");
    await expect(page.getByText("Du 15 au 21 mars")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Du 22 au 28 mars")).toBeVisible();
  });

  test("un horaire sans sport invite à choisir ses sports, puis propose trois séances", async ({ page }) => {
    await ouvrirSemaine(page);
    await page.goto("/app/#/horaire");
    await page.getByRole("button", { name: h.exemple }).click();
    await page.goto("/app/#/semaine");
    await expect(page.getByText(s.etats["sans-sport"])).toBeVisible();
    await expect(page.getByRole("link", { name: s.pourCommencer.choisirSports })).toBeVisible();
    await page.getByRole("button", { name: sp.commencer }).click();
    await expect(page.getByText(s.etats.proposition(3))).toBeVisible();
  });

  test("une séance sans place est dite, les autres sont placées", async ({ page }) => {
    await ouvrirSemaine(page);
    await page.getByRole("button", { name: s.exemple }).click();
    await page.goto("/app/#/sports");
    await page.getByRole("button", { name: "Autre sport", exact: true }).click();
    await page.getByLabel(sp.champs.duree).fill("600");
    await page.getByRole("button", { name: sp.enregistrer }).click();
    await page.goto("/app/#/semaine");
    await expect(page.getByText(s.etats.sansPlaceUne("Autre sport"))).toBeVisible();
    await expect(page.getByText(s.sansPlaceRaison["aucun-creneau"]("Autre sport"))).toBeVisible();
    await expect(seances(page).getByRole("button")).toHaveCount(3);
    await expect(page.getByRole("button", { name: s.accepter(3) })).toBeVisible();
  });

  test("hors ligne : la semaine reste là et le dit", async ({ page, context }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await context.setOffline(true);
    await expect(page.getByText(s.notes["hors-ligne"])).toBeVisible();
    await expect(seances(page).getByRole("button")).toHaveCount(3);
    await context.setOffline(false);
    await expect(page.getByText(s.notes["hors-ligne"])).toHaveCount(0);
  });

  test("les raccourcis clavier ne s'appliquent pas dans un champ, et la liste est cachée sur mobile", async ({ page }) => {
    await ouvrirSemaine(page);
    await expect(page.getByRole("button", { name: s.raccourcis.bouton })).toBeHidden();
    await chargerEtAccepter(page);
    await ligne(page, "Course").click();
    await page.getByRole("button", { name: s.detail.deplacer }).click();
    await page.getByLabel(s.deplacement.heure).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Du 15 au 21 mars")).toBeVisible();
  });
});

test.describe("la semaine, sur ordinateur", () => {
  test.use({ viewport: { width: 1400, height: 900 }, colorScheme: "light" });

  test("deux colonnes dès 1200 : semaine au centre, séances et action à droite", async ({ page }) => {
    await ouvrirSemaine(page);
    await page.getByRole("button", { name: s.exemple }).click();
    const grille = await page.locator(".ecran-semaine-grille").boundingBox();
    const cote = await page.locator(".ecran-semaine-cote").boundingBox();
    expect(grille).not.toBeNull();
    expect(cote).not.toBeNull();
    expect((cote?.x ?? 0) >= (grille?.x ?? 0) + (grille?.width ?? 0)).toBe(true);
    expect(Math.abs((cote?.y ?? 0) - (grille?.y ?? 0))).toBeLessThan(4);
    // Sur ordinateur, le nom des cours est écrit dans les blocs.
    await expect(page.locator(".semaine-bloc-titre", { hasText: "Cours A" }).first()).toBeVisible();
  });

  test("raccourcis : ? affiche l'aide, les flèches changent de semaine, N ouvre l'horaire", async ({ page }) => {
    await ouvrirSemaine(page);
    await page.getByRole("button", { name: s.exemple }).click();
    await page.keyboard.press("?");
    await expect(page.getByText(s.raccourcis.liste[0][1])).toBeVisible();
    await page.keyboard.press("?");
    await expect(page.getByText(s.raccourcis.liste[0][1])).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Du 22 au 28 mars")).toBeVisible();
    await page.keyboard.press("n");
    await expect(page).toHaveURL(/#\/horaire$/);
  });
});

test.describe("la semaine sur tablette", () => {
  test.use({ viewport: { width: 900, height: 1000 }, colorScheme: "light" });

  test("la semaine est pleine largeur, les séances dessous", async ({ page }) => {
    await ouvrirSemaine(page);
    await page.getByRole("button", { name: s.exemple }).click();
    const grille = await page.locator(".ecran-semaine-grille").boundingBox();
    const cote = await page.locator(".ecran-semaine-cote").boundingBox();
    expect((cote?.y ?? 0) >= (grille?.y ?? 0) + (grille?.height ?? 0) - 1).toBe(true);
  });
});

for (const [nom, largeur, hauteur] of [["mobile", 390, 844], ["ordinateur", 1400, 900]] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité de la semaine, ${nom}, ${theme}`, () => {
      test.use({ viewport: { width: largeur, height: hauteur }, colorScheme: theme });

      test("vide, avec propositions, détail ouvert, déplacement avec avertissement", async ({ page }) => {
        const { erreurs } = await ouvrirSemaine(page);
        const controler = async (): Promise<void> => {
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(rapport.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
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
        await page.getByRole("button", { name: s.exemple }).click();
        await expect(page.getByText(s.etats.proposition(3))).toBeVisible();
        await controler();
        await ligne(page, "Course").click();
        await controler();
        await page.getByRole("button", { name: s.detail.deplacer }).click();
        await page.getByLabel(s.deplacement.heure).fill("03:00");
        await expect(page.getByText(s.deplacement.attention)).toBeVisible();
        await controler();
        expect(erreurs).toEqual([]);
      });
    });
  }
}
