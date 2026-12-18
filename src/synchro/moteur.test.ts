import { describe, expect, it } from "vitest";

import { versBase64, versBase32 } from "./codage.ts";
import { ajouter, CLE_ETAT, cours, creerAppareil, creerBanc, persiste, relier, renommer, supprimer, titreDe, titres } from "./banc.ts";
import { ecrireCodeDeSecours } from "./secours.ts";
import { depuisBase64 } from "./codage.ts";
import { deriverCles } from "./crypto.ts";

const MINUTE = 60 * 1000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;

/** Un banc avec deux appareils déjà reliés : A a deux cours, B les a reçus. */
async function deuxAppareils() {
  const banc = creerBanc();
  const a = creerAppareil(banc, "telephone");
  const b = creerAppareil(banc, "ordinateur");
  ajouter(a, cours("c1", "Cours un", 0));
  ajouter(a, cours("c2", "Cours deux", 1));
  await relier(a, b);
  banc.horloge.t += MINUTE;
  return { banc, a, b };
}

const tourComplet = async (...appareils: ReturnType<typeof creerAppareil>[]): Promise<void> => {
  for (const x of appareils) {
    await x.moteur.synchroniser();
  }
};

describe("relier deux appareils", () => {
  it("donne la même semaine aux deux, et signale le nouvel appareil sur l'autre", async () => {
    const { banc, a, b } = await deuxAppareils();
    expect(titres(b)).toEqual(["c1:Cours un", "c2:Cours deux"]);
    expect(b.moteur.etat().statut).toBe("relie");

    await a.moteur.synchroniser();
    const etat = a.moteur.etat();
    if (etat.statut !== "relie") throw new Error("attendu : relié");
    expect(etat.appareils).toHaveLength(2);
    expect(etat.appareils.find((x) => !x.cetAppareil)?.nouveau).toBe(true);
    expect(etat.derniereMiseAJour).toBe(banc.horloge.t);

    a.moteur.marquerVus();
    const apres = a.moteur.etat();
    expect(apres.statut === "relie" && apres.appareils.every((x) => !x.nouveau)).toBe(true);
  });

  it("fusionne un appareil neuf qui avait déjà ses propres données : les deux gardent tout", async () => {
    const banc = creerBanc();
    const a = creerAppareil(banc, "telephone");
    const b = creerAppareil(banc, "ordinateur");
    ajouter(a, cours("a1", "De A"));
    ajouter(b, cours("b1", "De B"));
    await relier(a, b);
    await a.moteur.synchroniser();
    expect(titres(a)).toEqual(["a1:De A", "b1:De B"]);
    expect(titres(b)).toEqual(["a1:De A", "b1:De B"]);
  });

  it("fait passer une modification de l'un à l'autre, une suppression aussi", async () => {
    const { banc, a, b } = await deuxAppareils();
    renommer(b, "c1", "Renommé sur l'ordinateur");
    supprimer(b, "c2");
    banc.horloge.t += MINUTE;
    await tourComplet(b, a);
    expect(titres(a)).toEqual(["c1:Renommé sur l'ordinateur"]);
    expect(titres(b)).toEqual(["c1:Renommé sur l'ordinateur"]);
  });

  it("ne réécrit rien en ligne quand rien n'a changé", async () => {
    const { banc, a } = await deuxAppareils();
    await a.moteur.synchroniser();
    const avant = banc.trace.filter((t) => t.methode === "PUT").length;
    banc.horloge.t += MINUTE;
    await a.moteur.synchroniser();
    await a.moteur.synchroniser();
    expect(banc.trace.filter((t) => t.methode === "PUT")).toHaveLength(avant);
  });
});

