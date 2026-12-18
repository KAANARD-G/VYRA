/**
 * Le hors ligne : l'application garde ses fichiers sur l'appareil grâce à un service worker
 * (`sw.js`, écrit à la construction). Ce dossier est le seul qui touche au système.
 *
 * Le service worker ne touche qu'aux fichiers de ce site : aucune donnée ne passe par lui.
 * En développement on ne l'enregistre pas : il cacherait les modifications.
 */

export function enregistrerLeHorsLigne(base: string, enProduction: boolean): void {
  if (!enProduction || !("serviceWorker" in navigator)) return;
  // Une fois la page affichée : l'enregistrement ne doit jamais ralentir l'ouverture.
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: `${base}app/` }).catch(() => {
      // Sans service worker, l'application marche toujours en ligne : rien à dire à la personne.
    });
  });
}
