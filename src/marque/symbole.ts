/**
 * Le symbole : un V dont la branche droite dépasse la gauche, et un point.
 * Code fourni par la charte (page 24). Le point a un diamètre de 26, presque
 * l'épaisseur d'une branche (28).
 *
 * Ce fichier ne dépend ni de React ni du navigateur : le plugin de construction
 * s'en sert pour produire symbole.svg et favicon.svg.
 */

export const symbole = {
  largeur: 96.8,
  hauteur: 100,
  chemin: "M0 28H28L42.8 65L68.8 0H96.8L56.8 100H28.8Z",
  point: { cx: 83.8, cy: 87, r: 13 },
} as const;

const viewBox = `0 0 ${symbole.largeur} ${symbole.hauteur}`;

interface CouleursSymbole {
  forme: string;
  point: string;
}

function formes({ forme, point }: CouleursSymbole): string {
  const { cx, cy, r } = symbole.point;
  return `<path fill="${forme}" d="${symbole.chemin}"/><circle fill="${point}" cx="${cx}" cy="${cy}" r="${r}"/>`;
}

/** symbole.svg : le symbole seul, forme et point dans les couleurs données. */
export function symboleSvg(couleurs: CouleursSymbole): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${formes(couleurs)}</svg>\n`;
}

/**
 * Icône : fond cobalt, symbole blanc à 50 % de la hauteur, point citron
 * (charte, page 20). Carré à angles droits : le système l'arrondit.
 */
export function iconeSvg(couleurs: CouleursSymbole & { fond: string }): string {
  const echelle = 0.5;
  const cote = 100;
  const x = Number(((cote - symbole.largeur * echelle) / 2).toFixed(2));
  const y = Number(((cote - symbole.hauteur * echelle) / 2).toFixed(2));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cote} ${cote}">` +
    `<rect width="${cote}" height="${cote}" fill="${couleurs.fond}"/>` +
    `<g transform="translate(${x} ${y}) scale(${echelle})">${formes(couleurs)}</g></svg>\n`
  );
}