describe("modifications en même temps", () => {
  it("deux appareils hors ligne modifient la même séance : la plus récente gagne, les deux se retrouvent d'accord", async () => {
    const { banc, a, b } = await deuxAppareils();
    a.reseau.coupe = true;
    b.reseau.coupe = true;
    renommer(a, "c1", "Version du téléphone");
    banc.horloge.t += 5 * MINUTE;
    renommer(b, "c1", "Version de l'ordinateur");
    banc.horloge.t += 5 * MINUTE;
    a.reseau.coupe = false;
    b.reseau.coupe = false;
    // Peu importe qui se met à jour en premier.
    await tourComplet(a, b, a, b);
    expect(titreDe(a, "c1")).toBe("Version de l'ordinateur");
    expect(titreDe(b, "c1")).toBe("Version de l'ordinateur");
  });

  it("donne le même résultat dans l'autre ordre de mise à jour", async () => {
    const { banc, a, b } = await deuxAppareils();
    a.reseau.coupe = true;
    b.reseau.coupe = true;
    renommer(b, "c1", "Version de l'ordinateur");
    banc.horloge.t += 5 * MINUTE;
    renommer(a, "c1", "Version du téléphone");
    a.reseau.coupe = false;
    b.reseau.coupe = false;
    await tourComplet(b, a, b, a);
    expect(titreDe(a, "c1")).toBe("Version du téléphone");
    expect(titreDe(b, "c1")).toBe("Version du téléphone");
  });

  it("un appareil supprime, l'autre modifie après : la modification gagne, et le contraire aussi", async () => {
    const { banc, a, b } = await deuxAppareils();
    a.reseau.coupe = true;
    b.reseau.coupe = true;
    supprimer(a, "c1");
    banc.horloge.t += 5 * MINUTE;
    renommer(b, "c1", "Modifié après la suppression");
    a.reseau.coupe = false;
    b.reseau.coupe = false;
    await tourComplet(a, b, a, b);
    expect(titres(a)).toContain("c1:Modifié après la suppression");
    expect(titres(b)).toContain("c1:Modifié après la suppression");

    // L'inverse : modifié d'abord, supprimé ensuite.
    a.reseau.coupe = true;
    b.reseau.coupe = true;
    banc.horloge.t += MINUTE;
    renommer(b, "c2", "Modifié avant la suppression");
    banc.horloge.t += 5 * MINUTE;
    supprimer(a, "c2");
    a.reseau.coupe = false;
    b.reseau.coupe = false;
    await tourComplet(b, a, b, a);
    expect(titres(a).some((t) => t.startsWith("c2:"))).toBe(false);
    expect(titres(b).some((t) => t.startsWith("c2:"))).toBe(false);
  });

  it("garde la modification faite pendant que le tour attend le réseau", async () => {
    const { banc, a, b } = await deuxAppareils();
    renommer(b, "c1", "Venu de l'ordinateur");
    await b.moteur.synchroniser();
    banc.horloge.t += MINUTE;
    // Pendant que A lit les copies, la personne modifie autre chose sur A.
    a.reseau.perdre = null;
    const attente = a.moteur.synchroniser();
    renommer(a, "c2", "Pendant l'attente");
    await attente;
    await a.moteur.synchroniser();
    expect(titreDe(a, "c1")).toBe("Venu de l'ordinateur");
    expect(titreDe(a, "c2")).toBe("Pendant l'attente");
    await tourComplet(b);
    expect(titreDe(b, "c2")).toBe("Pendant l'attente");
  });
});

