/**
 * Le serveur de « Relier mes appareils » (docs/SYNCHRO.md), sans rien d'autre que du calcul : il reçoit une
 * requête décrite en texte, parle à un `Coffre`, et répond. Netlify n'apparaît que dans `netlify/functions/`.
 *
 * Ce que le serveur voit : des identifiants dérivés du secret, des copies chiffrées, des empreintes de jetons.
 * Jamais le secret, jamais une donnée lisible. Il n'écrit aucun journal et ne répète jamais un jeton dans une réponse.
 */

import { depuisBase64, octetsEgaux, versBase64, versOctets } from "../synchro/codage.ts";
import { SYNCHRO } from "../synchro/config.ts";
import { empreinte } from "../synchro/crypto.ts";
import type { Coffre } from "./coffre.ts";

export interface Requete {
  readonly methode: string;
  /** Ce qui suit `/api/synchro/` dans l'adresse, découpé sur les `/`. */
  readonly segments: readonly string[];
  readonly entete: (nom: string) => string | null;
  readonly corps: string;
}

export interface Reponse {
  readonly statut: number;
  readonly corps: Readonly<Record<string, unknown>> | null;
}

const ok = (corps: Record<string, unknown> | null = {}, statut = 200): Reponse => ({ statut, corps });
const erreur = (statut: number, raison: string): Reponse => ({ statut, corps: { erreur: raison } });

const JOUR = 24 * 60 * 60 * 1000;
const TENTATIVES_ECRITURE = 4;
const ENVELOPPE_MAX = 4096;
const ID_COMPTE = /^[A-Za-z0-9_-]{22}$/;
const ID_APPAREIL = /^[A-Za-z0-9_-]{6,32}$/;
const ID_LIAISON = /^[0-9A-HJKMNP-TV-Z]{8}$/;
const JETON = /^[A-Za-z0-9_-]{43}$/;
const JETON_LIAISON = /^[0-9A-HJKMNP-TV-Z]{8}$/;
const EMPREINTE = /^[A-Za-z0-9_-]{43}$/;

// --- outils ---

async function empreinteTexte(texte: string): Promise<Uint8Array> {
  return empreinte(versOctets(texte));
}

/** Compare le jeton reçu à l'empreinte gardée, en temps constant. */
async function jetonCorrespond(recu: string | null, empreinteGardee: string): Promise<boolean> {
  if (recu === null) return false;
  const attendu = depuisBase64(empreinteGardee);
  if (attendu === null) return false;
  return octetsEgaux(await empreinteTexte(recu), attendu);
}

function jetonPorteur(req: Requete): string | null {
  const brut = req.entete("authorization");
  if (!brut?.startsWith("Bearer ")) return null;
  const jeton = brut.slice("Bearer ".length).trim();
  return JETON.test(jeton) ? jeton : null;
}

