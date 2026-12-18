/** Point d'entrée du placement : tout ce que le reste de l'application peut utiliser. */

export { CONFIG, REGLAGES_PAR_DEFAUT } from "./config.ts";
export { choisirSemaine } from "./semaine.ts";
export { etatDeLaPlace, placeDeLaSemaine } from "./place.ts";
export type { EntreePlace } from "./place.ts";
export { replacerSeance } from "./replacer.ts";
export { proposerModeExamens, rythmeDeRetour, seancesGardees } from "./examens.ts";
export { blocDuSport, momentDe, motifImpossible } from "./creneaux.ts";
export type { MotifImpossible } from "./creneaux.ts";
export { construireContexte } from "./contexte.ts";
export { verifierCreneau } from "./verifier.ts";
export type { VerificationCreneau } from "./verifier.ts";
export { ajouterJours, differenceEnJours, instantLocal, jourDeSemaine, versHeureLocale } from "./temps.ts";
export { MOMENTS } from "./types.ts";
export type * from "./types.ts";