describe("pannes et horloges", () => {
  it("reprend l'envoi après une coupure : rien n'est perdu", async () => {
    const { banc, a, b } = await deuxAppareils();
    renommer(a, "c1", "Changé pendant une coupure");
    a.reseau.couper = (methode, chemin) => methode === "PUT" && chemin.includes("/appareils/");
    await a.moteur.synchroniser();
    const etat = a.moteur.etat();
    expect(etat.statut === "relie" ? etat.erreur : null).toBe("reseau");
    await b.moteur.synchroniser();
    expect(titreDe(b, "c1")).toBe("Cours un");

    a.reseau.couper = null;
    banc.horloge.t += MINUTE;
    await a.moteur.synchroniser();
    const apres = a.moteur.etat();
    expect(apres.statut === "relie" ? apres.erreur : "x").toBeNull();
    await b.moteur.synchroniser();
    expect(titreDe(b, "c1")).toBe("Changé pendant une coupure");
  });

  it("reprend aussi quand la réponse se perd alors que l'envoi a réussi", async () => {
    const { banc, a, b } = await deuxAppareils();
    renommer(a, "c1", "Envoi dont la réponse se perd");
    a.reseau.perdre = (methode, chemin) => methode === "PUT" && chemin.includes("/appareils/");
    await a.moteur.synchroniser();
    a.reseau.perdre = null;
    banc.horloge.t += MINUTE;
    await tourComplet(a, b);
    expect(titreDe(b, "c1")).toBe("Envoi dont la réponse se perd");
    const etat = a.moteur.etat();
    expect(etat.statut === "relie" ? etat.erreur : "x").toBeNull();
  });

  it("ne lève jamais d'erreur sans réseau et garde les données locales", async () => {
    const { a } = await deuxAppareils();
    a.reseau.coupe = true;
    renommer(a, "c1", "Hors ligne");
    await expect(a.moteur.synchroniser()).resolves.toBeUndefined();
    const etat = a.moteur.etat();
    expect(etat.statut === "relie" ? etat.erreur : null).toBe("reseau");
    expect(titreDe(a, "c1")).toBe("Hors ligne");
  });

  it("une horloge en retard ne perd pas une modification faite après avoir lu celle d'un autre", async () => {
    const banc = creerBanc();
    const a = creerAppareil(banc, "telephone");
    const b = creerAppareil(banc, "ordinateur", { decalageMs: -3 * HEURE });
    ajouter(a, cours("c1", "Début"));
    await relier(a, b);
    banc.horloge.t += MINUTE;
    renommer(a, "c1", "Écrit par le téléphone");
    await a.moteur.synchroniser();
    await b.moteur.synchroniser();
    // L'ordinateur a lu la modification du téléphone : sa suivante est plus récente, malgré son horloge en retard.
    banc.horloge.t += MINUTE;
    renommer(b, "c1", "Corrigé sur l'ordinateur");
    await tourComplet(b, a);
    expect(titreDe(a, "c1")).toBe("Corrigé sur l'ordinateur");
    expect(titreDe(b, "c1")).toBe("Corrigé sur l'ordinateur");
  });

  it("une horloge très en avance gagne tant qu'elle l'est, puis tout s'arrange quand la personne remet l'heure", async () => {
    const banc = creerBanc();
    const a = creerAppareil(banc, "telephone");
    const b = creerAppareil(banc, "ordinateur", { decalageMs: 40 * JOUR });
    ajouter(a, cours("c1", "Début"));
    await relier(a, b);
    banc.horloge.t += MINUTE;
    renommer(b, "c1", "Horloge folle");
    await tourComplet(b, a);
    expect(titreDe(a, "c1")).toBe("Horloge folle");

    // L'heure est remise : l'avance démesurée est ramenée à un jour, puis la modification suivante, faite après lecture, gagne.
    b.decalage.ms = 0;
    banc.horloge.t += MINUTE;
    await tourComplet(b, a);
    renommer(a, "c1", "Heure juste");
    banc.horloge.t += MINUTE;
    await tourComplet(a, b, a, b);
    expect(titreDe(a, "c1")).toBe("Heure juste");
    expect(titreDe(b, "c1")).toBe("Heure juste");
  });

  it("refuse une copie abîmée sans toucher aux données locales", async () => {
    const { banc, a, b } = await deuxAppareils();
    renommer(a, "c1", "Avant l'abîme");
    await a.moteur.synchroniser();
    const cle = [...banc.coffre.contenu.keys()].find((k) => k.includes("/appareil/") && k.endsWith(persiste(a)?.idAppareil ?? "?"));
    if (cle === undefined) throw new Error("copie introuvable");
    const entree = banc.coffre.contenu.get(cle);
    const copie = JSON.parse(entree?.texte ?? "{}") as { donnees: string; ecritLe: number };
    const octets = depuisBase64(copie.donnees);
    if (octets === null) throw new Error("copie illisible");
    octets[octets.length - 1] = (octets[octets.length - 1] ?? 0) ^ 1;
    await banc.coffre.ecrire(cle, JSON.stringify({ ...copie, donnees: versBase64(octets) }));
    const avant = titres(b);
    await b.moteur.synchroniser();
    const etat = b.moteur.etat();
    expect(etat.statut === "relie" ? etat.erreur : null).toBe("illisible");
    expect(titres(b)).toEqual(avant);
  });
});

