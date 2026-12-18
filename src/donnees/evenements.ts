/**
 * Développer les événements enregistrés en événements concrets pour une semaine.
 * Les répétitions restent en heure locale : un cours à 08:15 reste à 08:15 après le changement
 * d'heure, car l'instant UTC est recalculé pour chaque jour.
 */

import { ajouterJours, instantLocal, jourDeSemaine } from "../placement/index.ts";
import type { Evenement, Jour } from "../placement/index.ts";
import type { EvenementStocke } from "./types.ts";

function estDansLesLimites(evenement: EvenementStocke, jour: Jour): boolean {
  if (evenement.depuis !== null && jour < evenement.depuis) return false;
  if (evenement.jusquau !== null && jour > evenement.jusquau) return false;
  return !evenement.exceptions.includes(jour);
}

/** Le jour où tombe l'événement dans la semaine du `lundi`, ou `null` s'il n'y tombe pas. */
export function jourDansLaSemaine(evenement: EvenementStocke, lundi: Jour): Jour | null {
  if (evenement.repetition === "hebdomadaire") {
    const jour = ajouterJours(lundi, evenement.jourIndex);
    return estDansLesLimites(evenement, jour) ? jour : null;
  }
  const date = evenement.date;
  if (date === null) return null;
  const dimanche = ajouterJours(lundi, 6);
  return date >= lundi && date <= dimanche && estDansLesLimites(evenement, date) ? date : null;
}

export function developperEvenements(evenements: readonly EvenementStocke[], lundi: Jour): Evenement[] {
  const concrets: Evenement[] = [];
  for (const evenement of evenements) {
    const jour = jourDansLaSemaine(evenement, lundi);
    if (jour === null) continue;
    concrets.push({
      id: `${evenement.id}@${jour}`,
      type: evenement.type,
      debut: instantLocal(jour, evenement.debutMinute),
      fin: instantLocal(jour, evenement.finMinute),
    });
  }
  return concrets;
}

/** Les événements enregistrés qui tombent dans la semaine, avec leur jour. */
export function evenementsDeLaSemaine(
  evenements: readonly EvenementStocke[],
  lundi: Jour,
): { evenement: EvenementStocke; jour: Jour; jourIndex: number }[] {
  const trouves: { evenement: EvenementStocke; jour: Jour; jourIndex: number }[] = [];
  for (const evenement of evenements) {
    const jour = jourDansLaSemaine(evenement, lundi);
    if (jour === null) continue;
    trouves.push({ evenement, jour, jourIndex: evenement.repetition === "hebdomadaire" ? evenement.jourIndex : jourIndexDe(lundi, jour) });
  }
  return trouves;
}

function jourIndexDe(lundi: Jour, jour: Jour): number {
  for (let i = 0; i < 7; i++) if (ajouterJours(lundi, i) === jour) return i;
  return 0;
}

/** Le lundi de la semaine qui contient ce jour. */
export function lundiDe(jour: Jour): Jour {
  return ajouterJours(jour, -jourDeSemaine(jour));
}
