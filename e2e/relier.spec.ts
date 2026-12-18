import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext, type Page, type Route } from "@playwright/test";

import { type Coffre, coffreEnMemoire } from "../src/serveur-synchro/coffre.ts";
import { repondre } from "../src/serveur-synchro/http.ts";
import { fr } from "../src/textes/fr.ts";
import { surveiller } from "./surveiller.ts";

const p = fr.profil.relier;
const r = fr.relier;
const h = fr.horaire;
const s = fr.semaine;

test.use({ locale: "fr-CH", timezoneId: "Europe/Zurich", viewport: { width: 390, height: 844 }, colorScheme: "dark" });

/** Un faux serveur pour les deux appareils : le vrai code du serveur, avec un coffre en mémoire. */
interface Reseau {
  readonly coffre: Coffre;
  /** Tout ce qui a été envoyé au serveur : adresse et corps. */
  readonly envoye: string[];
  coupe: boolean;
}

async function relayer(route: Route, reseau: Reseau): Promise<void> {
  const requete = route.request();
  if (reseau.coupe) {
    await route.abort("internetdisconnected");
    return;
  }
  const corps = requete.postData();
  reseau.envoye.push(`${requete.method()} ${requete.url()} ${corps ?? ""}`);
  const entetes = { ...requete.headers() };
  delete entetes["content-length"];
  delete entetes.host;
  const reponse = await repondre(
    new Request(requete.url(), { method: requete.method(), headers: entetes, ...(corps === null ? {} : { body: corps }) }),
    reseau.coffre,
    Date.now(),
    false,
  );
  await route.fulfill({ status: reponse.status, headers: Object.fromEntries(reponse.headers), body: await reponse.text() });
}

async function appareil(browser: Browser, reseau: Reseau): Promise<{ contexte: BrowserContext; page: Page; erreurs: string[] }> {
  const contexte = await browser.newContext({
    locale: "fr-CH",
    timezoneId: "Europe/Zurich",
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    // Le service worker a ses propres tests (hors-ligne.spec.ts). Ici, il empêcherait WebKit de laisser passer le faux serveur.
    serviceWorkers: "block",
  });
  await contexte.route("**/api/synchro/**", (route) => relayer(route, reseau));
  const page = await contexte.newPage();
  const { erreurs } = await surveiller(page);
  return { contexte, page, erreurs };
}

/** Un écran qui vient d'une interrogation (toutes les 2,5 s) : on laisse le temps à un serveur de test lent. */
const ATTENTE_INTERROGATION = 15_000;

const nouveauReseau = (): Reseau => ({ coffre: coffreEnMemoire(), envoye: [], coupe: false });

async function chargerExemple(page: Page): Promise<void> {
  await page.goto("/app/#/semaine");
  await page.getByRole("button", { name: s.exemple }).click();
  await expect(page.getByText(s.etats.proposition(3))).toBeVisible();
}

/** A affiche un code, B le saisit : les deux ont le même code de vérification, A accepte. */
async function relier(a: Page, b: Page, options: { bADesDonnees?: boolean; aDejaRelie?: boolean } = {}): Promise<string> {
  const { bADesDonnees = false, aDejaRelie = false } = options;
  await a.goto("/app/#/profil");
  await a.goto("/app/#/relier");
  // Un appareil déjà relié arrive directement sur « Afficher un code ».
  if (!aDejaRelie) await a.getByRole("button", { name: r.afficher.bouton }).click();
  await a.getByRole("button", { name: r.afficher.bouton }).click();
  const codeAffiche = a.locator(".code-liaison-texte");
  await expect(codeAffiche).toBeVisible();
  const code = (await codeAffiche.innerText()).trim();

  await b.goto("/app/#/relier");
  await b.getByRole("button", { name: r.saisir.titre }).click();
  await b.getByLabel(r.saisir.champ).fill(code);
  await b.getByRole("button", { name: r.saisir.continuer }).click();
  if (bADesDonnees) {
    await expect(b.getByRole("heading", { name: r.donnees.titre })).toBeVisible();
    await expect(b.getByText(r.donnees.texte)).toBeVisible();
    await b.getByRole("button", { name: r.donnees.confirmer }).click();
  } else {
    await expect(b.getByRole("heading", { name: r.donnees.titre })).toHaveCount(0);
  }

  await expect(b.getByText(r.saisir.attenteCode)).toBeVisible({ timeout: ATTENTE_INTERROGATION });
  await expect(a.getByRole("heading", { name: r.verifier.titre })).toBeVisible({ timeout: ATTENTE_INTERROGATION });
  const codeA = (await a.locator(".code-verification-chiffres").innerText()).trim();
  const codeB = (await b.locator(".code-verification-chiffres").innerText()).trim();
  expect(codeA).toMatch(/^\d{3} ?\d{3}$|^\d{6}$/);
  expect(codeB).toBe(codeA);

  await a.getByRole("button", { name: r.verifier.relier }).click();
  await expect(b.getByRole("heading", { name: r.termine.titre })).toBeVisible({ timeout: ATTENTE_INTERROGATION });
  return code;
}