describe("retirer un appareil", () => {
  async function troisAppareils() {
    const { banc, a, b } = await deuxAppareils();
    const c = creerAppareil(banc, "tablette");
    await relier(a, c);
    banc.horloge.t += MINUTE;
    await tourComplet(b, a, c, b);
    return { banc, a, b, c };
  }

  it("coupe l'accès de l'appareil retiré, lui apprend qu'il est retiré, et garde les autres ensemble", async () => {
    const { banc, a, b, c } = await troisAppareils();
    const ancienSecret = persiste(c)?.secret ?? "";
    const idB = b.moteur.etat().statut === "relie" ? b.moteur.etat() : null;
    const cibleId = idB?.statut === "relie" ? idB.appareils.find((x) => x.cetAppareil)?.id : undefined;
    if (cibleId === undefined) throw new Error("identifiant de B introuvable");
    // A retire B.
    expect(await a.moteur.retirer(cibleId)).toBe(true);
    banc.horloge.t += MINUTE;

    // B apprend qu'il est retiré et garde ses données.
    await b.moteur.synchroniser();
    expect(b.moteur.etat().statut).toBe("retire");
    expect(titres(b)).toEqual(["c1:Cours un", "c2:Cours deux"]);

    // C, qui reste, passe au nouveau secret sans rien faire de plus.
    await c.moteur.synchroniser();
    expect(c.moteur.etat().statut).toBe("relie");
    expect(persiste(c)?.secret).not.toBe(ancienSecret);
    expect(persiste(c)?.secret).toBe(persiste(a)?.secret);

    // A et C continuent d'échanger.
    renommer(c, "c1", "Après le retrait");
    banc.horloge.t += MINUTE;
    await tourComplet(c, a);
    expect(titreDe(a, "c1")).toBe("Après le retrait");

    // B ne peut plus rien changer en ligne, même en rejouant ce qu'il avait : l'ancien compte a disparu après le passage de tous.
    renommer(b, "c1", "Écrit par l'appareil retiré");
    await tourComplet(b, a, c);
    expect(titreDe(a, "c1")).toBe("Après le retrait");
    expect(titreDe(c, "c1")).toBe("Après le retrait");
  });

  it("refuse à l'ancien secret de lire ou d'écrire, avant comme après le passage des autres", async () => {
    const { banc, a, b, c } = await troisAppareils();
    const secretB = persiste(b)?.secret ?? "";
    const cles = await deriverCles(depuisBase64(secretB) ?? new Uint8Array());
    const cibleId = persiste(b)?.idAppareil ?? "";
    expect(await a.moteur.retirer(cibleId)).toBe(true);

    const appel = async (methode: string, chemin: string, corps?: unknown) => {
      const { traiter } = await import("../serveur-synchro/gestionnaire.ts");
      return traiter(
        {
          methode,
          segments: chemin.split("/"),
          entete: (n) => (n.toLowerCase() === "authorization" ? `Bearer ${cles.jeton}` : null),
          corps: corps === undefined ? "" : JSON.stringify(corps),
        },
        banc.coffre,
        banc.horloge.t,
      );
    };
    // Le compte est gelé : ni lecture des copies, ni écriture.
    expect((await appel("GET", `compte/${cles.idCompte}/appareils`)).statut).toBe(423);
    expect((await appel("PUT", `compte/${cles.idCompte}/appareils/${cibleId}`, { donnees: "AAAA" })).statut).toBe(423);
    expect((await appel("DELETE", `compte/${cles.idCompte}`)).statut).toBe(423);

    await tourComplet(c, a);
    // Une fois tous passés au nouveau secret, l'ancien compte est supprimé.
    const restes = [...banc.coffre.contenu.keys()].filter((k) => k.startsWith(`compte/${cles.idCompte}/`));
    expect(restes).toEqual([]);
    expect((await appel("GET", `compte/${cles.idCompte}/appareils`)).statut).toBe(404);
  });

  it("ne retire pas un appareil inconnu, ni soi-même", async () => {
    const { a } = await deuxAppareils();
    expect(await a.moteur.retirer("inconnu")).toBe(false);
    expect(await a.moteur.retirer(persiste(a)?.idAppareil ?? "")).toBe(false);
    expect(a.moteur.etat().statut).toBe("relie");
  });

  it("ne change rien si le réseau manque pendant le retrait", async () => {
    const { banc, a, b } = await deuxAppareils();
    await a.moteur.synchroniser();
    const secret = persiste(a)?.secret;
    a.reseau.couper = (_m, chemin) => chemin.endsWith("/geler");
    expect(await a.moteur.retirer(persiste(b)?.idAppareil ?? "")).toBe(false);
    a.reseau.couper = null;
    expect(persiste(a)?.secret).toBe(secret);
    banc.horloge.t += MINUTE;
    renommer(b, "c1", "Toujours relié");
    await tourComplet(b, a);
    expect(titreDe(a, "c1")).toBe("Toujours relié");
    // Le compte créé pour rien a été supprimé : il ne reste qu'un compte.
    const comptes = new Set([...banc.coffre.contenu.keys()].filter((k) => k.startsWith("compte/")).map((k) => k.split("/")[1]));
    expect(comptes.size).toBe(1);
  });
});

