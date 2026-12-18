/**
 * Ce que l'appareil garde de la synchronisation, par profil : le secret, l'identité de l'appareil, ce qu'il
 * sait déjà des autres appareils. Rangé dans le stockage de l'appareil, jamais envoyé. Le secret y est en
 * clair : quiconque lit le stockage de l'appareil peut lire la copie en ligne (docs/SYNCHRO.md, « À relire »).
 */

import { lireElement } from "./copie.ts";
import type { Element } from "./elements.ts";

export interface AppareilConnu {
  readonly nom: string;
  readonly ajouteLe: number;
  /** Clé publique ECDH en base64, lue dans sa fiche. */
  readonly clePublique: string;
  /** Vrai tant que la personne n'a pas vu qu'il vient d'être relié. */
  readonly nouveau: boolean;
}

export interface Persiste {
  readonly version: 1;
  /** Le secret permanent, en base64. */
  readonly secret: string;
  readonly idAppareil: string;
  readonly nom: string;
  readonly ajouteLe: number;
  /** Clé privée de l'appareil (ECDH), pour recevoir un nouveau secret quand un autre appareil est retiré. */
  readonly jwk: JsonWebKey;
  readonly clePublique: string;
  readonly elements: readonly Element[];
  readonly horloge: number;
  readonly derniereMiseAJour: number | null;
  /** Faux tant que la copie en ligne de cet appareil n'a pas reçu l'état le plus récent. */
  readonly copieAJour: boolean;
  /** Version de chaque copie déjà lue : une copie inchangée n'est pas relue. */
  readonly versions: Readonly<Record<string, string>>;
  readonly appareils: Readonly<Record<string, AppareilConnu>>;
  /** Comptes gelés après le retrait d'un appareil, à supprimer quand tous les appareils sont passés au nouveau. */
  readonly anciens: readonly string[];
  /** Vrai quand un autre appareil a retiré celui-ci. */
  readonly retire: boolean;
}

const objet = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const texte = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length < 4096;
const entier = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

function lireAppareils(brut: unknown): Record<string, AppareilConnu> | null {
  const o = objet(brut);
  if (o === null) return null;
  const sortie: Record<string, AppareilConnu> = {};
  for (const [id, valeur] of Object.entries(o)) {
    const a = objet(valeur);
    if (a === null || !texte(a.nom) || !entier(a.ajouteLe) || !texte(a.clePublique) || typeof a.nouveau !== "boolean") return null;
    sortie[id] = { nom: a.nom, ajouteLe: a.ajouteLe, clePublique: a.clePublique, nouveau: a.nouveau };
  }
  return sortie;
}

/** Lit ce qui est rangé. Renvoie `null` pour tout ce qui n'a pas exactement la bonne forme. */
export function lirePersiste(brut: string | null): Persiste | null {
  if (brut === null) return null;
  let v: unknown;
  try {
    v = JSON.parse(brut);
  } catch {
    return null;
  }
  const o = objet(v);
  if (o?.version !== 1) return null;
  const jwk = objet(o.jwk);
  if (jwk?.kty !== "EC" || jwk.crv !== "P-256" || !texte(jwk.d) || !texte(jwk.x) || !texte(jwk.y)) return null;
  if (!texte(o.secret) || !texte(o.idAppareil) || !texte(o.nom) || !entier(o.ajouteLe) || !texte(o.clePublique)) return null;
  if (!entier(o.horloge) || typeof o.copieAJour !== "boolean" || typeof o.retire !== "boolean") return null;
  if (o.derniereMiseAJour !== null && !entier(o.derniereMiseAJour)) return null;
  const versions = objet(o.versions);
  if (versions === null || !Object.values(versions).every((x) => typeof x === "string")) return null;
  const appareils = lireAppareils(o.appareils);
  if (appareils === null) return null;
  if (!Array.isArray(o.anciens) || !(o.anciens as unknown[]).every(texte)) return null;
  if (!Array.isArray(o.elements)) return null;
  const elements: Element[] = [];
  for (const brutElement of o.elements as unknown[]) {
    const e = lireElement(brutElement);
    if (e === null) return null;
    elements.push(e);
  }
  return {
    version: 1,
    secret: o.secret,
    idAppareil: o.idAppareil,
    nom: o.nom,
    ajouteLe: o.ajouteLe,
    jwk: o.jwk as JsonWebKey,
    clePublique: o.clePublique,
    elements,
    horloge: o.horloge,
    derniereMiseAJour: o.derniereMiseAJour,
    copieAJour: o.copieAJour,
    versions: versions as Record<string, string>,
    appareils,
    anciens: o.anciens as string[],
    retire: o.retire,
  };
}