function lireCorps(req: Requete): Record<string, unknown> | null {
  if (req.corps === "") return {};
  try {
    const v: unknown = JSON.parse(req.corps);
    return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Un texte en base64 qui décrit au plus `max` octets. Renvoie `null` si ce n'est pas le cas. */
function octetsDe(valeur: unknown, max: number, exactement?: number): string | null {
  if (typeof valeur !== "string" || valeur.length === 0 || valeur.length > Math.ceil((max * 4) / 3) + 4) return null;
  const octets = depuisBase64(valeur);
  if (octets === null || octets.length > max) return null;
  if (exactement !== undefined && octets.length !== exactement) return null;
  return valeur;
}

/** Lit, change et réécrit une entrée JSON, sans jamais écraser l'écriture d'un autre appel. */
async function modifier<T>(
  coffre: Coffre,
  cle: string,
  changer: (actuel: T) => { readonly suivant: T | null; readonly reponse: Reponse },
): Promise<Reponse> {
  for (let i = 0; i < TENTATIVES_ECRITURE; i++) {
    const entree = await coffre.lire(cle);
    if (entree === null) return erreur(404, "introuvable");
    let actuel: T;
    try {
      actuel = JSON.parse(entree.texte) as T;
    } catch {
      await coffre.supprimer(cle);
      return erreur(404, "introuvable");
    }
    const { suivant, reponse } = changer(actuel);
    // Rien à écrire : une simple lecture ne touche pas au stockage.
    if (suivant === actuel) return reponse;
    if (suivant === null) {
      await coffre.supprimer(cle);
      return reponse;
    }
    if (await coffre.ecrire(cle, JSON.stringify(suivant), entree.version)) return reponse;
  }
  return erreur(409, "occupe");
}

// ============================ comptes ============================

interface Meta {
  readonly empreinteJeton: string;
  readonly cree: number;
  readonly activite: number;
  readonly gele?: { readonly successeur: string; readonly le: number };
}

const cleMeta = (id: string): string => `compte/${id}/meta`;
const prefixeCompte = (id: string): string => `compte/${id}/`;
const cleAppareil = (id: string, dev: string): string => `compte/${id}/appareil/${dev}`;
const cleEnveloppe = (id: string, dev: string): string => `compte/${id}/enveloppe/${dev}`;

type Role = "ancien" | "nouveau";

/** Qui parle : le jeton du compte, ou, une fois le compte gelé, celui de son successeur. */
async function qui(req: Requete, meta: Meta): Promise<Role | null> {
  const jeton = jetonPorteur(req);
  if (await jetonCorrespond(jeton, meta.empreinteJeton)) return "ancien";
  if (meta.gele !== undefined && (await jetonCorrespond(jeton, meta.gele.successeur))) return "nouveau";
  return null;
}

async function supprimerCompte(coffre: Coffre, id: string): Promise<void> {
  for (const { cle } of await coffre.lister(prefixeCompte(id))) if (cle !== cleMeta(id)) await coffre.supprimer(cle);
  // La fiche en dernier : si on est interrompu, le nettoyage retrouve les restes d'un compte sans fiche.
  await coffre.supprimer(cleMeta(id));
}

async function compte(req: Requete, coffre: Coffre, maintenant: number): Promise<Reponse> {
  const [, id, sous, cible] = req.segments;
  if (id === undefined || !ID_COMPTE.test(id)) return erreur(400, "identifiant");
  const m = req.methode;

  // Création : le seul appel qui n'a pas besoin d'un compte existant.
  if (sous === undefined && m === "PUT") {
    const jeton = jetonPorteur(req);
    if (jeton === null) return erreur(401, "jeton");
    const nouvelle: Meta = { empreinteJeton: versBase64(await empreinteTexte(jeton)), cree: maintenant, activite: maintenant };
    if (await coffre.ecrire(cleMeta(id), JSON.stringify(nouvelle), null)) return ok({}, 201);
    const existante = await coffre.lire(cleMeta(id));
    const meta = parseMeta(existante?.texte);
    if (meta === null) return erreur(409, "occupe");
    return (await qui(req, meta)) === "ancien" && meta.gele === undefined ? ok({}) : erreur(403, "refuse");
  }

  const entree = await coffre.lire(cleMeta(id));
  const meta = parseMeta(entree?.texte);
  if (entree === null || meta === null) return erreur(404, "introuvable");
  const role = await qui(req, meta);
  if (role === null) return jetonPorteur(req) === null ? erreur(401, "jeton") : erreur(403, "refuse");
  const gele = meta.gele !== undefined;

  // La dernière activité sert au nettoyage des comptes laissés de côté : une écriture par jour au plus.
  if (!gele && maintenant - meta.activite > JOUR) {
    await coffre.ecrire(cleMeta(id), JSON.stringify({ ...meta, activite: maintenant }), entree.version);
  }

  if (sous === undefined && m === "DELETE") {
    // Un compte gelé ne se supprime qu'avec le jeton de son successeur : l'ancien jeton a perdu ce droit.
    if (gele && role !== "nouveau") return erreur(423, "gele");
    await supprimerCompte(coffre, id);
    return ok({});
  }

  if (sous === "appareils") {
    if (gele) return erreur(423, "gele");
    return appareils(req, coffre, maintenant, id, cible);
  }

  if (sous === "enveloppes") {
    // Lire : l'ancien jeton le peut encore (c'est lui qui ouvre l'enveloppe). Supprimer : le nouveau seulement.
    if (!gele) return erreur(404, "introuvable");
    if (cible === undefined && m === "GET") {
      const cles = await coffre.lister(`compte/${id}/enveloppe/`);
      return ok({ enveloppes: cles.map((c) => c.cle.slice(`compte/${id}/enveloppe/`.length)) });
    }
    if (cible === undefined || !ID_APPAREIL.test(cible)) return erreur(400, "identifiant");
    if (m === "GET") {
      const e = await coffre.lire(cleEnveloppe(id, cible));
      return e === null ? erreur(404, "introuvable") : ok({ donnees: e.texte });
    }
    if (m === "DELETE") {
      if (role !== "nouveau") return erreur(403, "refuse");
      await coffre.supprimer(cleEnveloppe(id, cible));
      return ok({});
    }
    return erreur(405, "methode");
  }

  if (sous === "geler" && m === "POST") return geler(req, coffre, maintenant, id, role, meta, entree.version);

  return erreur(404, "introuvable");
}

function parseMeta(texte: string | undefined): Meta | null {
  if (texte === undefined) return null;
  try {
    const v = JSON.parse(texte) as Partial<Meta>;
    if (typeof v.empreinteJeton !== "string" || typeof v.cree !== "number" || typeof v.activite !== "number") return null;
    return v as Meta;
  } catch {
    return null;
  }
}

async function appareils(req: Requete, coffre: Coffre, maintenant: number, id: string, dev: string | undefined): Promise<Reponse> {
  const m = req.methode;
  if (dev === undefined) {
    if (m !== "GET") return erreur(405, "methode");
    const cles = await coffre.lister(`compte/${id}/appareil/`);
    return ok({ appareils: cles.map((c) => ({ id: c.cle.slice(`compte/${id}/appareil/`.length), version: c.version })) });
  }
  if (!ID_APPAREIL.test(dev)) return erreur(400, "identifiant");

  if (m === "GET") {
    const e = await coffre.lire(cleAppareil(id, dev));
    if (e === null) return erreur(404, "introuvable");
    const copie = JSON.parse(e.texte) as { donnees: string; ecritLe: number };
    return ok({ donnees: copie.donnees, ecritLe: copie.ecritLe, version: e.version });
  }
  if (m === "DELETE") {
    await coffre.supprimer(cleAppareil(id, dev));
    return ok({});
  }
  if (m === "PUT") {
    const corps = lireCorps(req);
    if (corps === null) return erreur(400, "corps");
    const donnees = octetsDe(corps.donnees, SYNCHRO.tailleCopieMax);
    if (donnees === null) return erreur(corps.donnees === undefined ? 400 : 413, "copie");
    const existants = await coffre.lister(`compte/${id}/appareil/`);
    if (!existants.some((c) => c.cle === cleAppareil(id, dev)) && existants.length >= SYNCHRO.appareilsMax)
      return erreur(409, "trop-d-appareils");
    await coffre.ecrire(cleAppareil(id, dev), JSON.stringify({ donnees, ecritLe: maintenant }));
    return ok({ ecritLe: maintenant });
  }
  return erreur(405, "methode");
}

async function geler(
  req: Requete,
  coffre: Coffre,
  maintenant: number,
  id: string,
  role: Role,
  meta: Meta,
  version: string,
): Promise<Reponse> {
  if (role !== "ancien") return erreur(403, "refuse");
  if (meta.gele !== undefined) return erreur(409, "deja-gele");
  const corps = lireCorps(req);
  if (corps === null) return erreur(400, "corps");
  const successeur = corps.successeur;
  const enveloppes = corps.enveloppes;
  if (typeof successeur !== "string" || !EMPREINTE.test(successeur) || depuisBase64(successeur)?.length !== 32)
    return erreur(400, "successeur");
  if (enveloppes === null || typeof enveloppes !== "object" || Array.isArray(enveloppes)) return erreur(400, "enveloppes");
  const liste = Object.entries(enveloppes as Record<string, unknown>);
  if (liste.length > SYNCHRO.appareilsMax) return erreur(400, "enveloppes");
  for (const [dev, valeur] of liste) {
    if (!ID_APPAREIL.test(dev) || octetsDe(valeur, ENVELOPPE_MAX) === null) return erreur(400, "enveloppes");
  }
  // Les enveloppes d'abord, puis le gel : si deux appareils gèlent en même temps, un seul passe, l'autre voit « déjà gelé ».
  for (const [dev, valeur] of liste) await coffre.ecrire(cleEnveloppe(id, dev), String(valeur));
  const gele: Meta = { ...meta, gele: { successeur, le: maintenant } };
  if (!(await coffre.ecrire(cleMeta(id), JSON.stringify(gele), version))) {
    for (const [dev] of liste) await coffre.supprimer(cleEnveloppe(id, dev));
    return erreur(409, "occupe");
  }
  return ok({});
}

// ============================ liaisons ============================

type EtatLiaison = "ouverte" | "rejointe" | "cle-e" | "revelee" | "acceptee" | "refusee";

interface Liaison {
  readonly creeLe: number;
  readonly expireLe: number;
  readonly empreinteJeton: string;
  readonly empreinteProprietaire: string;
  readonly essais: number;
  readonly etat: EtatLiaison;
  readonly engagement?: string;
  readonly cleE?: string;
  readonly cleN?: string;
  readonly nonce?: string;
  readonly enveloppe?: string;
}

const cleLiaison = (id: string): string => `liaison/${id}`;
const TAILLE_CLE_PUBLIQUE = 65;
const TAILLE_NONCE = 16;
const TAILLE_ENGAGEMENT = 32;

async function liaison(req: Requete, coffre: Coffre, maintenant: number): Promise<Reponse> {
  const [, id, action] = req.segments;
  const m = req.methode;

  if (id === undefined && m === "POST") {
    const corps = lireCorps(req);
    if (corps === null) return erreur(400, "corps");
    const { idLiaison, empreinteJeton, empreinteProprietaire } = corps;
    if (typeof idLiaison !== "string" || !ID_LIAISON.test(idLiaison)) return erreur(400, "identifiant");
    if (typeof empreinteJeton !== "string" || !EMPREINTE.test(empreinteJeton)) return erreur(400, "jeton");
    if (typeof empreinteProprietaire !== "string" || !EMPREINTE.test(empreinteProprietaire)) return erreur(400, "jeton");
    const neuve: Liaison = {
      creeLe: maintenant,
      expireLe: maintenant + SYNCHRO.dureeLiaisonMs,
      empreinteJeton,
      empreinteProprietaire,
      essais: 0,
      etat: "ouverte",
    };
    // Une liaison expirée mais pas encore nettoyée ne doit pas bloquer son identifiant.
    const existante = await coffre.lire(cleLiaison(idLiaison));
    if (existante !== null) {
      const vieille = parseLiaison(existante.texte);
      if (vieille === null || vieille.expireLe < maintenant) await coffre.supprimer(cleLiaison(idLiaison));
    }
    return (await coffre.ecrire(cleLiaison(idLiaison), JSON.stringify(neuve), null))
      ? ok({ expireLe: neuve.expireLe }, 201)
      : erreur(409, "occupe");
  }

  if (id === undefined || !ID_LIAISON.test(id)) return erreur(400, "identifiant");
  const jeton = req.entete("x-liaison-jeton");
  const proprietaire = req.entete("x-liaison-proprietaire");
  const cle = cleLiaison(id);

  // Le jeton du nouvel appareil ou celui de l'appareil qui affiche le code : on calcule les deux empreintes
  // avant de toucher à la liaison, pour que la lecture et la modification se fassent d'un seul coup.
  const empreinteJetonRecu = jeton !== null && JETON_LIAISON.test(jeton) ? versBase64(await empreinteTexte(jeton)) : null;
  const empreinteProprietaireRecu =
    proprietaire !== null && JETON.test(proprietaire) ? versBase64(await empreinteTexte(proprietaire)) : null;

  // GET sans action : l'état vu par l'appareil qui affiche le code.
  const role: "nouveau" | "proprietaire" | null =
    action === "rejoindre" || action === "etat" || action === "revelation"
      ? "nouveau"
      : action === undefined || action === "cle-e" || action === "decision"
        ? "proprietaire"
        : null;
  if (role === null) return erreur(404, "introuvable");

  return modifier<Liaison>(coffre, cle, (l) => {
    const detruire = (statut: number, raison: string) => ({ suivant: null, reponse: erreur(statut, raison) });
    if (maintenant > l.expireLe) return detruire(410, "expiree");
    const bon = role === "nouveau" ? empreinteJetonRecu === l.empreinteJeton : empreinteProprietaireRecu === l.empreinteProprietaire;
    if (!bon) {
      // Un jeton faux compte comme un essai raté. Au cinquième, la liaison est détruite : il faut un nouveau code.
      const essais = l.essais + 1;
      if (essais >= SYNCHRO.essaisMax) return detruire(410, "detruite");
      return { suivant: { ...l, essais }, reponse: erreur(403, "refuse") };
    }
    return etape(action, m, req, l, maintenant);
  });
}

function parseLiaison(texte: string): Liaison | null {
  try {
    return JSON.parse(texte) as Liaison;
  } catch {
    return null;
  }
}

function etape(
  action: string | undefined,
  m: string,
  req: Requete,
  l: Liaison,
  maintenant: number,
): { readonly suivant: Liaison | null; readonly reponse: Reponse } {
  const refuse = (statut: number, raison: string) => ({ suivant: l, reponse: erreur(statut, raison) });
  const corps = lireCorps(req);

  // Appareil qui affiche le code : il peut le détruire avant les deux minutes.
  if (action === undefined && m === "DELETE") return { suivant: null, reponse: ok({}) };
  if (action === undefined && m === "GET") {
    return {
      suivant: l,
      reponse: ok({
        etat: l.etat,
        ...(l.engagement === undefined ? {} : { engagement: l.engagement }),
        ...(l.cleN === undefined ? {} : { cleN: l.cleN }),
        ...(l.nonce === undefined ? {} : { nonce: l.nonce }),
        expireLe: l.expireLe,
      }),
    };
  }
  if (action === "cle-e" && m === "PUT") {
    if (l.etat !== "rejointe") return refuse(409, "ordre");
    const cleE = octetsDe(corps?.cleE, TAILLE_CLE_PUBLIQUE, TAILLE_CLE_PUBLIQUE);
    if (cleE === null) return refuse(400, "cle");
    return { suivant: { ...l, etat: "cle-e", cleE }, reponse: ok({}) };
  }
  if (action === "decision" && m === "POST") {
    if (l.etat !== "revelee") return refuse(409, "ordre");
    if (corps?.accepter === true) {
      const enveloppe = octetsDe(corps.enveloppe, ENVELOPPE_MAX);
      if (enveloppe === null) return refuse(400, "enveloppe");
      return { suivant: { ...l, etat: "acceptee", enveloppe, expireLe: maintenant + SYNCHRO.dureeLiaisonMs }, reponse: ok({}) };
    }
    if (corps?.accepter === false) return { suivant: { ...l, etat: "refusee" }, reponse: ok({}) };
    return refuse(400, "decision");
  }

  // Nouvel appareil.
  if (action === "rejoindre" && m === "POST") {
    // Le code ne sert qu'une fois : un second appareil qui connaît le jeton arrive trop tard.
    if (l.etat !== "ouverte") return refuse(409, "deja-utilise");
    const engagement = octetsDe(corps?.engagement, TAILLE_ENGAGEMENT, TAILLE_ENGAGEMENT);
    if (engagement === null) return refuse(400, "engagement");
    // La personne dispose de 2 minutes de plus pour comparer les deux codes de vérification.
    return { suivant: { ...l, etat: "rejointe", engagement, expireLe: maintenant + SYNCHRO.dureeLiaisonMs }, reponse: ok({}) };
  }
  if (action === "revelation" && m === "POST") {
    if (l.etat !== "cle-e") return refuse(409, "ordre");
    const cleN = octetsDe(corps?.cleN, TAILLE_CLE_PUBLIQUE, TAILLE_CLE_PUBLIQUE);
    const nonce = octetsDe(corps?.nonce, TAILLE_NONCE, TAILLE_NONCE);
    if (cleN === null || nonce === null) return refuse(400, "cle");
    return { suivant: { ...l, etat: "revelee", cleN, nonce }, reponse: ok({}) };
  }
  if (action === "etat" && m === "GET") {
    if (l.etat === "refusee") return { suivant: null, reponse: ok({ etat: "refusee" }) };
    if (l.etat === "acceptee") {
      // L'enveloppe n'est remise qu'une fois : la liaison disparaît dès qu'elle est lue.
      return { suivant: null, reponse: ok({ etat: "acceptee", enveloppe: l.enveloppe ?? "" }) };
    }
    return { suivant: l, reponse: ok({ etat: l.etat, ...(l.cleE === undefined ? {} : { cleE: l.cleE }) }) };
  }
  return refuse(404, "introuvable");
}

// ============================ entrée ============================

export async function traiter(req: Requete, coffre: Coffre, maintenant: number): Promise<Reponse> {
  if (req.corps.length > SYNCHRO.corpsMax) return erreur(413, "trop-gros");
  const [ressource] = req.segments;
  try {
    if (ressource === "compte") return await compte(req, coffre, maintenant);
    if (ressource === "liaison") return await liaison(req, coffre, maintenant);
    return erreur(404, "introuvable");
  } catch {
    // Jamais de détail dans l'erreur : ni jeton, ni contenu, ni trace.
    return erreur(500, "serveur");
  }
}
