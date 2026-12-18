/** Les petits calculs de l'écran « Relier un appareil » : du texte, des durées. Rien d'autre. */

const PREFIXE = "#/relier/";

/** Le code de liaison, qu'on l'ait recopié, collé ou lu dans un lien `…/app/#/relier/CODE`. */
export function codeDepuisTexte(texte: string): string {
  const t = texte.trim();
  const i = t.indexOf(PREFIXE);
  const brut = i === -1 ? t : t.slice(i + PREFIXE.length);
  try {
    return decodeURIComponent(brut).trim();
  } catch {
    return brut.trim();
  }
}

/** Ce que contient le QR code : un lien qui ouvre l'application avec le code. La partie après `#` ne part jamais vers un serveur. */
export const lienDeLiaison = (origine: string, base: string, code: string): string =>
  `${origine}${base}app/${PREFIXE}${encodeURIComponent(code)}`;

/** « 1 min 52 s », « 45 s ». Jamais négatif. */
export function tempsRestant(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const secondes = total % 60;
  return minutes === 0 ? `${String(secondes)} s` : `${String(minutes)} min ${String(secondes).padStart(2, "0")} s`;
}
