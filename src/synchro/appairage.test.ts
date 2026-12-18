import { describe, expect, it } from "vitest";

import { versBase64 } from "./codage.ts";
import { ajouter, cours, creerAppareil, creerBanc, persiste, relier, titres, type Appareil } from "./banc.ts";
import { ecrireCodeLiaison, lireCodeLiaison } from "./code-liaison.ts";
import { nouvellePaire } from "./crypto.ts";
import { SYNCHRO } from "./config.ts";
import type { LiaisonAffichee, LiaisonRejointe, VueLiaison } from "./synchro.ts";

const SECONDE = 1000;
const MINUTE = 60 * SECONDE;

async function ouvrir(e: Appareil): Promise<LiaisonAffichee> {
  const r = await e.moteur.demarrerLiaison();
  if (!r.ok) throw new Error(`liaison impossible : ${r.raison}`);
  return r.liaison;
}

async function rejoindre(n: Appareil, code: string): Promise<LiaisonRejointe> {
  const r = await n.moteur.rejoindre(code);
  if (!r.ok) throw new Error(`jonction impossible : ${r.raison}`);
  return r.liaison;
}

/** Fait avancer les deux côtés jusqu'à ce que les deux affichent un code de vérification. */
async function jusquaVerification(e: LiaisonAffichee, n: LiaisonRejointe): Promise<{ readonly e: VueLiaison; readonly n: VueLiaison }> {
  let ve: VueLiaison = { phase: "attente" };
  let vn: VueLiaison = { phase: "attente" };
  for (let i = 0; i < 8 && !(ve.phase === "verification" && vn.phase === "verification"); i++) {
    vn = await n.interroger();
    ve = await e.interroger();
    // Une alerte ou une fin pendant la préparation est une erreur : on ne réessaie pas, on la montre.
    if (ve.phase !== "attente" && ve.phase !== "verification") break;
    if (vn.phase !== "attente" && vn.phase !== "verification") break;
  }
  return { e: ve, n: vn };
}

function pret() {
  const banc = creerBanc();
  const e = creerAppareil(banc, "telephone");
  const n = creerAppareil(banc, "ordinateur");
  ajouter(e, cours("c1", "Cours un"));
  return { banc, e, n };
}

