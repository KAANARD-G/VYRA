import { describe, expect, it } from "vitest";

import { versBase64 } from "../synchro/codage.ts";
import { SYNCHRO } from "../synchro/config.ts";
import { deriverCles, empreinteDuJeton, nouveauSecret, octetsAleatoires } from "../synchro/crypto.ts";
import { coffreEnMemoire, type Coffre } from "./coffre.ts";
import { traiter, type Reponse } from "./gestionnaire.ts";

const T0 = Date.UTC(2027, 2, 15, 8, 0);
const SECONDE = 1000;
const JOUR = 24 * 60 * 60 * SECONDE;

interface Appel {
  readonly jeton?: string;
  readonly entetes?: Readonly<Record<string, string>>;
  readonly corps?: unknown;
  readonly temps?: number;
}

async function appeler(coffre: Coffre, methode: string, chemin: string, a: Appel = {}): Promise<Reponse> {
  const entetes: Record<string, string> = { ...a.entetes };
  if (a.jeton !== undefined) entetes.authorization = `Bearer ${a.jeton}`;
  return traiter(
    {
      methode,
      segments: chemin.split("/").filter((s) => s !== ""),
      entete: (nom) => entetes[nom.toLowerCase()] ?? null,
      corps: a.corps === undefined ? "" : JSON.stringify(a.corps),
    },
    coffre,
    a.temps ?? T0,
  );
}

async function nouveauCompte(coffre: Coffre) {
  const { idCompte, jeton } = await deriverCles(nouveauSecret());
  const r = await appeler(coffre, "PUT", `compte/${idCompte}`, { jeton });
  expect(r.statut).toBe(201);
  return { id: idCompte, jeton };
}

// Au-delà de 64 Ko, getRandomValues refuse : une grande copie de test est faite d'octets nuls (le serveur ne regarde pas le contenu).
const copie = (n = 100): string => versBase64(n <= 1000 ? octetsAleatoires(n) : new Uint8Array(n));

