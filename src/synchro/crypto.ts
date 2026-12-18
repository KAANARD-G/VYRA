/**
 * Tout le chiffrement de « Relier mes appareils » : Web Crypto du navigateur, rien d'autre, aucun
 * algorithme inventé. Ce fichier ne touche ni au réseau ni au stockage.
 *
 * - HKDF-SHA-256 : tirer plusieurs clés indépendantes d'un seul secret.
 * - AES-256-GCM : chiffrer et authentifier une copie. Un IV de 12 octets tiré au hasard à chaque écriture.
 * - ECDH P-256 : deux appareils s'accordent sur une clé sans jamais l'envoyer.
 * - SHA-256 : empreintes (le serveur ne garde que celle du jeton).
 */

import { SYNCHRO } from "./config.ts";
import { concatener, versBase64, versOctets, type Octets } from "./codage.ts";

const subtle = (): SubtleCrypto => globalThis.crypto.subtle;

export function octetsAleatoires(n: number): Octets {
  return globalThis.crypto.getRandomValues(new Uint8Array(n));
}

export async function empreinte(...parties: readonly Uint8Array[]): Promise<Octets> {
  return new Uint8Array(await subtle().digest("SHA-256", concatener(...parties)));
}

// --- le secret permanent et ce qu'on en tire ---

export const nouveauSecret = (): Octets => octetsAleatoires(SYNCHRO.octetsSecret);

export interface ClesDuCompte {
  /** Nom de la copie sur le serveur. Sans rapport avec la personne. */
  readonly idCompte: string;
  /** Preuve envoyée avec chaque appel. Le serveur n'en garde que l'empreinte. */
  readonly jeton: string;
  /** Clé qui ne sort jamais de l'appareil. */
  readonly cleChiffrement: CryptoKey;
}

async function hkdf(base: CryptoKey, info: string, bits: number, sel: Octets = versOctets(SYNCHRO.sel)): Promise<Octets> {
  return new Uint8Array(await subtle().deriveBits({ name: "HKDF", hash: "SHA-256", salt: sel, info: versOctets(info) }, base, bits));
}

