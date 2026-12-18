/**
 * Le code de liaison : ce que l'appareil déjà relié affiche (en QR code et en texte) et que le nouvel
 * appareil lit. Il contient un identifiant et un jeton à usage unique, jamais le secret permanent.
 * Deux caractères de contrôle attrapent les fautes de frappe avant tout envoi, pour qu'une faute ne
 * compte pas parmi les cinq essais.
 */

import { SYNCHRO } from "./config.ts";
import { grouper, nettoyerBase32, versBase32, versOctets } from "./codage.ts";
import { empreinte, octetsAleatoires } from "./crypto.ts";

export interface CodeLiaison {
  /** 8 caractères : le nom de la liaison sur le serveur. */
  readonly idLiaison: string;
  /** 8 caractères : la preuve qu'on a vu le code. Le serveur n'en garde que l'empreinte. */
  readonly jetonLiaison: string;
}

const LONGUEUR_ID = Math.ceil((SYNCHRO.octetsIdLiaison * 8) / 5);
const LONGUEUR_JETON = Math.ceil((SYNCHRO.octetsJetonLiaison * 8) / 5);
const LONGUEUR_CONTROLE = 2;

export function nouveauCodeLiaison(): CodeLiaison {
  return {
    idLiaison: versBase32(octetsAleatoires(SYNCHRO.octetsIdLiaison)),
    jetonLiaison: versBase32(octetsAleatoires(SYNCHRO.octetsJetonLiaison)),
  };
}

async function controle(corps: string): Promise<string> {
  const h = await empreinte(versOctets("vyra/v1/controle-liaison"), versOctets(corps));
  return versBase32(h.subarray(0, 2)).slice(0, LONGUEUR_CONTROLE);
}

/** Le texte que la personne lit ou recopie : trois groupes de six caractères. */
export async function ecrireCodeLiaison(code: CodeLiaison): Promise<string> {
  const corps = code.idLiaison + code.jetonLiaison;
  return grouper(corps + (await controle(corps)), 6);
}

/** Renvoie `null` si le texte est incomplet ou contient une faute. */
export async function lireCodeLiaison(texte: string): Promise<CodeLiaison | null> {
  const propre = nettoyerBase32(texte);
  if (propre.length !== LONGUEUR_ID + LONGUEUR_JETON + LONGUEUR_CONTROLE) return null;
  const corps = propre.slice(0, LONGUEUR_ID + LONGUEUR_JETON);
  if ((await controle(corps)) !== propre.slice(-LONGUEUR_CONTROLE)) return null;
  return { idLiaison: corps.slice(0, LONGUEUR_ID), jetonLiaison: corps.slice(LONGUEUR_ID) };
}
