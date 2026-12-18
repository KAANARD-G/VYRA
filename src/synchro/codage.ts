/**
 * Conversions de texte et d'octets. Rien ici n'est secret : ce sont des habits pour les données
 * (base64 pour le réseau, base 32 de Crockford pour ce que la personne lit ou recopie).
 */

export type Octets = Uint8Array<ArrayBuffer>;

const encodeur = new TextEncoder();
const decodeur = new TextDecoder("utf-8", { fatal: true });

export const versOctets = (texte: string): Octets => encodeur.encode(texte);

/** Renvoie `null` si les octets ne sont pas de l'UTF-8 valide. */
export function versTexte(octets: Uint8Array): string | null {
  try {
    return decodeur.decode(octets);
  } catch {
    return null;
  }
}

export function concatener(...parties: readonly Uint8Array[]): Octets {
  const total = parties.reduce((somme, p) => somme + p.length, 0);
  const sortie = new Uint8Array(total);
  let place = 0;
  for (const p of parties) {
    sortie.set(p, place);
    place += p.length;
  }
  return sortie;
}

/** Comparaison en temps constant : sa durée ne dépend pas de l'endroit où deux valeurs diffèrent. */
export function octetsEgaux(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

// --- base64 sans remplissage, alphabet des adresses (RFC 4648, section 5) ---

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const B64_INDEX: ReadonlyMap<string, number> = new Map(Array.from(B64, (c, i): [string, number] => [c, i]));

export function versBase64(octets: Uint8Array): string {
  let sortie = "";
  for (let i = 0; i < octets.length; i += 3) {
    const a = octets[i] ?? 0;
    const b = octets[i + 1] ?? 0;
    const c = octets[i + 2] ?? 0;
    const bloc = (a << 16) | (b << 8) | c;
    sortie += B64.charAt((bloc >> 18) & 63) + B64.charAt((bloc >> 12) & 63);
    if (i + 1 < octets.length) sortie += B64.charAt((bloc >> 6) & 63);
    if (i + 2 < octets.length) sortie += B64.charAt(bloc & 63);
  }
  return sortie;
}

/** Renvoie `null` pour tout texte qui n'est pas du base64 propre (caractère étranger, longueur impossible, bits en trop). */
export function depuisBase64(texte: string): Octets | null {
  if (texte.length % 4 === 1) return null;
  const sortie: number[] = [];
  let reserve = 0;
  let bits = 0;
  for (const c of texte) {
    const v = B64_INDEX.get(c);
    if (v === undefined) return null;
    reserve = (reserve << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      sortie.push((reserve >> bits) & 255);
      reserve &= (1 << bits) - 1;
    }
  }
  // Les bits restants doivent être nuls : une seule écriture par valeur.
  if (reserve !== 0) return null;
  return Uint8Array.from(sortie);
}

// --- base 32 de Crockford : sans I, L, O, U, pour qu'on ne les confonde pas avec 1, 0 et V ---

const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const B32_INDEX: ReadonlyMap<string, number> = new Map(Array.from(B32, (c, i): [string, number] => [c, i]));

export function versBase32(octets: Uint8Array): string {
  let sortie = "";
  let reserve = 0;
  let bits = 0;
  for (const octet of octets) {
    reserve = (reserve << 8) | octet;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      sortie += B32.charAt((reserve >> bits) & 31);
    }
    reserve &= (1 << bits) - 1;
  }
  if (bits > 0) sortie += B32.charAt((reserve << (5 - bits)) & 31);
  return sortie;
}

/** Nettoie ce que la personne a recopié : majuscules, sans espaces ni tirets, I et L lus comme 1, O comme 0. */
export function nettoyerBase32(texte: string): string {
  return texte
    .toUpperCase()
    .replace(/[\s\-_.]/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
}

/** `octets` est le nombre d'octets attendu : il fixe la longueur du texte et refuse les bits en trop. */
export function depuisBase32(texte: string, octets: number): Octets | null {
  const propre = nettoyerBase32(texte);
  if (propre.length !== Math.ceil((octets * 8) / 5)) return null;
  const sortie: number[] = [];
  let reserve = 0;
  let bits = 0;
  for (const c of propre) {
    const v = B32_INDEX.get(c);
    if (v === undefined) return null;
    reserve = (reserve << 5) | v;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      sortie.push((reserve >> bits) & 255);
      reserve &= (1 << bits) - 1;
    }
  }
  if (reserve !== 0 || sortie.length !== octets) return null;
  return Uint8Array.from(sortie);
}

/** Coupe un texte en groupes, pour le lire et le recopier. */
export function grouper(texte: string, taille: number, separateur = "-"): string {
  const groupes: string[] = [];
  for (let i = 0; i < texte.length; i += taille) groupes.push(texte.slice(i, i + taille));
  return groupes.join(separateur);
}

/** Écrit un objet en JSON dont les clés sont triées : deux objets égaux donnent le même texte. */
export function jsonCanonique(valeur: unknown): string {
  return JSON.stringify(trier(valeur));
}

function trier(valeur: unknown): unknown {
  if (Array.isArray(valeur)) return valeur.map(trier);
  if (valeur !== null && typeof valeur === "object") {
    const sortie: Record<string, unknown> = {};
    for (const cle of Object.keys(valeur).sort()) {
      const v = (valeur as Record<string, unknown>)[cle];
      if (v !== undefined) sortie[cle] = trier(v);
    }
    return sortie;
  }
  return valeur;
}