describe("le code de liaison", () => {
  it("expire après deux minutes", async () => {
    const { banc, e, n } = pret();
    const liaison = await ouvrir(e);
    banc.horloge.t += SYNCHRO.dureeLiaisonMs + SECONDE;
    expect(await n.moteur.rejoindre(liaison.code)).toEqual({ ok: false, raison: "expiree" });
    expect(n.moteur.etat().statut).toBe("non-relie");
  });

  it("laisse deux minutes de plus pour comparer les codes, puis expire", async () => {
    const { banc, e, n } = pret();
    const liaison = await ouvrir(e);
    banc.horloge.t += MINUTE + 50 * SECONDE;
    const rejointe = await rejoindre(n, liaison.code);
    banc.horloge.t += MINUTE + 50 * SECONDE;
    const vues = await jusquaVerification(liaison, rejointe);
    expect(vues.e.phase).toBe("verification");
    banc.horloge.t += 2 * MINUTE + SECONDE;
    expect((await liaison.interroger()).phase).toBe("expiree");
    expect(await liaison.accepter()).toBe(false);
  });

  it("ne sert qu'une fois", async () => {
    const { banc, e, n } = pret();
    const autre = creerAppareil(banc, "tablette");
    const liaison = await ouvrir(e);
    await rejoindre(n, liaison.code);
    expect(await autre.moteur.rejoindre(liaison.code)).toEqual({ ok: false, raison: "deja-utilise" });
  });

  it("est détruit au cinquième essai raté, même avec le bon code ensuite", async () => {
    const { e, n } = pret();
    const liaison = await ouvrir(e);
    const vrai = await lireCodeLiaison(liaison.code);
    if (vrai === null) throw new Error("code illisible");
    const faux = await ecrireCodeLiaison({ idLiaison: vrai.idLiaison, jetonLiaison: "ZZZZZZZZ" });
    const resultats: string[] = [];
    for (let i = 0; i < SYNCHRO.essaisMax; i++) {
      const r = await n.moteur.rejoindre(faux);
      resultats.push(r.ok ? "ok" : r.raison);
    }
    expect(resultats).toEqual(["refuse", "refuse", "refuse", "refuse", "expiree"]);
    expect(await n.moteur.rejoindre(liaison.code)).toEqual({ ok: false, raison: "expiree" });
    expect((await liaison.interroger()).phase).toBe("expiree");
  });

  it("ne compte pas une faute de frappe parmi les cinq essais, et n'envoie rien", async () => {
    const { banc, e, n } = pret();
    const liaison = await ouvrir(e);
    const avant = banc.trace.length;
    for (const faute of ["", "ABC", `${liaison.code.slice(0, -1)}${liaison.code.endsWith("A") ? "B" : "A"}`]) {
      expect(await n.moteur.rejoindre(faute)).toEqual({ ok: false, raison: "code-invalide" });
    }
    expect(banc.trace.length).toBe(avant);
    expect((await rejoindre(n, liaison.code)).interroger).toBeTypeOf("function");
  });

  it("se détruit tout de suite quand on l'annule", async () => {
    const { e, n } = pret();
    const liaison = await ouvrir(e);
    await liaison.annuler();
    expect(await n.moteur.rejoindre(liaison.code)).toEqual({ ok: false, raison: "expiree" });
  });

  it("n'est pas accepté par un appareil déjà relié", async () => {
    const { banc, e, n } = pret();
    await relier(e, n);
    const troisieme = creerAppareil(banc, "tablette");
    const liaison = await ouvrir(e);
    expect(await n.moteur.rejoindre(liaison.code)).toEqual({ ok: false, raison: "deja-relie" });
    expect((await troisieme.moteur.rejoindre(liaison.code)).ok).toBe(true);
  });
});

describe("l'accord de la personne", () => {
  it("ne donne rien au nouvel appareil tant que la personne n'a pas dit « Relier »", async () => {
    const { banc, e, n } = pret();
    const liaison = await ouvrir(e);
    const rejointe = await rejoindre(n, liaison.code);
    const vues = await jusquaVerification(liaison, rejointe);
    expect(vues.e.phase).toBe("verification");
    expect(vues.n.phase).toBe("verification");
    expect(vues.e.phase === "verification" && vues.n.phase === "verification" ? vues.e.code === vues.n.code : false).toBe(true);
    expect(vues.e.phase === "verification" ? vues.e.code : "").toMatch(/^\d{6}$/);
    // Rien n'a été remis : le nouvel appareil n'est pas relié et ne connaît aucun secret.
    expect(persiste(n)).toBeNull();
    expect(banc.trace.some((t) => t.corps.includes('"accepter":true'))).toBe(false);
    expect(titres(n)).toEqual([]);
  });

  it("n'accepte pas avant d'avoir comparé les codes, ni deux fois", async () => {
    const { e, n } = pret();
    const liaison = await ouvrir(e);
    expect(await liaison.accepter()).toBe(false);
    const rejointe = await rejoindre(n, liaison.code);
    await jusquaVerification(liaison, rejointe);
    expect(await liaison.accepter()).toBe(true);
    expect(await liaison.accepter()).toBe(false);
    expect((await rejointe.interroger()).phase).toBe("terminee");
    expect(titres(n)).toEqual(["c1:Cours un"]);
  });

  it("peut être refusée : rien n'est remis, et le code ne sert plus", async () => {
    const { e, n } = pret();
    const liaison = await ouvrir(e);
    const rejointe = await rejoindre(n, liaison.code);
    await jusquaVerification(liaison, rejointe);
    await liaison.refuser();
    expect((await rejointe.interroger()).phase).toBe("refusee");
    expect(persiste(n)).toBeNull();
    expect(n.moteur.etat().statut).toBe("non-relie");
    expect(titres(n)).toEqual([]);
    expect(await liaison.accepter()).toBe(false);
  });

  it("ne remet pas l'enveloppe deux fois", async () => {
    const { banc, e, n } = pret();
    const liaison = await ouvrir(e);
    const rejointe = await rejoindre(n, liaison.code);
    await jusquaVerification(liaison, rejointe);
    await liaison.accepter();
    await rejointe.interroger();
    const lectures = banc.trace.filter((t) => t.chemin.endsWith("/etat") && t.reponse.includes("enveloppe"));
    expect(lectures).toHaveLength(1);
    const apres = await n.moteur.rejoindre(liaison.code);
    expect(apres.ok).toBe(false);
  });
});

