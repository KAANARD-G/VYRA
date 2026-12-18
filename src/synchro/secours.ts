/**
 * Le code de secours est le secret permanent, écrit pour qu'on puisse le noter : base 32 de Crockford,
 * quatre octets de contrôle (une faute de frappe est détectée), groupes de cinq caractères.
 * Il donne accès à tout. L'écran ne l'affiche que sur demande.
 */

import { SYNCHRO } from "./config.ts";
import { concatener, depuisBase32, grouper, octetsEgaux, versBase32, type Octets } from "./codage.ts";
import { empreinte } from "./crypto.ts";

const OCTETS_CONTROLE = 4;

export async function ecrireCodeDeSecours(secret: Uint8Array): Promise<string> {
  const controle = (await empreinte(secret)).subarray(0, OCTETS_CONTROLE);
  return grouper(versBase32(concatener(secret, controle)), 5);
}

/** Renvoie le secret, ou `null` si le code est faux ou incomplet. */
export async function lireCodeDeSecours(texte: string): Promise<Octets | null> {
  const octets = depuisBase32(texte, SYNCHRO.octetsSecret + OCTETS_CONTROLE);
  if (octets === null) return null;
  const secret = concatener(octets.subarray(0, SYNCHRO.octetsSecret));
  const controle = octets.subarray(SYNCHRO.octetsSecret);
  const attendu = (await empreinte(secret)).subarray(0, OCTETS_CONTROLE);
  return octetsEgaux(controle, attendu) ? secret : null;
}