export async function deriverCles(secret: Uint8Array): Promise<ClesDuCompte> {
  if (secret.length !== SYNCHRO.octetsSecret) throw new Error("secret de taille incorrecte");
  const base = await subtle().importKey("raw", concatener(secret), "HKDF", false, ["deriveBits"]);
  const [id, jeton, cle] = await Promise.all([
    hkdf(base, "vyra/v1/compte", SYNCHRO.octetsIdCompte * 8),
    hkdf(base, "vyra/v1/jeton", SYNCHRO.octetsJeton * 8),
    hkdf(base, "vyra/v1/chiffrement", 256),
  ]);
  const cleChiffrement = await subtle().importKey("raw", cle, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { idCompte: versBase64(id), jeton: versBase64(jeton), cleChiffrement };
}

/** Ce que le serveur garde à la place du jeton. */
export async function empreinteDuJeton(jeton: string): Promise<string> {
  return versBase64(await empreinte(versOctets(jeton)));
}

// --- chiffrer et déchiffrer une copie ---

/** Les données authentifiées : une copie ne se déplace ni vers un autre compte, ni vers un autre appareil. */
export const contexteCopie = (idCompte: string, idAppareil: string, version: number): Octets =>
  versOctets(`${idCompte}|${idAppareil}|${String(version)}`);

/** Renvoie IV (12 octets) puis texte chiffré. */
export async function chiffrer(cle: CryptoKey, clair: Uint8Array, contexte: Uint8Array): Promise<Octets> {
  const iv = octetsAleatoires(SYNCHRO.octetsIv);
  const chiffre = new Uint8Array(
    await subtle().encrypt({ name: "AES-GCM", iv, additionalData: concatener(contexte), tagLength: 128 }, cle, concatener(clair)),
  );
  return concatener(iv, chiffre);
}

/** Renvoie `null` si le texte a été modifié, vient d'un autre compte ou d'une autre clé. */
export async function dechiffrer(cle: CryptoKey, enveloppe: Uint8Array, contexte: Uint8Array): Promise<Octets | null> {
  if (enveloppe.length < SYNCHRO.octetsIv + 16) return null;
  try {
    const iv = concatener(enveloppe.subarray(0, SYNCHRO.octetsIv));
    const chiffre = concatener(enveloppe.subarray(SYNCHRO.octetsIv));
    return new Uint8Array(
      await subtle().decrypt({ name: "AES-GCM", iv, additionalData: concatener(contexte), tagLength: 128 }, cle, chiffre),
    );
  } catch {
    return null;
  }
}

// --- ECDH P-256 : liaison d'un appareil, et enveloppes pour les appareils qui restent ---

const COURBE = { name: "ECDH", namedCurve: "P-256" } as const;
const TAILLE_CLE_PUBLIQUE = 65;

export interface PaireDeCles {
  /** Clé publique, 65 octets (format brut non compressé). */
  readonly publique: Octets;
  readonly privee: CryptoKey;
  /** Présent seulement si on a demandé de pouvoir ranger la clé privée (clé de l'appareil). */
  readonly jwkPrive?: JsonWebKey;
}

/** Une paire jetable (liaison) ou, avec `rangeable`, la paire durable de l'appareil. */
export async function nouvellePaire(rangeable = false): Promise<PaireDeCles> {
  const paire = await subtle().generateKey(COURBE, rangeable, ["deriveBits"]);
  const publique = new Uint8Array(await subtle().exportKey("raw", paire.publicKey));
  if (!rangeable) return { publique, privee: paire.privateKey };
  const jwkPrive = await subtle().exportKey("jwk", paire.privateKey);
  return { publique, privee: paire.privateKey, jwkPrive };
}

/** Reprend une paire durable depuis ce qu'on avait rangé. Renvoie `null` si la clé est abîmée. */
export async function paireDepuisJwk(jwk: JsonWebKey): Promise<PaireDeCles | null> {
  try {
    const privee = await subtle().importKey("jwk", jwk, COURBE, false, ["deriveBits"]);
    const publicJwk: JsonWebKey = { ...jwk };
    delete publicJwk.d;
    delete publicJwk.key_ops;
    delete publicJwk.ext;
    const publiqueKey = await subtle().importKey("jwk", publicJwk, COURBE, true, []);
    return { publique: new Uint8Array(await subtle().exportKey("raw", publiqueKey)), privee };
  } catch {
    return null;
  }
}

/** Vrai si ce sont bien 65 octets qui décrivent un point de la courbe. */
export async function clePubliqueValide(publique: Uint8Array): Promise<boolean> {
  if (publique.length !== TAILLE_CLE_PUBLIQUE || publique[0] !== 4) return false;
  try {
    await subtle().importKey("raw", concatener(publique), COURBE, false, []);
    return true;
  } catch {
    return false;
  }
}

/**
 * Clé AES-GCM commune à deux appareils : ECDH, puis HKDF avec un sel et un libellé propres à l'usage
 * (`sel` : l'identifiant de la liaison, ou celui du compte et de l'appareil destinataire).
 */
export async function cleDEchange(privee: CryptoKey, publiqueAutre: Uint8Array, sel: string): Promise<CryptoKey> {
  const autre = await subtle().importKey("raw", concatener(publiqueAutre), COURBE, false, []);
  const partage = await subtle().deriveBits({ name: "ECDH", public: autre }, privee, 256);
  const base = await subtle().importKey("raw", partage, "HKDF", false, ["deriveBits"]);
  const cle = await hkdf(base, "vyra/v1/echange", 256, versOctets(sel));
  return subtle().importKey("raw", cle, "AES-GCM", false, ["encrypt", "decrypt"]);
}

// --- le code de vérification à 6 chiffres ---

/**
 * L'appareil qui rejoint s'engage sur sa clé avant de voir celle de l'autre. Sans cet engagement, un serveur
 * malhonnête essaierait des milliers de clés jusqu'à ce que les deux codes à 6 chiffres soient égaux.
 */
export async function engagement(publiqueN: Uint8Array, nonceN: Uint8Array, idLiaison: string): Promise<Octets> {
  return empreinte(versOctets("vyra/v1/engagement"), versOctets(idLiaison), publiqueN, nonceN);
}

/** Les deux appareils calculent le même nombre, s'ils ont vu les mêmes clés. */
export async function codeDeVerification(
  publiqueE: Uint8Array,
  publiqueN: Uint8Array,
  nonceN: Uint8Array,
  idLiaison: string,
): Promise<string> {
  const h = await empreinte(versOctets("vyra/v1/verification"), versOctets(idLiaison), publiqueE, publiqueN, nonceN);
  const nombre = ((h[0] ?? 0) * 2 ** 24 + (h[1] ?? 0) * 2 ** 16 + (h[2] ?? 0) * 2 ** 8 + (h[3] ?? 0)) % 10 ** SYNCHRO.chiffresVerification;
  return String(nombre).padStart(SYNCHRO.chiffresVerification, "0");
}
