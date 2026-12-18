/** Lit un élément dont on sait qu'il existe. Une erreur ici est un défaut du code, pas des données. */
export function element<T>(tableau: readonly T[], index: number): T {
  const valeur = tableau[index];
  if (valeur === undefined) {
    throw new RangeError(`Index hors du tableau : ${index}`);
  }
  return valeur;
}
