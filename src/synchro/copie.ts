/**
 * La copie qu'un appareil dépose : sa fiche et tous les éléments qu'il connaît. Chaque appareil écrit
 * seulement la sienne, mais elle contient l'état fusionné : un nouvel appareil, ou la copie recréée
 * après le retrait d'un autre, repart d'une seule lecture.
 */

import { SYNCHRO } from "./config.ts";
import { jsonCanonique, versOctets, versTexte, type Octets } from "./codage.ts";
import { chiffrer, contexteCopie, dechiffrer } from "./crypto.ts";
import type { Element } from "./elements.ts";

export interface FicheAppareil {
  readonly id: string;
  readonly nom: string;
  readonly ajouteLe: number;
  /** Clé publique ECDH de l'appareil, en base64, pour lui adresser un nouveau secret quand un autre appareil est retiré. */
  readonly clePublique: string;
}

export interface CopieAppareil {
  readonly version: number;
  readonly fiche: FicheAppareil;
  readonly elements: readonly Element[];
}

const MAX_ELEMENTS = 20_000;
const MAX_VALEUR = 64 * 1024;
const MAX_CLE = 80;
const MAX_NOM = 60;

function objet(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

const texteCourt = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const entierPositif = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

export function lireElement(brut: unknown): Element | null {
  const o = objet(brut);
  if (o === null) return null;
  const { cle, valeur, t, appareil } = o;
  if (!texteCourt(cle, MAX_CLE) || !texteCourt(appareil, MAX_CLE) || !entierPositif(t)) return null;
  if (valeur !== null && (typeof valeur !== "string" || valeur.length > MAX_VALEUR)) return null;
  return { cle, valeur, t, appareil };
}

/** Lit une copie déchiffrée. Renvoie `null` pour tout ce qui n'a pas exactement la bonne forme. */
export function lireCopie(brut: unknown): CopieAppareil | null {
  const o = objet(brut);
  if (o?.version !== SYNCHRO.versionCopie) return null;
  const fiche = objet(o.fiche);
  if (fiche === null) return null;
  const { id, nom, ajouteLe, clePublique } = fiche;
  if (!texteCourt(id, MAX_CLE) || !texteCourt(nom, MAX_NOM) || !entierPositif(ajouteLe) || !texteCourt(clePublique, 200)) return null;
  const liste = o.elements;
  if (!Array.isArray(liste) || liste.length > MAX_ELEMENTS) return null;
  const elements: Element[] = [];
  for (const brutElement of liste as unknown[]) {
    const e = lireElement(brutElement);
    if (e === null) return null;
    elements.push(e);
  }
  return { version: SYNCHRO.versionCopie, fiche: { id, nom, ajouteLe, clePublique }, elements };
}

export async function chiffrerCopie(cle: CryptoKey, idCompte: string, copie: CopieAppareil): Promise<Octets | null> {
  const clair = versOctets(jsonCanonique(copie));
  const chiffre = await chiffrer(cle, clair, contexteCopie(idCompte, copie.fiche.id, copie.version));
  return chiffre.length > SYNCHRO.tailleCopieMax ? null : chiffre;
}

/** `idAppareil` vient du chemin de l'adresse, pas du contenu : une copie ne peut pas se faire passer pour une autre. */
export async function dechiffrerCopie(
  cle: CryptoKey,
  idCompte: string,
  idAppareil: string,
  enveloppe: Uint8Array,
): Promise<CopieAppareil | null> {
  const clair = await dechiffrer(cle, enveloppe, contexteCopie(idCompte, idAppareil, SYNCHRO.versionCopie));
  if (clair === null) return null;
  const texte = versTexte(clair);
  if (texte === null) return null;
  try {
    const copie = lireCopie(JSON.parse(texte));
    return copie?.fiche.id === idAppareil ? copie : null;
  } catch {
    return null;
  }
}