describe("comptes", () => {
  it("se crée avec une preuve, une seule fois, et ne se reprend pas avec une autre", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    expect((await appeler(coffre, "PUT", `compte/${id}`, { jeton })).statut).toBe(200);
    const autre = (await deriverCles(nouveauSecret())).jeton;
    expect((await appeler(coffre, "PUT", `compte/${id}`, { jeton: autre })).statut).toBe(403);
    expect((await appeler(coffre, "PUT", `compte/${id}`)).statut).toBe(401);
  });

  it("refuse un identifiant mal formé et une méthode inconnue", async () => {
    const coffre = coffreEnMemoire();
    const { jeton } = await nouveauCompte(coffre);
    expect((await appeler(coffre, "PUT", "compte/court", { jeton })).statut).toBe(400);
    expect((await appeler(coffre, "PUT", "compte/" + "a".repeat(22) + "/x/y", { jeton })).statut).toBe(404);
    expect((await appeler(coffre, "GET", "ailleurs")).statut).toBe(404);
  });

  it("garde et rend la copie d'un appareil", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    const donnees = copie();
    const ecrit = await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees }, temps: T0 + 5 * SECONDE });
    expect(ecrit.statut).toBe(200);
    const lue = await appeler(coffre, "GET", `compte/${id}/appareils/appareil1`, { jeton });
    expect(lue.corps).toMatchObject({ donnees, ecritLe: T0 + 5 * SECONDE });
    const liste = await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton });
    expect(liste.corps).toMatchObject({ appareils: [{ id: "appareil1" }] });
    expect((await appeler(coffre, "GET", `compte/${id}/appareils/inconnu1`, { jeton })).statut).toBe(404);
  });

  it("change de version à chaque écriture, pour qu'un appareil sache ce qui est nouveau", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees: copie() } });
    const v1 = ((await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton })).corps?.appareils as { version: string }[])[0]?.version;
    await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees: copie() } });
    const v2 = ((await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton })).corps?.appareils as { version: string }[])[0]?.version;
    expect(v1).toBeDefined();
    expect(v2).not.toBe(v1);
  });

  it("refuse l'accès sans preuve ou avec la preuve d'un autre compte", async () => {
    const coffre = coffreEnMemoire();
    const a = await nouveauCompte(coffre);
    const b = await nouveauCompte(coffre);
    await appeler(coffre, "PUT", `compte/${a.id}/appareils/appareil1`, { jeton: a.jeton, corps: { donnees: copie() } });
    for (const methode of ["GET", "PUT", "DELETE"]) {
      expect((await appeler(coffre, methode, `compte/${a.id}/appareils/appareil1`, { corps: { donnees: copie() } })).statut).toBe(401);
      expect(
        (await appeler(coffre, methode, `compte/${a.id}/appareils/appareil1`, { jeton: b.jeton, corps: { donnees: copie() } })).statut,
      ).toBe(403);
    }
    expect((await appeler(coffre, "GET", `compte/${a.id}/appareils`, { jeton: b.jeton })).statut).toBe(403);
    expect((await appeler(coffre, "DELETE", `compte/${a.id}`, { jeton: b.jeton })).statut).toBe(403);
    // Une preuve malformée n'est même pas comparée.
    expect((await appeler(coffre, "GET", `compte/${a.id}/appareils`, { jeton: "trop-court" })).statut).toBe(401);
    expect((await appeler(coffre, "GET", `compte/${"z".repeat(22)}/appareils`, { jeton: a.jeton })).statut).toBe(404);
  });

  it("limite la taille d'une copie à 1 Mo, et les copies à huit appareils", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    expect(
      (await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees: copie(SYNCHRO.tailleCopieMax) } }))
        .statut,
    ).toBe(200);
    expect(
      (await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees: copie(SYNCHRO.tailleCopieMax + 1) } }))
        .statut,
    ).toBe(413);
    expect(
      (await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees: "pas du base64 !" } })).statut,
    ).toBe(413);
    expect((await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: {} })).statut).toBe(400);
    for (let i = 2; i <= SYNCHRO.appareilsMax; i++) {
      expect(
        (await appeler(coffre, "PUT", `compte/${id}/appareils/appareil${String(i)}`, { jeton, corps: { donnees: copie() } })).statut,
      ).toBe(200);
    }
    expect((await appeler(coffre, "PUT", `compte/${id}/appareils/appareil9`, { jeton, corps: { donnees: copie() } })).statut).toBe(409);
    // Un appareil déjà présent peut toujours réécrire sa copie.
    expect((await appeler(coffre, "PUT", `compte/${id}/appareils/appareil3`, { jeton, corps: { donnees: copie() } })).statut).toBe(200);
  });

  it("refuse un corps de plus de 2 Mo", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    const r = await traiter(
      {
        methode: "PUT",
        segments: ["compte", id, "appareils", "appareil1"],
        entete: (n) => (n === "authorization" ? `Bearer ${jeton}` : null),
        corps: "x".repeat(SYNCHRO.corpsMax + 1),
      },
      coffre,
      T0,
    );
    expect(r.statut).toBe(413);
  });

  it("supprime tout d'un coup", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    for (const d of ["appareil1", "appareil2"])
      await appeler(coffre, "PUT", `compte/${id}/appareils/${d}`, { jeton, corps: { donnees: copie() } });
    expect((await appeler(coffre, "DELETE", `compte/${id}/appareils/appareil1`, { jeton })).statut).toBe(200);
    expect((await coffre.lister(`compte/${id}/appareil/`)).length).toBe(1);
    expect((await appeler(coffre, "DELETE", `compte/${id}`, { jeton })).statut).toBe(200);
    expect([...coffre.contenu.keys()]).toEqual([]);
    expect((await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton })).statut).toBe(404);
  });

  it("ne garde jamais le jeton, seulement son empreinte, et rien de lisible", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    await appeler(coffre, "PUT", `compte/${id}/appareils/appareil1`, { jeton, corps: { donnees: copie() } });
    const tout = JSON.stringify([...coffre.contenu]);
    expect(tout).not.toContain(jeton);
    expect(tout).toContain(await empreinteDuJeton(jeton));
    for (const mot of ["prenom", "seance", "Cours"]) expect(tout).not.toContain(mot);
  });

  it("ne répète jamais un jeton dans une réponse, même d'erreur", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    const mauvais = (await deriverCles(nouveauSecret())).jeton;
    for (const r of [
      await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton: mauvais }),
      await appeler(coffre, "PUT", `compte/${id}`, { jeton: mauvais }),
      await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton }),
    ]) {
      expect(JSON.stringify(r)).not.toContain(jeton);
      expect(JSON.stringify(r)).not.toContain(mauvais);
    }
  });

  it("met à jour la dernière activité au plus une fois par jour", async () => {
    const coffre = coffreEnMemoire();
    const { id, jeton } = await nouveauCompte(coffre);
    const activite = async (): Promise<number> =>
      (JSON.parse((await coffre.lire(`compte/${id}/meta`))?.texte ?? "{}") as { activite: number }).activite;
    await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton, temps: T0 + 2 * 60 * 60 * SECONDE });
    expect(await activite()).toBe(T0);
    await appeler(coffre, "GET", `compte/${id}/appareils`, { jeton, temps: T0 + 2 * JOUR });
    expect(await activite()).toBe(T0 + 2 * JOUR);
  });
});

