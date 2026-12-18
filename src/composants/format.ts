/**
 * Formats d'affichage, sans bibliothèque. Les durées et les heures s'écrivent toujours pareil :
 * « 4 h 30 », « 45 min », « 12:15 ». Les chiffres utilisent la police Inter en chiffres alignés.
 */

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
