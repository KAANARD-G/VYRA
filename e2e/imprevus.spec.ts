import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const s = fr.semaine;
const sec = fr.secours;

// Lundi 15 mars 2027, 08:00 à Zurich : la séance de Course est aujourd'hui, et le résultat ne change pas.
const MAINTENANT = new Date("2027-03-15T07:00:00Z");

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich" });

/** `fige` : l'heure ne bouge plus. `installee` : l'heure ne bouge que si le test la fait avancer. */
async function ouvrirSemaine(page: Page, horloge: "fige" | "installee" = "fige") {
  const surveillance = await surveiller(page);
  if (horloge === "fige") await page.clock.setFixedTime(MAINTENANT);
  else await page.clock.install({ time: MAINTENANT });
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

const ouvrirJournee = (page: Page) => page.getByRole("button", { name: s.journee.bouton }).click();

test.describe("Ma journée a changé, sur mobile", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("« Ma journée a changé » est le bouton principal quand rien n'attend d'être accepté", async ({ page }) => {
    await ouvrirSemaine(page);
    // Sans horaire, le bouton n'est pas là : on commence par l'horaire.
    await expect(page.getByRole("button", { name: s.journee.bouton })).toHaveCount(0);
    await page.getByRole("button", { name: s.exemple }).click();
    await expect(page.getByText(s.etats.proposition(3))).toBeVisible();
    // Des séances à accepter : le bouton principal est « Accepter », l'autre devient secondaire.
    await expect(page.locator(".bouton-principal")).toHaveCount(1);
    await expect(page.getByRole("button", { name: s.journee.bouton })).toHaveClass(/bouton-secondaire/);
    await page.getByRole("button", { name: s.accepter(3) }).click();
    await expect(page.locator(".bouton-principal")).toHaveCount(1);
    await expect(page.getByRole("button", { name: s.journee.bouton })).toHaveClass(/bouton-principal/);
  });

  test("Je saute : la séance du jour est sautée sans reproche, et Annuler la remet", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrirSemaine(page);
    await chargerEtAccepter(page);

    await ouvrirJournee(page);
    await expect(page.getByRole("group", { name: s.journee.titre })).toBeFocused();
    await page.getByRole("button", { name: s.journee.choix.saute }).click();
    await expect(annonce(page)).toHaveText(s.annonces.sautee);
    await expect(ligne(page, "Course")).toContainText(s.seances.etats.sautee);
    await expect(page.getByText(/échec|raté|dommage|série/i)).toHaveCount(0);

    await page.getByRole("button", { name: s.annulation.bouton }).click();
    await expect(annonce(page)).toHaveText(s.annulation.annule);
    await expect(ligne(page, "Course")).toContainText(s.seances.etats.acceptee);
    await expect(page.getByRole("button", { name: s.annulation.bouton })).toHaveCount(0);
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("le bouton Annuler disparaît après quatre secondes, le détail permet encore de revenir", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await ouvrirJournee(page);
    await page.getByRole("button", { name: s.journee.choix.saute }).click();
    const annuler = page.getByRole("button", { name: s.annulation.bouton });
    await expect(annuler).toBeVisible();
    await expect(annuler).toHaveCount(0, { timeout: 7000 });
    await ligne(page, "Course").click();
    await page.getByRole("button", { name: s.detail.retour }).click();
    await expect(ligne(page, "Course")).toContainText(s.seances.etats.acceptee);
  });

  test("Je n'ai plus le temps : deux touches pour voir une place, une de plus pour la choisir", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await expect(ligne(page, "Course")).toContainText("Lundi");

    await ouvrirJournee(page);
    await page.getByRole("button", { name: s.journee.choix.temps }).click();
    const panneau = page.getByRole("group", {
      name: s.replacement.titre("Course"),
    });
    await expect(panneau).toBeFocused();
    await expect(panneau.getByText(/^(Meilleure place|Option 1 sur \d)$/)).toBeVisible();
    // À partir de demain : la place proposée n'est pas aujourd'hui.
    await expect(panneau.getByText(/^(Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \d+ mars, départ à \d\d:\d\d$/)).toBeVisible();

    const autre = panneau.getByRole("button", { name: s.replacement.autre });
    if (await autre.count()) {
      await autre.click();
      await expect(panneau.getByText(/^Option 2 sur \d$/)).toBeVisible();
    }
    await panneau.getByRole("button", { name: s.replacement.choisir }).click();
    await expect(annonce(page)).toHaveText(s.annonces.replacee);
    await expect(ligne(page, "Course")).not.toContainText("Lundi");
    await expect(ligne(page, "Course")).toContainText(s.seances.deplacee.toLowerCase());

    // Annuler remet la séance à sa place, puis le détail permet de la replacer à nouveau.
    await page.getByRole("button", { name: s.annulation.bouton }).click();
    await expect(ligne(page, "Course")).toContainText("Lundi");
  });

  test("replacer depuis le détail, puis « Revenir à la place d'avant »", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await ligne(page, "Muscu").click();
    await page.getByRole("button", { name: s.detail.replacer }).click();
    const panneau = page.getByRole("group", {
      name: s.replacement.titre("Muscu"),
    });
    await expect(panneau).toBeVisible();
    await panneau.getByRole("button", { name: s.replacement.choisir }).click();
    await expect(annonce(page)).toHaveText(s.annonces.replacee);

    await ligne(page, "Muscu").click();
    await expect(page.getByText(/^Déplacée depuis .*, \d\d:\d\d\.$/)).toBeVisible();
    await page.getByRole("button", { name: s.detail.origineRetour }).click();
    await expect(annonce(page)).toHaveText(s.annonces.origine);
    await expect(ligne(page, "Muscu")).not.toContainText(s.seances.deplacee.toLowerCase());
  });

  test("Un cours a bougé : la séance touchée est signalée, puis replacée", async ({ page }) => {
    const { erreurs } = await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();

    await ouvrirJournee(page);
    await page.getByRole("button", { name: s.journee.choix.cours }).click();
    const formulaire = page.getByRole("group", { name: s.cours.titre });
    await expect(formulaire).toBeVisible();
    // Le Cours B du lundi finit à midi : on le prolonge jusqu'à 16:00.
    await formulaire.getByLabel(s.cours.choix).selectOption({ label: "Cours B, Lundi 10:15" });
    await formulaire.getByLabel(s.cours.debut).fill("10:15");
    await formulaire.getByLabel(s.cours.fin).fill("16:00");
    await formulaire.getByRole("button", { name: s.cours.enregistrer }).click();

    await expect(annonce(page)).toHaveText(s.cours.fait);
    await expect(page.getByText(s.etats.imprevuUne("Course"))).toBeVisible();
    await expect(ligne(page, "Course")).toContainText(s.seances.touche.toLowerCase());
    const panneau = page.getByRole("group", {
      name: s.replacement.titre("Course"),
    });
    await expect(panneau).toBeFocused();
    await panneau.getByRole("button", { name: s.replacement.choisir }).click();
    await expect(annonce(page)).toHaveText(s.annonces.replacee);
    await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();
    expect(erreurs).toEqual([]);
  });

  test("Un cours a bougé sans toucher de séance : on le dit", async ({ page }) => {
    await ouvrirSemaine(page);
    await chargerEtAccepter(page);
    await ouvrirJournee(page);
    await page.getByRole("button", { name: s.journee.choix.cours }).click();
    const formulaire = page.getByRole("group", { name: s.cours.titre });
    await formulaire.getByLabel(s.cours.choix).selectOption({ label: "Cours C, Mardi 08:15" });
    await formulaire.getByLabel(s.cours.fin).fill("09:00");
    await formulaire.getByRole("button", { name: s.cours.enregistrer }).click();
    await expect(annonce(page)).toHaveText(`${s.cours.fait} ${s.cours.pasTouche}`);
    await expect(page.getByText(s.etats["tout-rentre"])).toBeVisible();
    // Le cours répété reprend sa place la semaine suivante.
    await page.getByRole("button", { name: s.suivanteLong }).click();
    await expect(page.getByRole("button", { name: /^Mardi, cours c de 08:15 à 10:00$/ }).first()).toBeVisible();
  });

  test("Je suis fatigué : une séance de secours, plein écran, avec un minuteur qui reste juste", async ({ page }) => {
    const { erreurs, hotesExternes } = await ouvrirSemaine(page, "installee");
    await chargerEtAccepter(page);

    await ouvrirJournee(page);
    await page.getByRole("button", { name: s.journee.choix.fatigue }).click();
    const panneau = page.getByRole("group", {
      name: s.replacement.titre("Course"),
    });
    await expect(panneau.getByText(s.replacement.secoursNote)).toBeVisible();
    await panneau.getByRole("button", { name: s.replacement.secours }).click();
    await expect(annonce(page)).toHaveText(s.annonces.secoursPlacee);
    await expect(ligne(page, "Course")).toContainText(s.seances.secours.toLowerCase());

    await page.getByRole("link", { name: s.detail.commencerSecours }).click();
    await expect(page).toHaveURL(/#\/secours\/.+/);
    await expect(page.getByRole("heading", { level: 1, name: sec.titre })).toBeVisible();
    // Plein écran : plus de barre d'onglets.
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByText(sec.arret)).toBeVisible();
    const minuteur = page.getByRole("timer");
    await expect(minuteur).toHaveText("20:00");

    await page.getByRole("button", { name: sec.commencer }).click();
    await expect(page.getByText(sec.exerciceSur(1, 5))).toBeVisible();
    await expect(page.getByText(sec.arret)).toBeVisible();
    await page.clock.runFor(61_000);
    await expect(minuteur).toHaveText("18:59");
    // Le temps vient de l'heure : un grand saut (écran verrouillé) donne le bon résultat au retour.
    await page.clock.runFor(4 * 60_000);
    await expect(minuteur).toHaveText("14:59");
    await expect(page.getByText(sec.exerciceSur(2, 5))).toBeVisible();

    await page.clock.runFor(16 * 60_000);
    await expect(minuteur).toHaveText("00:00");
    await expect(page.getByText(sec.fini)).toBeVisible();
    await page.getByRole("button", { name: sec.marquerFaite }).click();
    await expect(page).toHaveURL(/#\/semaine$/);
    await expect(ligne(page, "Course")).toContainText(s.seances.etats.faite);
    expect(erreurs).toEqual([]);
    expect(hotesExternes).toEqual([]);
  });

  test("Terminer maintenant arrête la séance de secours sans la marquer comme faite", async ({ page }) => {
    await ouvrirSemaine(page, "installee");
    await chargerEtAccepter(page);
    await ouvrirJournee(page);
    await page.getByRole("button", { name: s.journee.choix.fatigue }).click();
    await page.getByRole("button", { name: s.replacement.secours }).click();
    await page.getByRole("link", { name: s.detail.commencerSecours }).click();
    await page.getByRole("button", { name: sec.commencer }).click();
    await page.getByRole("button", { name: sec.terminer }).click();
    await expect(page.getByText(sec.fini)).toBeVisible();
    await page.getByRole("link", { name: sec.retour }).click();
    await expect(ligne(page, "Course")).toContainText(s.seances.etats.acceptee);
  });

  test("une adresse de secours inconnue ne casse rien", async ({ page }) => {
    await surveiller(page);
    await page.goto("/app/#/secours/inconnue");
    await expect(page.getByText(sec.inconnue)).toBeVisible();
    await page.getByRole("link", { name: sec.retour }).click();
    await expect(page).toHaveURL(/#\/semaine$/);
  });
});

for (const [nom, largeur, hauteur] of [
  ["mobile", 390, 844],
  ["ordinateur", 1400, 900],
] as const) {
  for (const theme of ["dark", "light"] as const) {
    test.describe(`accessibilité des imprévus, ${nom}, ${theme}`, () => {
      test.use({
        viewport: { width: largeur, height: hauteur },
        colorScheme: theme,
      });

      test("panneaux, replacement, cours déplacé et séance de secours", async ({ page }) => {
        const { erreurs } = await ouvrirSemaine(page, "installee");
        const controler = async (): Promise<void> => {
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(
            rapport.violations.map(
              (v) =>
                `${v.id} : ${v.nodes.map((n) => `${n.target.join(" ")} ${n.html.slice(0, 140)} ${JSON.stringify(n.any.map((a): unknown => a.data))}`).join(" | ")}`,
            ),
          ).toEqual([]);
          const debordement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(debordement).toBeLessThanOrEqual(0);
          const petits = await page.evaluate(() =>
            [
              ...document.querySelectorAll<HTMLElement>(
                "button:not(.semaine-bloc-contenu), input:not(.visuellement-cache):not(.case-saisie), select, a[href]",
              ),
            ]
              .map((c) => ({ c, b: c.getBoundingClientRect() }))
              .filter(({ b }) => b.width > 0 && !(b.height >= 48 && b.width >= 48))
              .map(({ c }) => c.outerHTML.slice(0, 90)),
          );
          expect(petits).toEqual([]);
        };

        await chargerEtAccepter(page);
        await ouvrirJournee(page);
        await controler();
        await page.getByRole("button", { name: s.journee.choix.fatigue }).click();
        await expect(page.getByRole("button", { name: s.replacement.secours })).toBeVisible();
        await controler();
        await page.getByRole("button", { name: s.replacement.laisser }).click();

        await ouvrirJournee(page);
        await page.getByRole("button", { name: s.journee.choix.cours }).click();
        await expect(page.getByRole("group", { name: s.cours.titre })).toBeVisible();
        await controler();
        await page.getByRole("group", { name: s.cours.titre }).getByLabel(s.cours.choix).selectOption({ label: "Cours B, Lundi 10:15" });
        await page.getByRole("group", { name: s.cours.titre }).getByLabel(s.cours.fin).fill("16:00");
        await page.getByRole("button", { name: s.cours.enregistrer }).click();
        await expect(page.getByText(s.etats.imprevuUne("Course"))).toBeVisible();
        await controler();
        await page.getByRole("button", { name: s.replacement.laisser }).click();

        await page.goto("/app/#/secours/introuvable");
        await controler();
        expect(erreurs).toEqual([]);
      });

      test("la séance de secours, avant et pendant", async ({ page }) => {
        const { erreurs } = await ouvrirSemaine(page, "installee");
        const controler = async (): Promise<void> => {
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(
            rapport.violations.map(
              (v) =>
                `${v.id} : ${v.nodes.map((n) => `${n.target.join(" ")} ${n.html.slice(0, 140)} ${JSON.stringify(n.any.map((a): unknown => a.data))}`).join(" | ")}`,
            ),
          ).toEqual([]);
          const debordement = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(debordement).toBeLessThanOrEqual(0);
        };
        await chargerEtAccepter(page);
        await ouvrirJournee(page);
        await page.getByRole("button", { name: s.journee.choix.fatigue }).click();
        await page.getByRole("button", { name: s.replacement.secours }).click();
        await page.getByRole("link", { name: s.detail.commencerSecours }).click();
        await expect(page.getByRole("button", { name: sec.commencer })).toBeVisible();
        await controler();
        await page.getByRole("button", { name: sec.commencer }).click();
        await page.clock.runFor(30_000);
        await controler();
        await page.clock.runFor(20 * 60_000);
        await expect(page.getByText(sec.fini)).toBeVisible();
        await controler();
        expect(erreurs).toEqual([]);
      });
    });
  }
}