test.describe("relier deux appareils", () => {
  test("code de vérification identique, accord, puis la semaine arrive sur l'autre appareil", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);

    await relier(a.page, b.page);

    await b.page.goto("/app/#/horaire");
    await expect(b.page.getByText(h.resume(8))).toBeVisible();

    // Seul message attendu : celui de notre propre réglage « service worker bloqué ».
    const sansReglage = (erreurs: string[]): string[] =>
      erreurs.filter((e) => !e.includes("Service Worker registration blocked by Playwright"));
    expect(sansReglage(a.erreurs)).toEqual([]);
    expect(sansReglage(b.erreurs)).toEqual([]);
    await a.contexte.close();
    await b.contexte.close();
  });

  test("un appareil qui a déjà des données demande confirmation, puis les deux partagent la même semaine", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);
    await chargerExemple(b.page);

    await relier(a.page, b.page, { bADesDonnees: true });

    await b.page.goto("/app/#/horaire");
    await expect(b.page.getByText(h.resume(8)).or(b.page.getByText(h.resume(16)))).toBeVisible();
    await a.contexte.close();
    await b.contexte.close();
  });

  test("aucune donnée lisible ne part sur le réseau", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);
    const code = await relier(a.page, b.page);
    await a.page.goto("/app/#/profil");
    await a.page.getByRole("button", { name: p.maintenant }).click();

    const tout = reseau.envoye.join("\n");
    expect(reseau.envoye.length).toBeGreaterThan(3);
    for (const lisible of ["Cours A", "Cours F", "lun-1", "titre", "jourIndex", fr.semaine.exemple]) expect(tout).not.toContain(lisible);
    // Le code recopié ne sert qu'une fois : il n'est pas dans les adresses des appels de synchronisation.
    expect(code.length).toBeGreaterThan(10);
    for (const appel of reseau.envoye.filter((x) => x.includes("/compte/"))) expect(appel).not.toContain(code);
    await a.contexte.close();
    await b.contexte.close();
  });

  test("une suppression faite sur un appareil arrive sur l'autre", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);
    await relier(a.page, b.page);

    await a.page.goto("/app/#/horaire");
    await a.page.getByRole("button", { name: h.viderExemple }).click();
    await expect(a.page.getByText(h.resume(0))).toBeVisible();

    // A envoie sa copie, puis B la lit.
    await a.page.goto("/app/#/profil");
    await a.page.getByRole("button", { name: p.maintenant }).click();
    await expect(a.page.getByText(p.enCours)).toHaveCount(0);
    await b.page.goto("/app/#/profil");
    await b.page.getByRole("button", { name: p.maintenant }).click();
    await expect(b.page.getByText(p.enCours)).toHaveCount(0);
    await b.page.goto("/app/#/horaire");
    await expect(b.page.getByText(h.resume(0))).toBeVisible({ timeout: 15_000 });
    await a.contexte.close();
    await b.contexte.close();
  });

  test("retirer l'autre appareil quand il n'y en a que deux : sa copie en ligne est supprimée tout de suite", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);
    await relier(a.page, b.page);

    await a.page.goto("/app/#/profil");
    const ligne = a.page.getByRole("list", { name: p.appareils }).getByRole("listitem");
    await expect(ligne).toHaveCount(2);
    await a.page.getByRole("button", { name: new RegExp(`^${p.retirer}`) }).click();
    await expect(a.page.getByText(p.retirerExplication)).toBeVisible();
    await a.page.getByRole("button", { name: p.retirerConfirmer }).click();
    await expect(ligne).toHaveCount(1);

    // Plus personne d'autre à prévenir : l'ancienne copie disparaît, et B l'apprend à sa prochaine mise à jour.
    await b.page.goto("/app/#/profil");
    await expect(b.page.getByText(p.erreur.supprime)).toBeVisible({ timeout: 15_000 });
    // B garde ses données, et n'écrit plus rien en ligne.
    await b.page.goto("/app/#/horaire");
    await expect(b.page.getByText(h.resume(8))).toBeVisible();
    await a.contexte.close();
    await b.contexte.close();
  });

  test("retirer un appareil quand un troisième est relié : le retiré est prévenu, le troisième suit", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    const c = await appareil(browser, reseau);
    await chargerExemple(a.page);
    await relier(a.page, b.page);
    await relier(a.page, c.page, { aDejaRelie: true });

    await a.page.goto("/app/#/profil");
    const ligne = a.page.getByRole("list", { name: p.appareils }).getByRole("listitem");
    await expect(ligne).toHaveCount(3);
    // Le plus ancien après A : B.
    await a.page
      .getByRole("button", { name: new RegExp(`^${p.retirer}`) })
      .first()
      .click();
    await a.page.getByRole("button", { name: p.retirerConfirmer }).click();
    await expect(ligne).toHaveCount(2);

    await b.page.goto("/app/#/profil");
    await expect(b.page.getByText(p.retire.titre)).toBeVisible({ timeout: 15_000 });
    await b.page.getByRole("button", { name: p.retire.action }).click();
    await expect(b.page.getByRole("button", { name: p.maintenant })).toHaveCount(0);

    // C passe au nouveau secret et reste relié.
    await c.page.goto("/app/#/profil");
    await c.page.getByRole("button", { name: p.maintenant }).click();
    await expect(c.page.getByText(p.enCours)).toHaveCount(0);
    await expect(c.page.getByText(p.retire.titre)).toHaveCount(0);
    await expect(c.page.getByRole("list", { name: p.appareils }).getByRole("listitem")).toHaveCount(2);
    await a.contexte.close();
    await b.contexte.close();
    await c.contexte.close();
  });

  test("le code de secours n'apparaît que sur demande", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);
    await relier(a.page, b.page);

    await a.page.goto("/app/#/profil");
    await expect(a.page.getByText(p.secours.note)).toHaveCount(0);
    await a.page.getByRole("button", { name: p.secours.afficher }).click();
    await expect(a.page.getByText(p.secours.note)).toBeVisible();
    await a.page.getByRole("button", { name: p.secours.masquer }).click();
    await expect(a.page.getByText(p.secours.note)).toHaveCount(0);
    await a.contexte.close();
    await b.contexte.close();
  });

  test("refuser la liaison : l'autre appareil le sait et ne reçoit rien", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);

    await a.page.goto("/app/#/relier");
    await a.page.getByRole("button", { name: r.afficher.bouton }).click();
    await a.page.getByRole("button", { name: r.afficher.bouton }).click();
    const code = (await a.page.locator(".code-liaison-texte").innerText()).trim();
    await b.page.goto("/app/#/relier");
    await b.page.getByRole("button", { name: r.saisir.titre }).click();
    await b.page.getByLabel(r.saisir.champ).fill(code);
    await b.page.getByRole("button", { name: r.saisir.continuer }).click();
    await expect(a.page.getByRole("heading", { name: r.verifier.titre })).toBeVisible({ timeout: ATTENTE_INTERROGATION });
    await a.page.getByRole("button", { name: r.verifier.refuser }).click();

    await expect(b.page.getByText(r.phases.refusee)).toBeVisible({ timeout: 15_000 });
    await b.page.goto("/app/#/horaire");
    await expect(b.page.getByText(h.resume(0))).toBeVisible();
    await a.contexte.close();
    await b.contexte.close();
  });

  test("sans réseau, la semaine reste utilisable et l'erreur est claire", async ({ browser }) => {
    const reseau = nouveauReseau();
    const a = await appareil(browser, reseau);
    const b = await appareil(browser, reseau);
    await chargerExemple(a.page);
    await relier(a.page, b.page);

    reseau.coupe = true;
    await a.page.goto("/app/#/profil");
    await a.page.getByRole("button", { name: p.maintenant }).click();
    await expect(a.page.getByText(p.erreur.reseau)).toBeVisible({ timeout: 15_000 });
    await a.page.goto("/app/#/semaine");
    await expect(a.page.getByRole("heading", { level: 1, name: s.titre })).toBeVisible();

    reseau.coupe = false;
    await a.page.goto("/app/#/profil");
    await a.page.getByRole("button", { name: p.maintenant }).click();
    await expect(a.page.getByText(p.erreur.reseau)).toHaveCount(0, { timeout: 15_000 });
    await a.contexte.close();
    await b.contexte.close();
  });
});

