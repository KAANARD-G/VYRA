/**
 * Horaires inventés pour les tests (jamais de vrais horaires dans le dépôt public).
 * Horaire A : gymnase ou université. Horaire B : école professionnelle.
 */

import { ajouterJours, instantLocal } from "./temps.ts";
import type { EntreeSemaine, Evenement, Jour, Sport, TypeEvenement } from "./types.ts";

/** Un lundi, sans changement d'heure dans la semaine. */
export const LUNDI = "2026-03-02";

export const LUN = 0;
export const MAR = 1;
export const MER = 2;
export const JEU = 3;
export const VEN = 4;
export const SAM = 5;
export const DIM = 6;

/** « 08:15 » devient 495 minutes. */
export function heures(texte: string): number {
  const [h, m] = texte.split(":").map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) {
    throw new RangeError(`Heure invalide : ${texte}`);
  }
  return h * 60 + m;
}

let compteur = 0;

export function evenement(
  lundi: Jour,
  jourIndex: number,
  debut: string,
  fin: string,
  type: TypeEvenement = "cours",
): Evenement {
  compteur += 1;
  const jour = ajouterJours(lundi, jourIndex);
  return { id: `essai-${compteur}`, type, debut: instantLocal(jour, heures(debut)), fin: instantLocal(jour, heures(fin)) };
}

/** Un événement qui finit le lendemain (après minuit). */
export function evenementDeNuit(lundi: Jour, jourIndex: number, debut: string, finLendemain: string, type: TypeEvenement = "perso"): Evenement {
  compteur += 1;
  return {
    id: `essai-${compteur}`,
    type,
    debut: instantLocal(ajouterJours(lundi, jourIndex), heures(debut)),
    fin: instantLocal(ajouterJours(lundi, jourIndex + 1), heures(finLendemain)),
  };
}

export function horaireA(lundi: Jour = LUNDI): Evenement[] {
  return [
    evenement(lundi, LUN, "08:00", "12:00"),
    evenement(lundi, LUN, "14:00", "16:00"),
    evenement(lundi, MAR, "08:00", "12:00"),
    evenement(lundi, MAR, "14:00", "17:00"),
    evenement(lundi, MER, "10:00", "12:00"),
    evenement(lundi, MER, "13:00", "15:00"),
    evenement(lundi, JEU, "08:00", "12:00"),
    evenement(lundi, JEU, "14:00", "16:00"),
    evenement(lundi, VEN, "08:00", "12:00"),
    evenement(lundi, VEN, "14:00", "16:00"),
  ];
}

export function horaireB(lundi: Jour = LUNDI): Evenement[] {
  return [
    evenement(lundi, LUN, "08:15", "14:00"),
    evenement(lundi, MER, "08:15", "12:00"),
    ...[MAR, JEU, VEN].flatMap((jour) => [evenement(lundi, jour, "08:15", "12:00"), evenement(lundi, jour, "13:00", "16:30")]),
  ];
}

export const COURSE: Sport = { id: "course", nom: "Course", dureeMinutes: 45, fois: 1, momentsPreferes: ["midi"], momentsInterdits: [] };
export const MUSCU: Sport = { id: "muscu", nom: "Muscu", dureeMinutes: 60, fois: 1, momentsPreferes: ["soir"], momentsInterdits: [] };
export const NATATION: Sport = { id: "natation", nom: "Natation", dureeMinutes: 45, fois: 1, momentsPreferes: ["matin"], momentsInterdits: [] };

/** Course, Muscu, Natation, dans l'ordre de priorité. */
export const SPORTS_A: readonly Sport[] = [COURSE, MUSCU, NATATION];

/** Dimanche à midi, avant la semaine : tout le lundi est dans le futur. */
export function avantLaSemaine(lundi: Jour = LUNDI): number {
  return instantLocal(ajouterJours(lundi, -1), heures("12:00"));
}

export function entree(partiel: Partial<EntreeSemaine> & Pick<EntreeSemaine, "evenements" | "sports">): EntreeSemaine {
  const lundi = partiel.lundi ?? LUNDI;
  return { maintenant: avantLaSemaine(lundi), lundi, ...partiel };
}
