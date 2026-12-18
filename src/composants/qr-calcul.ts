/** Le tracé d'un QR code : des traits horizontaux, un par suite de modules sombres. Calcul pur. */

/** Zone calme autour du code, en modules : la norme en demande quatre. */
export const ZONE_CALME = 4;

/** Le chemin SVG (`d`) qui dessine tous les modules sombres de la matrice, un module = une unité. */
export function cheminQr(matrice: readonly (readonly boolean[])[]): string {
  const traits: string[] = [];
  matrice.forEach((ligne, y) => {
    let x = 0;
    while (x < ligne.length) {
      if (ligne[x] !== true) {
        x++;
        continue;
      }
      const debut = x;
      while (x < ligne.length && ligne[x] === true) x++;
      traits.push(`M${String(debut)} ${String(y)}h${String(x - debut)}v1h-${String(x - debut)}z`);
    }
  });
  return traits.join("");
}

/** La zone visible : le code et sa zone calme. */
export function boiteQr(cote: number): string {
  const debut = -ZONE_CALME;
  const taille = cote + 2 * ZONE_CALME;
  return `${String(debut)} ${String(debut)} ${String(taille)} ${String(taille)}`;
}
