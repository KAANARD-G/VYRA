import { describe, expect, it } from "vitest";

import { versBase64, versOctets, octetsEgaux } from "./codage.ts";
import { SYNCHRO } from "./config.ts";
import { chiffrerCopie, dechiffrerCopie, lireCopie, type CopieAppareil } from "./copie.ts";
import { chiffrer, contexteCopie, deriverCles, nouveauSecret, nouvellePaire } from "./crypto.ts";

async function copie(id = "app1"): Promise<CopieAppareil> {
  const paire = await nouvellePaire();
  return {
    version: SYNCHRO.versionCopie,
    fiche: { id, nom: "Ordinateur", ajouteLe: 1_700_000_000_000, clePublique: versBase64(paire.publique) },
    elements: [
      { cle: "prenom", valeur: '"Léa"', t: 10, appareil: id },
      { cle: "seance:s1", valeur: null, t: 11, appareil: id },
    ],
  };
}

describe("copie d'un appareil", () => {
  it("se chiffre puis se relit à l'identique", async () => {
    const { idCompte, cleChiffrement } = await deriverCles(nouveauSecret());
    const c = await copie();
    const chiffre = await chiffrerCopie(cleChiffrement, idCompte, c);
    expect(chiffre).not.toBeNull();
    const relue = await dechiffrerCopie(cleChiffrement, idCompte, "app1", chiffre ?? new Uint8Array());
    expect(relue).toEqual(c);
  });

  it("ne contient rien de lisible une fois chiffrée : ni prénom, ni nom d'appareil, ni clé d'élément", async () => {
    const { idCompte, cleChiffrement } = await deriverCles(nouveauSecret());
    const chiffre = (await chiffrerCopie(cleChiffrement, idCompte, await copie())) ?? new Uint8Array();
    const vu = new TextDecoder("latin1").decode(chiffre) + versBase64(chiffre);
    for (const mot of ["Léa", "Ordinateur", "seance", "prenom", "app1"]) expect(vu).not.toContain(mot);
  });

  it("refuse une copie déplacée vers un autre appareil ou un autre compte", async () => {
    const a = await deriverCles(nouveauSecret());
    const autre = await deriverCles(nouveauSecret());
    const chiffre = (await chiffrerCopie(a.cleChiffrement, a.idCompte, await copie("app1"))) ?? new Uint8Array();
    expect(await dechiffrerCopie(a.cleChiffrement, a.idCompte, "app2", chiffre)).toBeNull();
    expect(await dechiffrerCopie(a.cleChiffrement, autre.idCompte, "app1", chiffre)).toBeNull();
    expect(await dechiffrerCopie(autre.cleChiffrement, a.idCompte, "app1", chiffre)).toBeNull();
  });

  it("refuse une copie qui prétend venir d'un autre appareil que celui de son adresse", async () => {
    const { idCompte, cleChiffrement } = await deriverCles(nouveauSecret());
    // Un appareil qui connaît la clé écrit, à l'adresse « app2 », une copie dont la fiche dit « app1 ».
    const menteuse = await copie("app1");
    const clair = versOctets(JSON.stringify(menteuse));
    const chiffre = await chiffrer(cleChiffrement, clair, contexteCopie(idCompte, "app2", SYNCHRO.versionCopie));
    expect(await dechiffrerCopie(cleChiffrement, idCompte, "app2", chiffre)).toBeNull();
  });

  it("refuse une copie de plus de 1 Mo", async () => {
    const { idCompte, cleChiffrement } = await deriverCles(nouveauSecret());
    const c = await copie();
    const gros: CopieAppareil = {
      ...c,
      elements: Array.from({ length: 40 }, (_, i) => ({
        cle: `evenement:${String(i)}`,
        valeur: "x".repeat(30_000),
        t: i,
        appareil: "app1",
      })),
    };
    expect(await chiffrerCopie(cleChiffrement, idCompte, gros)).toBeNull();
  });

  it("ne relit pas un texte modifié", async () => {
    const { idCompte, cleChiffrement } = await deriverCles(nouveauSecret());
    const chiffre = Uint8Array.from((await chiffrerCopie(cleChiffrement, idCompte, await copie())) ?? []);
    chiffre[20] = (chiffre[20] ?? 0) ^ 1;
    expect(await dechiffrerCopie(cleChiffrement, idCompte, "app1", chiffre)).toBeNull();
    expect(octetsEgaux(chiffre, new Uint8Array())).toBe(false);
  });
});

describe("lecture stricte d'une copie", () => {
  const bonne = {
    version: 1,
    fiche: { id: "a", nom: "n", ajouteLe: 1, clePublique: "k" },
    elements: [{ cle: "c", valeur: null, t: 1, appareil: "a" }],
  };

  it("accepte la bonne forme", () => {
    expect(lireCopie(bonne)).not.toBeNull();
  });

  it("refuse tout ce qui s'en écarte", () => {
    expect(lireCopie(null)).toBeNull();
    expect(lireCopie([])).toBeNull();
    expect(lireCopie({ ...bonne, version: 2 })).toBeNull();
    expect(lireCopie({ ...bonne, fiche: null })).toBeNull();
    expect(lireCopie({ ...bonne, fiche: { ...bonne.fiche, nom: "" } })).toBeNull();
    expect(lireCopie({ ...bonne, fiche: { ...bonne.fiche, nom: "n".repeat(61) } })).toBeNull();
    expect(lireCopie({ ...bonne, fiche: { ...bonne.fiche, ajouteLe: -1 } })).toBeNull();
    expect(lireCopie({ ...bonne, elements: "x" })).toBeNull();
    expect(lireCopie({ ...bonne, elements: [{ cle: "c", valeur: 3, t: 1, appareil: "a" }] })).toBeNull();
    expect(lireCopie({ ...bonne, elements: [{ cle: "c", valeur: null, t: 1.5, appareil: "a" }] })).toBeNull();
    expect(lireCopie({ ...bonne, elements: [{ cle: "c", valeur: null, t: -1, appareil: "a" }] })).toBeNull();
    expect(lireCopie({ ...bonne, elements: [{ cle: "", valeur: null, t: 1, appareil: "a" }] })).toBeNull();
    expect(lireCopie({ ...bonne, elements: [{ cle: "c", valeur: "x".repeat(70_000), t: 1, appareil: "a" }] })).toBeNull();
    expect(lireCopie({ ...bonne, elements: [null] })).toBeNull();
  });

  it("ne garde aucun champ en plus", () => {
    const relue = lireCopie({ ...bonne, intrus: 1, fiche: { ...bonne.fiche, extra: 2 }, elements: [{ ...bonne.elements[0], x: 1 }] });
    expect(JSON.stringify(relue)).not.toMatch(/intrus|extra|"x"/);
  });
});