describe("arrêter et supprimer", () => {
  it("arrêter retire seulement cet appareil de la liste des autres", async () => {
    const { banc, a, b } = await deuxAppareils();
    await a.moteur.synchroniser();
    await b.moteur.arreter();
    expect(b.moteur.etat().statut).toBe("non-relie");
    expect(titres(b)).toEqual(["c1:Cours un", "c2:Cours deux"]);
    banc.horloge.t += MINUTE;
    await a.moteur.synchroniser();
    const etat = a.moteur.etat();
    expect(etat.statut === "relie" ? etat.appareils.length : 0).toBe(1);
  });

  it("supprimer la copie vide le serveur, et les autres appareils le voient sans tout recréer", async () => {
    const { banc, a, b } = await deuxAppareils();
    expect(await a.moteur.supprimerLaCopie()).toBe(true);
    expect(a.moteur.etat().statut).toBe("non-relie");
    expect([...banc.coffre.contenu.keys()].filter((k) => k.startsWith("compte/"))).toEqual([]);
    banc.horloge.t += MINUTE;
    await b.moteur.synchroniser();
    const etat = b.moteur.etat();
    expect(etat.statut === "relie" ? etat.erreur : null).toBe("supprime");
    expect([...banc.coffre.contenu.keys()].filter((k) => k.startsWith("compte/"))).toEqual([]);
    expect(titres(b)).toEqual(["c1:Cours un", "c2:Cours deux"]);
  });

  it("garde tout tel quel si le réseau manque pendant la suppression", async () => {
    const { a } = await deuxAppareils();
    a.reseau.coupe = true;
    expect(await a.moteur.supprimerLaCopie()).toBe(false);
    expect(a.moteur.etat().statut).toBe("relie");
  });

  it("ne dit pas « supprimée » quand la fonction n'existe tout simplement pas", async () => {
    const { a } = await deuxAppareils();
    a.reseau.reecrire = () => ({ statut: 404, corps: null });
    await a.moteur.synchroniser();
    const etat = a.moteur.etat();
    expect(etat.statut === "relie" ? etat.erreur : null).toBe("reseau");
  });

  it("est inactif quand la configuration le coupe", async () => {
    const banc = creerBanc();
    const a = creerAppareil(banc, "telephone", { disponible: false });
    expect(a.moteur.etat().statut).toBe("non-disponible");
    expect(await a.moteur.demarrerLiaison()).toEqual({ ok: false, raison: "desactive" });
    await a.moteur.synchroniser();
    expect(banc.trace).toHaveLength(0);
  });
});

