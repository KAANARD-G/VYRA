/**
 * Rapport de contraste WCAG 2.2 entre deux couleurs « #RRGGBB ».
 * Sert aux tests : la charte (page 9) fixe 4,5 pour un texte courant.
 */

function canal(hex: string, debut: number): number {
  const brut = Number.parseInt(hex.slice(debut, debut + 2), 16);
  if (Number.isNaN(brut)) {
    throw new Error(`Couleur invalide : ${hex}`);
  }
  const valeur = brut / 255;
  return valeur <= 0.04045 ? valeur / 12.92 : ((valeur + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    throw new Error(`Couleur invalide : ${hex} (attendu #RRGGBB)`);
  }
  return 0.2126 * canal(hex, 1) + 0.7152 * canal(hex, 3) + 0.0722 * canal(hex, 5);
}

export function rapportContraste(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  const [clair, sombre] = la >= lb ? [la, lb] : [lb, la];
  return (clair + 0.05) / (sombre + 0.05);
}