for (const viewport of [
  { nom: "mobile", width: 390, height: 844 },
  { nom: "ordinateur", width: 1280, height: 800 },
]) {
  for (const colorScheme of ["dark", "light"] as const) {
    test.describe(`écrans de liaison, ${viewport.nom}, ${colorScheme}`, () => {
      test(`sans défaut détecté par axe, sans débordement`, async ({ browser }) => {
        const reseau = nouveauReseau();
        const a = await appareil(browser, reseau);
        const b = await appareil(browser, reseau);
        for (const page of [a.page, b.page]) {
          await page.setViewportSize({ width: viewport.width, height: viewport.height });
          await page.emulateMedia({ colorScheme });
        }
        await chargerExemple(a.page);

        const verifier = async (page: Page, nom: string): Promise<void> => {
          await page.evaluate(async () => document.fonts.ready);
          const rapport = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
          expect(rapport.violations.map((v) => `${nom} : ${v.id} ${v.help}`)).toEqual([]);
          const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
          expect(deborde, `${nom} : pas de défilement latéral`).toBe(false);
        };

        await a.page.goto("/app/#/profil");
        await verifier(a.page, "Profil, non relié");
        await a.page.goto("/app/#/relier");
        await verifier(a.page, "Relier, choix");
        await a.page.getByRole("button", { name: r.afficher.bouton }).click();
        await verifier(a.page, "Relier, afficher");
        await a.page.getByRole("button", { name: r.afficher.bouton }).click();
        await expect(a.page.locator(".code-liaison-texte")).toBeVisible();
        await verifier(a.page, "Relier, code affiché");
        const code = (await a.page.locator(".code-liaison-texte").innerText()).trim();

        await b.page.goto("/app/#/relier");
        await b.page.getByRole("button", { name: r.saisir.titre }).click();
        await verifier(b.page, "Relier, saisir");
        await b.page.getByLabel(r.saisir.champ).fill(code);
        await b.page.getByRole("button", { name: r.saisir.continuer }).click();
        await expect(b.page.getByText(r.saisir.attenteCode)).toBeVisible({ timeout: ATTENTE_INTERROGATION });
        await verifier(b.page, "Relier, attente");
        await expect(a.page.getByRole("heading", { name: r.verifier.titre })).toBeVisible({ timeout: ATTENTE_INTERROGATION });
        await verifier(a.page, "Relier, vérification");
        await a.page.getByRole("button", { name: r.verifier.relier }).click();
        await expect(b.page.getByRole("heading", { name: r.termine.titre })).toBeVisible({ timeout: ATTENTE_INTERROGATION });
        await verifier(b.page, "Relier, terminé");

        await a.page.goto("/app/#/profil");
        await expect(a.page.getByRole("list", { name: p.appareils }).getByRole("listitem")).toHaveCount(2);
        await verifier(a.page, "Profil, relié");
        await a.page.getByRole("button", { name: new RegExp(`^${p.retirer}`) }).click();
        await verifier(a.page, "Profil, retrait");
        await a.contexte.close();
        await b.contexte.close();
      });
    });
  }
}