describe("retirer un appareil : le compte gelé", () => {
  async function mise(coffre: Coffre) {
    const ancien = await nouveauCompte(coffre);
    for (const d of ["appareilA", "appareilB", "appareilX"])
      await appeler(coffre, "PUT", `compte/${ancien.id}/appareils/${d}`, { jeton: ancien.jeton, corps: { donnees: copie() } });
    const neuf = await deriverCles(nouveauSecret());
    const successeur = await empreinteDuJeton(neuf.jeton);
    return { ancien, neuf, successeur };
  }

  it("dépose les enveloppes et gèle d'un seul coup", async () => {
    const coffre = coffreEnMemoire();
    const { ancien, successeur } = await mise(coffre);
    const r = await appeler(coffre, "POST", `compte/${ancien.id}/geler`, {
      jeton: ancien.jeton,
      corps: { successeur, enveloppes: { appareilB: copie(80) } },
    });
    expect(r.statut).toBe(200);
    // Plus aucune écriture ni lecture de copie avec l'ancien jeton.
    expect(
      (await appeler(coffre, "PUT", `compte/${ancien.id}/appareils/appareilX`, { jeton: ancien.jeton, corps: { donnees: copie() } }))
        .statut,
    ).toBe(423);
    expect((await appeler(coffre, "GET", `compte/${ancien.id}/appareils/appareilA`, { jeton: ancien.jeton })).statut).toBe(423);
    expect((await appeler(coffre, "DELETE", `compte/${ancien.id}`, { jeton: ancien.jeton })).statut).toBe(423);
  });

  it("laisse lire les enveloppes avec l'ancien jeton, mais seul le nouveau les supprime", async () => {
    const coffre = coffreEnMemoire();
    const { ancien, neuf, successeur } = await mise(coffre);
    const enveloppe = copie(80);
    await appeler(coffre, "POST", `compte/${ancien.id}/geler`, {
      jeton: ancien.jeton,
      corps: { successeur, enveloppes: { appareilB: enveloppe } },
    });
    const lue = await appeler(coffre, "GET", `compte/${ancien.id}/enveloppes/appareilB`, { jeton: ancien.jeton });
    expect(lue.statut).toBe(200);
    expect((await appeler(coffre, "GET", `compte/${ancien.id}/enveloppes`, { jeton: ancien.jeton })).corps).toEqual({
      enveloppes: ["appareilB"],
    });
    // L'appareil retiré (qui connaît l'ancien jeton) ne peut ni détruire les enveloppes ni le compte.
    expect((await appeler(coffre, "DELETE", `compte/${ancien.id}/enveloppes/appareilB`, { jeton: ancien.jeton })).statut).toBe(403);
    expect((await appeler(coffre, "DELETE", `compte/${ancien.id}/enveloppes/appareilB`, { jeton: neuf.jeton })).statut).toBe(200);
    expect((await appeler(coffre, "GET", `compte/${ancien.id}/enveloppes/appareilB`, { jeton: ancien.jeton })).statut).toBe(404);
    expect((await appeler(coffre, "DELETE", `compte/${ancien.id}`, { jeton: neuf.jeton })).statut).toBe(200);
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("refuse un deuxième gel, un gel sans preuve valide et des enveloppes invalides", async () => {
    const coffre = coffreEnMemoire();
    const { ancien, successeur } = await mise(coffre);
    const base = { jeton: ancien.jeton };
    expect(
      (await appeler(coffre, "POST", `compte/${ancien.id}/geler`, { ...base, corps: { successeur: "court", enveloppes: {} } })).statut,
    ).toBe(400);
    expect(
      (await appeler(coffre, "POST", `compte/${ancien.id}/geler`, { ...base, corps: { successeur, enveloppes: { "!": copie() } } })).statut,
    ).toBe(400);
    expect(
      (
        await appeler(coffre, "POST", `compte/${ancien.id}/geler`, {
          ...base,
          corps: { successeur, enveloppes: { appareilB: "pas du base64 !" } },
        })
      ).statut,
    ).toBe(400);
    expect(
      (
        await appeler(coffre, "POST", `compte/${ancien.id}/geler`, {
          ...base,
          corps: { successeur, enveloppes: { appareilB: copie(5000) } },
        })
      ).statut,
    ).toBe(400);
    expect((await appeler(coffre, "POST", `compte/${ancien.id}/geler`, { ...base, corps: { successeur, enveloppes: {} } })).statut).toBe(
      200,
    );
    expect((await appeler(coffre, "POST", `compte/${ancien.id}/geler`, { ...base, corps: { successeur, enveloppes: {} } })).statut).toBe(
      409,
    );
    expect(
      (
        await appeler(coffre, "POST", `compte/${ancien.id}/geler`, {
          jeton: (await deriverCles(nouveauSecret())).jeton,
          corps: { successeur, enveloppes: {} },
        })
      ).statut,
    ).toBe(403);
  });

  it("n'a pas d'enveloppes tant que le compte n'est pas gelé", async () => {
    const coffre = coffreEnMemoire();
    const { ancien } = await mise(coffre);
    expect((await appeler(coffre, "GET", `compte/${ancien.id}/enveloppes`, { jeton: ancien.jeton })).statut).toBe(404);
  });
});

// ------------------------------------------------------------------

const ID = "ABCD1234";
const JETON_LIAISON = "WXYZ5678";

async function ouvrirLiaison(coffre: Coffre, temps = T0, id = ID, jeton = JETON_LIAISON) {
  const proprietaire = (await deriverCles(nouveauSecret())).jeton;
  const r = await appeler(coffre, "POST", "liaison", {
    temps,
    corps: { idLiaison: id, empreinteJeton: await empreinteDuJeton(jeton), empreinteProprietaire: await empreinteDuJeton(proprietaire) },
  });
  return { r, proprietaire };
}

const nouvel = (jeton = JETON_LIAISON): Record<string, string> => ({ "x-liaison-jeton": jeton });
const proprio = (p: string): Record<string, string> => ({ "x-liaison-proprietaire": p });

describe("liaisons", () => {
  it("s'ouvre une fois par identifiant, avec des identifiants bien formés", async () => {
    const coffre = coffreEnMemoire();
    const { r } = await ouvrirLiaison(coffre);
    expect(r.statut).toBe(201);
    expect(r.corps).toEqual({ expireLe: T0 + SYNCHRO.dureeLiaisonMs });
    expect((await ouvrirLiaison(coffre)).r.statut).toBe(409);
    expect((await ouvrirLiaison(coffre, T0, "ABC")).r.statut).toBe(400);
    expect((await ouvrirLiaison(coffre, T0, "ABCDEFGU")).r.statut).toBe(400);
    expect(
      (await appeler(coffre, "POST", "liaison", { corps: { idLiaison: "ZZZZ9999", empreinteJeton: "x", empreinteProprietaire: "y" } }))
        .statut,
    ).toBe(400);
  });

  it("déroule les étapes dans l'ordre, jusqu'à l'enveloppe, qui ne se lit qu'une fois", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    const E = proprio(proprietaire);
    const engagement = copie(32);
    const cleE = copie(65);
    const cleN = copie(65);
    const nonce = copie(16);
    const enveloppe = copie(90);

    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: E })).corps).toMatchObject({ etat: "ouverte" });
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement }, temps: T0 + SECONDE })).statut,
    ).toBe(200);
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: E })).corps).toMatchObject({ etat: "rejointe", engagement });
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).corps).toMatchObject({ etat: "rejointe" });
    expect((await appeler(coffre, "PUT", `liaison/${ID}/cle-e`, { entetes: E, corps: { cleE } })).statut).toBe(200);
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).corps).toMatchObject({ etat: "cle-e", cleE });
    expect((await appeler(coffre, "POST", `liaison/${ID}/revelation`, { entetes: nouvel(), corps: { cleN, nonce } })).statut).toBe(200);
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: E })).corps).toMatchObject({ etat: "revelee", cleN, nonce });
    expect((await appeler(coffre, "POST", `liaison/${ID}/decision`, { entetes: E, corps: { accepter: true, enveloppe } })).statut).toBe(
      200,
    );
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).corps).toEqual({ etat: "acceptee", enveloppe });
    // La liaison a disparu : plus rien à lire ni à rejouer.
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).statut).toBe(404);
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("ne sert qu'une fois : un second appareil qui connaît le code arrive trop tard", async () => {
    const coffre = coffreEnMemoire();
    await ouvrirLiaison(coffre);
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } })).statut).toBe(
      200,
    );
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } })).statut).toBe(
      409,
    );
  });

  it("détruit la liaison au cinquième jeton faux, même si le bon arrive ensuite", async () => {
    const coffre = coffreEnMemoire();
    await ouvrirLiaison(coffre);
    for (let i = 1; i < SYNCHRO.essaisMax; i++) {
      const r = await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, {
        entetes: nouvel("AAAA000" + String(i)),
        corps: { engagement: copie(32) },
      });
      expect(r.statut).toBe(403);
    }
    const cinquieme = await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, {
      entetes: nouvel("AAAA0009"),
      corps: { engagement: copie(32) },
    });
    expect(cinquieme.statut).toBe(410);
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } })).statut).toBe(
      404,
    );
    expect([...coffre.contenu.keys()]).toEqual([]);
  });

  it("garde le bon code utilisable après quatre essais ratés", async () => {
    const coffre = coffreEnMemoire();
    await ouvrirLiaison(coffre);
    for (let i = 1; i < SYNCHRO.essaisMax; i++)
      await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, {
        entetes: nouvel("AAAA000" + String(i)),
        corps: { engagement: copie(32) },
      });
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } })).statut).toBe(
      200,
    );
  });

  it("compte aussi les mauvais jetons de l'appareil qui affiche le code, et refuse de mélanger les deux rôles", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    // Le jeton du code ne donne aucun droit côté propriétaire, et inversement.
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: proprio(JETON_LIAISON) })).statut).toBe(403);
    expect(
      (
        await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, {
          entetes: nouvel(proprietaire.slice(0, 8).toUpperCase()),
          corps: { engagement: copie(32) },
        })
      ).statut,
    ).toBe(403);
    for (let i = 0; i < 2; i++) await appeler(coffre, "GET", `liaison/${ID}`, { entetes: proprio("x".repeat(43)) });
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: proprio("x".repeat(43)) })).statut).toBe(410);
  });

  it("expire 2 minutes après sa création, et laisse 2 minutes de plus une fois utilisée", async () => {
    const coffre = coffreEnMemoire();
    const a = await ouvrirLiaison(coffre, T0);
    const juste = T0 + SYNCHRO.dureeLiaisonMs;
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) }, temps: juste + 1 }))
        .statut,
    ).toBe(410);
    expect([...coffre.contenu.keys()]).toEqual([]);

    await ouvrirLiaison(coffre, T0);
    expect(
      (
        await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, {
          entetes: nouvel(),
          corps: { engagement: copie(32) },
          temps: T0 + 100 * SECONDE,
        })
      ).statut,
    ).toBe(200);
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: proprio(a.proprietaire), temps: T0 + 100 * SECONDE })).statut).toBe(
      403,
    );
  });

  it("laisse le temps de comparer les codes après la jonction, puis expire", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre, T0);
    await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, {
      entetes: nouvel(),
      corps: { engagement: copie(32) },
      temps: T0 + 100 * SECONDE,
    });
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: proprio(proprietaire), temps: T0 + 200 * SECONDE })).statut).toBe(200);
    expect((await appeler(coffre, "GET", `liaison/${ID}`, { entetes: proprio(proprietaire), temps: T0 + 221 * SECONDE })).statut).toBe(410);
  });

  it("refuse une étape faite dans le désordre", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    const E = proprio(proprietaire);
    expect((await appeler(coffre, "PUT", `liaison/${ID}/cle-e`, { entetes: E, corps: { cleE: copie(65) } })).statut).toBe(409);
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/revelation`, { entetes: nouvel(), corps: { cleN: copie(65), nonce: copie(16) } }))
        .statut,
    ).toBe(409);
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/decision`, { entetes: E, corps: { accepter: true, enveloppe: copie(50) } })).statut,
    ).toBe(409);
    await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } });
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/revelation`, { entetes: nouvel(), corps: { cleN: copie(65), nonce: copie(16) } }))
        .statut,
    ).toBe(409);
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).corps).toEqual({ etat: "rejointe" });
  });

  it("refuse des clés, un engagement ou une enveloppe de la mauvaise taille", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    const E = proprio(proprietaire);
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(31) } })).statut).toBe(
      400,
    );
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: {} })).statut).toBe(400);
    await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } });
    expect((await appeler(coffre, "PUT", `liaison/${ID}/cle-e`, { entetes: E, corps: { cleE: copie(64) } })).statut).toBe(400);
    await appeler(coffre, "PUT", `liaison/${ID}/cle-e`, { entetes: E, corps: { cleE: copie(65) } });
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/revelation`, { entetes: nouvel(), corps: { cleN: copie(65), nonce: copie(15) } }))
        .statut,
    ).toBe(400);
    await appeler(coffre, "POST", `liaison/${ID}/revelation`, { entetes: nouvel(), corps: { cleN: copie(65), nonce: copie(16) } });
    expect(
      (await appeler(coffre, "POST", `liaison/${ID}/decision`, { entetes: E, corps: { accepter: true, enveloppe: copie(5000) } })).statut,
    ).toBe(400);
    expect((await appeler(coffre, "POST", `liaison/${ID}/decision`, { entetes: E, corps: { accepter: "oui" } })).statut).toBe(400);
  });

  it("dit « refusé » au nouvel appareil, puis oublie la liaison", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    const E = proprio(proprietaire);
    await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } });
    await appeler(coffre, "PUT", `liaison/${ID}/cle-e`, { entetes: E, corps: { cleE: copie(65) } });
    await appeler(coffre, "POST", `liaison/${ID}/revelation`, { entetes: nouvel(), corps: { cleN: copie(65), nonce: copie(16) } });
    expect((await appeler(coffre, "POST", `liaison/${ID}/decision`, { entetes: E, corps: { accepter: false } })).statut).toBe(200);
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).corps).toEqual({ etat: "refusee" });
    expect((await appeler(coffre, "GET", `liaison/${ID}/etat`, { entetes: nouvel() })).statut).toBe(404);
  });

  it("n'accepte qu'un seul des deux appareils qui rejoignent en même temps", async () => {
    const coffre = coffreEnMemoire();
    await ouvrirLiaison(coffre);
    const essais = await Promise.all(
      Array.from({ length: 6 }, () =>
        appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } }),
      ),
    );
    expect(essais.filter((r) => r.statut === 200)).toHaveLength(1);
    expect(essais.filter((r) => r.statut !== 200).every((r) => r.statut === 409)).toBe(true);
  });

  it("se détruit tout de suite quand l'appareil qui l'affiche l'annule, et pas à la demande d'un autre", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    // Le jeton du code ne suffit pas : seul le propriétaire annule.
    expect((await appeler(coffre, "DELETE", `liaison/${ID}`, { entetes: nouvel() })).statut).toBe(403);
    expect((await appeler(coffre, "DELETE", `liaison/${ID}`, { entetes: proprio(proprietaire) })).statut).toBe(200);
    // Le code ne sert plus : il est introuvable, pour tous.
    expect((await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } })).statut).toBe(404);
    expect((await appeler(coffre, "DELETE", `liaison/${ID}`, { entetes: proprio(proprietaire) })).statut).toBe(404);
  });

  it("ne garde ni le jeton du code, ni celui du propriétaire", async () => {
    const coffre = coffreEnMemoire();
    const { proprietaire } = await ouvrirLiaison(coffre);
    await appeler(coffre, "POST", `liaison/${ID}/rejoindre`, { entetes: nouvel(), corps: { engagement: copie(32) } });
    const tout = JSON.stringify([...coffre.contenu]);
    expect(tout).not.toContain(JETON_LIAISON);
    expect(tout).not.toContain(proprietaire);
  });
});
