/**
 * Formats d'affichage, sans bibliothèque. Les durées et les heures s'écrivent toujours pareil :
 * « 4 h 30 », « 45 min », « 12:15 ». Les chiffres utilisent la police Inter en chiffres alignés.
 */

import { ajouterJours } from "../placement/index.ts";

const MINUTES_PAR_HEURE = 60;

/** 270 devient « 4 h 30 », 45 devient « 45 min », 120 devient « 2 h ». */
export function formaterDuree(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const heures = Math.floor(total / MINUTES_PAR_HEURE);
  const reste = total % MINUTES_PAR_HEURE;
  if (heures === 0) return `${reste} min`;
  if (reste === 0) return `${heures} h`;
  return `${heures} h ${String(reste).padStart(2, "0")}`;
}

/** Minute dans la journée (0 à 1440) vers « 12:15 ». */
export function formaterHeure(minuteDuJour: number): string {
  const total = Math.max(0, Math.round(minuteDuJour));
  const heures = Math.floor(total / MINUTES_PAR_HEURE);
  const minutes = total % MINUTES_PAR_HEURE;
  return `${String(heures).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}


const MOIS_SEUL = new Intl.DateTimeFormat("fr-CH", { month: "long", timeZone: "UTC" });

/** « AAAA-MM-JJ » vers un instant à midi UTC : aucun changement d'heure ne peut changer le jour. */
function midiUtc(jour: string): Date {
  const [annee = 1970, mois = 1, quantieme = 1] = jour.split("-").map(Number);
  return new Date(Date.UTC(annee, mois - 1, quantieme, 12));
}

const numero = (jour: string): string => {
  const n = midiUtc(jour).getUTCDate();
  return n === 1 ? "1er" : String(n);
};

/** « 2027-03-15 » devient « 15 mars » ; le premier du mois s'écrit « 1er mars ». */
export function formaterJourCourt(jour: string): string {
  return `${numero(jour)} ${MOIS_SEUL.format(midiUtc(jour))}`;
}

/** « Mardi 16 mars », avec une majuscule. */
export function formaterJourLong(jour: string, noms: readonly string[]): string {
  const index = (midiUtc(jour).getUTCDay() + 6) % 7;
  return `${noms[index] ?? ""} ${formaterJourCourt(jour)}`;
}

/** La semaine qui commence ce lundi : « Du 15 au 21 mars » ou « Du 28 décembre au 3 janvier ». */
export function formaterSemaine(lundi: string): string {
  const dimanche = ajouterJours(lundi, 6);
  const memeMois = MOIS_SEUL.format(midiUtc(lundi)) === MOIS_SEUL.format(midiUtc(dimanche));
  const debut = memeMois ? numero(lundi) : formaterJourCourt(lundi);
  return `Du ${debut} au ${formaterJourCourt(dimanche)}`;
}


/** Temps restant en millisecondes vers « 19:42 ». Une seconde commencée compte : 1 ms s'écrit « 00:01 ». */
export function formaterMinuteur(restantMs: number): string {
  const secondes = Math.max(0, Math.ceil(restantMs / 1000));
  const minutes = Math.floor(secondes / MINUTES_PAR_HEURE);
  return `${String(minutes).padStart(2, "0")}:${String(secondes % MINUTES_PAR_HEURE).padStart(2, "0")}`;
}
