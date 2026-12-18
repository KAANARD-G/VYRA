/**
 * Quand la synchronisation se déclenche toute seule : à l'ouverture, au retour de l'application au premier plan,
 * au retour du réseau, deux secondes après un changement, et de temps en temps tant que l'écran est ouvert.
 * Un tour qui n'a rien à faire ne coûte qu'une requête.
 */

import type { Magasin } from "../donnees/magasin.ts";
import type { Synchro } from "../synchro/synchro.ts";

const APRES_UN_CHANGEMENT_MS = 2000;
const PERIODE_MS = 2 * 60 * 1000;

export function lancerSynchroAuto(synchro: Synchro, magasin: Magasin): () => void {
  let minuteur: number | undefined;
  const lancer = (): void => {
    void synchro.synchroniser();
  };
  const plusTard = (): void => {
    window.clearTimeout(minuteur);
    minuteur = window.setTimeout(lancer, APRES_UN_CHANGEMENT_MS);
  };
  const auPremierPlan = (): void => {
    if (document.visibilityState === "visible") lancer();
  };
  const periodique = window.setInterval(auPremierPlan, PERIODE_MS);

  lancer();
  const seDesabonner = magasin.abonner(plusTard);
  document.addEventListener("visibilitychange", auPremierPlan);
  window.addEventListener("online", lancer);
  return () => {
    window.clearTimeout(minuteur);
    window.clearInterval(periodique);
    seDesabonner();
    document.removeEventListener("visibilitychange", auPremierPlan);
    window.removeEventListener("online", lancer);
  };
}
