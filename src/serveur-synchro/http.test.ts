import { describe, expect, it } from "vitest";

import { versBase64 } from "../synchro/codage.ts";
import { SYNCHRO } from "../synchro/config.ts";
import { deriverCles, nouveauSecret } from "../synchro/crypto.ts";
import { coffreEnMemoire } from "./coffre.ts";
import { repondre } from "./http.ts";

const T0 = Date.UTC(2027, 2, 15, 8, 0);
const adresse = (chemin: string): string => `https://exemple.test/api/synchro/${chemin}`;

describe("passage de la requête web à la réponse", () => {
  it("répond en JSON, sans mise en cache", async () => {
    const coffre = coffreEnMemoire();
    const { idCompte, jeton } = await deriverCles(nouveauSecret());
    const r = await repondre(
      new Request(adresse(`compte/${idCompte}`), { method: "PUT", headers: { authorization: `Bearer ${jeton}` } }),
      coffre,
      T0,
      false,
    );
    expect(r.status).toBe(201);
    expect(r.headers.get("content-type")).toBe("application/json");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await r.json()).toEqual({});
  });

  it("transmet le corps et les en-têtes", async () => {
    const coffre = coffreEnMemoire();
    const { idCompte, jeton } = await deriverCles(nouveauSecret());
    const entetes = { authorization: `Bearer ${jeton}` };
    await repondre(new Request(adresse(`compte/${idCompte}`), { method: "PUT", headers: entetes }), coffre, T0, false);
    const donnees = versBase64(new Uint8Array(30));
    const ecrit = await repondre(
      new Request(adresse(`compte/${idCompte}/appareils/appareil1`), {
        method: "PUT",
        headers: entetes,
        body: JSON.stringify({ donnees }),
      }),
      coffre,
      T0,
      false,
    );
    expect(ecrit.status).toBe(200);
    const lu = await repondre(new Request(adresse(`compte/${idCompte}/appareils/appareil1`), { headers: entetes }), coffre, T0, false);
    expect(await lu.json()).toMatchObject({ donnees });
  });

  it("répond 503 quand la synchronisation est coupée par la configuration, sans toucher au stockage", async () => {
    const coffre = coffreEnMemoire();
    const r = await repondre(new Request(adresse("compte/x"), { method: "PUT" }), coffre, T0, true);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erreur: "desactive" });
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("répond 404 hors de /api/synchro/", async () => {
    const r = await repondre(new Request("https://exemple.test/api/autre/x"), coffreEnMemoire(), T0, false);
    expect(r.status).toBe(404);
  });

  it("refuse un corps annoncé trop gros avant de le lire", async () => {
    const r = await repondre(
      new Request(adresse("liaison"), { method: "POST", headers: { "content-length": String(SYNCHRO.corpsMax + 1) }, body: "{}" }),
      coffreEnMemoire(),
      T0,
      false,
    );
    expect(r.status).toBe(413);
  });

  it("ne laisse passer ni erreur interne ni détail : une panne du stockage répond 500 sans trace", async () => {
    const casse = coffreEnMemoire();
    const panne = { ...casse, lire: () => Promise.reject(new Error("secret interne : jeton ABC")) };
    const { idCompte, jeton } = await deriverCles(nouveauSecret());
    const r = await repondre(
      new Request(adresse(`compte/${idCompte}/appareils`), { headers: { authorization: `Bearer ${jeton}` } }),
      panne,
      T0,
      false,
    );
    expect(r.status).toBe(500);
    expect(await r.text()).toBe('{"erreur":"serveur"}');
  });
});