describe("plusieurs profils sur le même appareil", () => {
  it("a un état de synchronisation par profil, et un profil supprimé emporte son secret", async () => {
    const { a } = await deuxAppareils();
    const premier = a.magasin.etat().profilId;
    expect(a.moteur.etat().statut).toBe("relie");
    a.magasin.creerProfil("Autre");
    a.magasin.changerDeProfil(a.magasin.etat().profils.find((p) => p.id !== premier)?.id ?? "");
    // L'autre profil n'est pas relié : il ne partage rien et n'envoie rien.
    expect(a.moteur.etat().statut).toBe("non-relie");
    a.magasin.changerDeProfil(premier);
    expect(a.moteur.etat().statut).toBe("relie");

    a.magasin.changerDeProfil(a.magasin.etat().profils.find((p) => p.id !== premier)?.id ?? "");
    a.magasin.supprimerProfil(premier);
    expect(a.stockage.cles(`${CLE_ETAT}:`)).toEqual([]);
  });
});

describe("code de secours", () => {
  it("rend les données à un appareil neuf, et ne sert plus après le retrait d'un appareil", async () => {
    const { banc, a, b } = await deuxAppareils();
    const code = await a.moteur.codeDeSecours();
    if (code === null) throw new Error("pas de code de secours");
    const neuf = creerAppareil(banc, "telephone-neuf");
    expect(await neuf.moteur.restaurerDepuisSecours("AAAAA-BBBBB")).toBe("code-invalide");
    expect(await neuf.moteur.restaurerDepuisSecours(code)).toBe("ok");
    expect(titres(neuf)).toEqual(["c1:Cours un", "c2:Cours deux"]);

    // Un appareil relié ne peut pas en prendre un deuxième.
    expect(await neuf.moteur.restaurerDepuisSecours(code)).toBe("deja-relie");

    // Après un retrait, l'ancien code ne donne plus accès à rien.
    expect(await a.moteur.retirer(persiste(b)?.idAppareil ?? "")).toBe(true);
    const autre = creerAppareil(banc, "autre");
    expect(await autre.moteur.restaurerDepuisSecours(code)).toBe("introuvable");
    const nouveauCode = await a.moteur.codeDeSecours();
    expect(nouveauCode).not.toBe(code);
  });

  it("n'existe pas sur un appareil qui n'est pas relié", async () => {
    const a = creerAppareil(creerBanc(), "seul");
    expect(await a.moteur.codeDeSecours()).toBeNull();
  });
});

describe("ce qui part sur le réseau", () => {
  it("ne contient ni le secret, ni le code de secours, ni aucune donnée lisible", async () => {
    const banc = creerBanc();
    const a = creerAppareil(banc, "telephone");
    const b = creerAppareil(banc, "ordinateur");
    ajouter(a, cours("c1", "Séminaire Zéphyr confidentiel"));
    a.magasin.modifier((d) => ({ ...d, prenom: "Prénom Secret" }));
    await relier(a, b);
    renommer(b, "c1", "Titre modifié Zéphyr");
    banc.horloge.t += MINUTE;
    await tourComplet(b, a);
    const code = await a.moteur.codeDeSecours();
    expect(code).not.toBeNull();

    const secret = depuisBase64(persiste(a)?.secret ?? "");
    if (secret === null) throw new Error("secret illisible");
    const formes = [
      persiste(a)?.secret ?? "",
      Array.from(secret, (o) => o.toString(16).padStart(2, "0")).join(""),
      versBase32(secret),
      (code ?? "").replaceAll("-", ""),
      await ecrireCodeDeSecours(secret),
    ];
    const sensibles = ["Zéphyr", "Prénom Secret", "Séminaire", "Cours"];
    const sur_le_reseau = JSON.stringify(banc.trace);
    const chez_le_serveur = JSON.stringify([...banc.coffre.contenu]);
    for (const x of [...formes, ...sensibles]) {
      expect(x.length).toBeGreaterThan(3);
      expect(sur_le_reseau).not.toContain(x);
      expect(chez_le_serveur).not.toContain(x);
    }
    // Aucun appel ne porte autre chose que l'identifiant d'un compte dans l'adresse.
    expect(banc.trace.length).toBeGreaterThan(10);
    for (const t of banc.trace) expect(t.chemin).toMatch(/^\/api\/synchro\/(compte|liaison)(\/|$)/);
  });
});
