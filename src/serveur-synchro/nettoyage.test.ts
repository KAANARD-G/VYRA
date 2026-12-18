import { describe, expect, it } from "vitest";

import { deriverCles, empreinteDuJeton, nouveauSecret } from "../synchro/crypto.ts";
import { versBase64 } from "../synchro/codage.ts";

const octetsDe0 = (n: number): Uint8Array => new Uint8Array(n);
import { coffreEnMemoire, type Coffre } from "./coffre.ts";
import { traiter } from "./gestionnaire.ts";
import { nettoyer } from "./nettoyage.ts";

const JOUR = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2027, 2, 15, 8, 0);

async function appeler(coffre: Coffre, methode: string, chemin: string, temps: number, jeton?: string, corps?: unknown) {
  return traiter(
    {
      methode,
      segments: chemin.split("/"),
      entete: (n) => (n === "authorization" && jeton !== undefined ? `Bearer ${jeton}` : null),
      corps: corps === undefined ? "" : JSON.stringify(corps),
    },
    coffre,
    temps,
  );
}

async function compteAvecCopie(coffre: Coffre, temps: number) {
  const { idCompte, jeton } = await deriverCles(nouveauSecret());
  await appeler(coffre, "PUT", `compte/${idCompte}`, temps, jeton);
  await appeler(coffre, "PUT", `compte/${idCompte}/appareils/appareil1`, temps, jeton, { donnees: versBase64(octetsDe0(50)) });
  return { id: idCompte, jeton };
}

describe("ménage quotidien", () => {
  it("supprime un compte sans activité depuis 12 mois, pas avant", async () => {
    const coffre = coffreEnMemoire();
    const { id } = await compteAvecCopie(coffre, T0);
    expect(await nettoyer(coffre, T0 + 364 * JOUR)).toEqual({ comptes: 0, liaisons: 0 });
    expect((await coffre.lister(`compte/${id}/`)).length).toBe(2);
    expect(await nettoyer(coffre, T0 + 366 * JOUR)).toEqual({ comptes: 1, liaisons: 0 });
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("garde un compte qu'on utilise, même ancien", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await compteAvecCopie(coffre, T0);
    await appeler(coffre, "GET", `compte/${id}/appareils`, T0 + 300 * JOUR, jeton);
    expect((await nettoyer(coffre, T0 + 400 * JOUR)).comptes).toBe(0);
    expect((await nettoyer(coffre, T0 + 700 * JOUR)).comptes).toBe(1);
  });

  it("supprime un compte gelé depuis plus de 30 jours, enveloppes comprises", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await compteAvecCopie(coffre, T0);
    const neuf = await deriverCles(nouveauSecret());
    await appeler(coffre, "POST", `compte/${id}/geler`, T0, jeton, {
      successeur: await empreinteDuJeton(neuf.jeton),
      enveloppes: { appareil2: versBase64(octetsDe0(40)) },
    });
    expect((await nettoyer(coffre, T0 + 29 * JOUR)).comptes).toBe(0);
    expect((await nettoyer(coffre, T0 + 31 * JOUR)).comptes).toBe(1);
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("retrouve et supprime les restes d'un compte dont la fiche a disparu", async () => {
    const coffre = coffreEnMemoire();
    const { id } = await compteAvecCopie(coffre, T0);
    await coffre.supprimer(`compte/${id}/meta`);
    expect((await nettoyer(coffre, T0)).comptes).toBe(1);
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("supprime les liaisons expirées et garde les autres", async () => {
    const coffre = coffreEnMemoire();
    await coffre.ecrire("liaison/VIEILLE00", JSON.stringify({ expireLe: T0 - 1 }));
    await coffre.ecrire("liaison/ABIMEE00", "pas du json");
    await coffre.ecrire("liaison/NEUVE000", JSON.stringify({ expireLe: T0 + 60_000 }));
    expect(await nettoyer(coffre, T0)).toEqual({ comptes: 0, liaisons: 2 });
    expect([...coffre.contenu.keys()]).toEqual(["liaison/NEUVE000"]);
  });

  it("ne touche à rien d'autre", async () => {
    const coffre = coffreEnMemoire();
    await coffre.ecrire("autre/chose", "x");
    await nettoyer(coffre, T0 + 1000 * JOUR);
    expect([...coffre.contenu.keys()]).toEqual(["autre/chose"]);
  });
});
