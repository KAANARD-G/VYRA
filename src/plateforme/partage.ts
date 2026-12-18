/**
 * L'ordinateur partagé : l'application range alors tout dans `sessionStorage`, qui disparaît quand on ferme
 * l'onglet. Le choix lui-même est rangé dans `sessionStorage` : il survit au rechargement de la page, pas à la
 * fermeture. Les données habituelles de l'appareil (dans `localStorage`) ne sont ni lues ni touchées.
 */

const CLE = "partage";

const nom = (prefixe: string): string => `${prefixe}:${CLE}`;

export function estOrdinateurPartage(prefixe: string): boolean {
  try {
    return window.sessionStorage.getItem(nom(prefixe)) === "1";
  } catch {
    return false;
  }
}

/** Active ou coupe le mode, puis recharge la page : le stockage se choisit au démarrage. */
export function choisirOrdinateurPartage(prefixe: string, actif: boolean): void {
  try {
    if (actif) window.sessionStorage.setItem(nom(prefixe), "1");
    else window.sessionStorage.removeItem(nom(prefixe));
  } catch {
    return;
  }
  window.location.reload();
}

/** Efface tout ce que cet onglet a rangé, puis recharge : l'appareil repart de zéro. */
export function effacerEtQuitter(): void {
  try {
    window.sessionStorage.clear();
  } catch {
    // Rien de plus à faire : la fermeture de l'onglet effacera le reste.
  }
  window.location.reload();
}
