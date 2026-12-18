/**
 * Garder l'écran allumé pendant une séance. Seul ce dossier touche au système.
 * Si le navigateur ne sait pas le faire, rien ne se passe : le minuteur reste juste de toute façon,
 * car il se calcule avec l'heure, pas avec des battements.
 */

/** Rend une fonction qui relâche le verrou. */
export async function garderEcranAllume(): Promise<() => void> {
  try {
    const verrou = await navigator.wakeLock.request("screen");
    return () => {
      void verrou.release();
    };
  } catch {
    return () => undefined;
  }
}