describe("un serveur malhonnête", () => {
  it("fait apparaître deux codes différents quand il remplace la clé de l'appareil déjà relié", async () => {
    const { e, n } = pret();
    const intrus = await nouvellePaire();
    n.reseau.reecrire = (_m, chemin, reponse) =>
      chemin.endsWith("/etat") && typeof reponse.corps?.cleE === "string"
        ? { ...reponse, corps: { ...reponse.corps, cleE: versBase64(intrus.publique) } }
        : reponse;
    const liaison = await ouvrir(e);
    const rejointe = await rejoindre(n, liaison.code);
    const vues = await jusquaVerification(liaison, rejointe);
    if (vues.e.phase !== "verification" || vues.n.phase !== "verification") throw new Error("attendu : deux codes");
    expect(vues.e.code).not.toBe(vues.n.code);

    // Si la personne se trompe et relie quand même, le nouvel appareil ne peut pas lire l'enveloppe : il n'est pas relié.
    expect(await liaison.accepter()).toBe(true);
    expect((await rejointe.interroger()).phase).toBe("alerte");
    expect(persiste(n)).toBeNull();
  });

  it("abandonne quand la clé révélée n'est pas celle sur laquelle le nouvel appareil s'était engagé", async () => {
    const { e, n } = pret();
    const intrus = await nouvellePaire();
    e.reseau.reecrire = (methode, chemin, reponse) =>
      methode === "GET" && /\/liaison\/[0-9A-Z]{8}$/.test(chemin) && typeof reponse.corps?.cleN === "string"
        ? { ...reponse, corps: { ...reponse.corps, cleN: versBase64(intrus.publique) } }
        : reponse;
    const liaison = await ouvrir(e);
    const rejointe = await rejoindre(n, liaison.code);
    const vues = await jusquaVerification(liaison, rejointe);
    expect(vues.e.phase).toBe("alerte");
    expect(await liaison.accepter()).toBe(false);
    expect((await rejointe.interroger()).phase).toBe("refusee");
    expect(persiste(n)).toBeNull();
  });

  it("est détecté aussi quand le serveur change la clé dans son propre stockage, après la révélation", async () => {
    const { banc, e, n } = pret();
    const intrus = await nouvellePaire();
    const liaison = await ouvrir(e);
    const rejointe = await rejoindre(n, liaison.code);
    // Dans l'ordre : le nouvel appareil rejoint, l'autre envoie sa clé, le nouvel appareil révèle la sienne.
    expect((await rejointe.interroger()).phase).toBe("attente");
    expect((await liaison.interroger()).phase).toBe("attente");
    expect((await rejointe.interroger()).phase).toBe("verification");
    for (const [cle, entree] of banc.coffre.contenu) {
      if (!cle.startsWith("liaison/")) continue;
      const l = JSON.parse(entree.texte) as Record<string, unknown>;
      expect(typeof l.cleN).toBe("string");
      await banc.coffre.ecrire(cle, JSON.stringify({ ...l, cleN: versBase64(intrus.publique) }));
    }
    expect((await liaison.interroger()).phase).toBe("alerte");
    expect(await liaison.accepter()).toBe(false);
  });
});
