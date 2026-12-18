/**
 * Section 5.7 : mode examens.
 *
 * Le mode est proposé, jamais activé seul. La personne choisit son minimum, de 0 à 3 séances :
 * les premières de la liste sont gardées.
 */

import { CONFIG } from "./config.ts";
import type { EtatPlace } from "./types.ts";

/** Proposer le mode examens : au moins deux examens, ou une semaine qui ne rentre pas. */
export function proposerModeExamens(nombreExamens: number, etat: EtatPlace | null): boolean {
  return nombreExamens >= CONFIG.modeExamens.examensPourProposer || etat === "insuffisant";
}

/** Garde les premières séances de la liste, dans l'ordre de priorité. */
export function seancesGardees<T>(seancesParPriorite: readonly T[], minimum: number): T[] {
  if (!Number.isInteger(minimum) || minimum < 0 || minimum > CONFIG.modeExamens.minimumDeSeancesMax) {
    throw new RangeError(`Le minimum doit être un entier de 0 à ${CONFIG.modeExamens.minimumDeSeancesMax}.`);
  }
  return seancesParPriorite.slice(0, minimum);
}

/**
 * Retour au rythme normal sur deux semaines : la première semaine à mi-chemin entre le minimum
 * et le rythme normal, arrondi vers le haut, la deuxième au rythme normal.
 * Cette progression est un choix du code, à valider à l'étape 8.
 */
export function rythmeDeRetour(normal: number, minimum: number, semaineApresExamens: number): number {
  if (semaineApresExamens >= CONFIG.modeExamens.semainesDeRetour) return normal;
  if (semaineApresExamens < 1) return Math.min(minimum, normal);
  return Math.min(normal, Math.ceil((minimum + normal) / 2));
}
