/**
 * Les semaines allégées (mode examens, brief 5.7) : la personne choisit son minimum de séances,
 * de 0 à 3. Les premières séances de la liste sont gardées. Après la semaine allégée, la reprise
 * est progressive (`rythmeDeRetour`). Tout est pur ; rien ne s'active sans la personne.
 */

import { ajouterJours, CONFIG, rythmeDeRetour } from "../placement/index.ts";
import type { Jour, Sport } from "../placement/index.ts";
import type { Allegement, DonneesProfil } from "./types.ts";

export function sportsActifs(donnees: DonneesProfil): Sport[] {
  return donnees.sports.filter((s) => s.fois > 0);
}

export function seancesParSemaineNormal(donnees: DonneesProfil): number {
  return sportsActifs(donnees).reduce((n, s) => n + s.fois, 0);
}

export function allegementDe(donnees: DonneesProfil, lundi: Jour): Allegement | undefined {
  return donnees.allegements?.find((a) => a.lundi === lundi);
}

/**
 * Le nombre de séances de cette semaine : le minimum choisi si elle est allégée, la reprise en
 * douceur si la semaine d'avant l'était, sinon le rythme normal.
 */
export function seancesVisees(donnees: DonneesProfil, lundi: Jour): number {
  const normal = seancesParSemaineNormal(donnees);
  const cette = allegementDe(donnees, lundi);
  if (cette !== undefined) return Math.min(cette.minimum, normal);
  const avant = allegementDe(donnees, ajouterJours(lundi, -7));
  if (avant !== undefined) return rythmeDeRetour(normal, avant.minimum, 1);
  return normal;
}

/**
 * Les sports de la semaine : au rythme normal, tous ; sinon les premières séances de la liste,
 * dans l'ordre de priorité (brief 5.7). Un sport peut garder moins de fois que d'habitude.
 */
export function sportsPourLaSemaine(donnees: DonneesProfil, lundi: Jour): Sport[] {
  const actifs = sportsActifs(donnees);
  const visees = seancesVisees(donnees, lundi);
  if (visees >= seancesParSemaineNormal(donnees)) return actifs;
  const parPriorite = actifs.flatMap((s) => Array.from({ length: s.fois }, () => s.id));
  const gardees = new Map<string, number>();
  for (const id of parPriorite.slice(0, visees)) gardees.set(id, (gardees.get(id) ?? 0) + 1);
  return actifs.flatMap((s) => {
    const fois = gardees.get(s.id) ?? 0;
    return fois > 0 ? [{ ...s, fois }] : [];
  });
}

function minimumValide(minimum: number): void {
  if (!Number.isInteger(minimum) || minimum < 0 || minimum > CONFIG.modeExamens.minimumDeSeancesMax) {
    throw new RangeError(`Le minimum doit être un entier de 0 à ${String(CONFIG.modeExamens.minimumDeSeancesMax)}.`);
  }
}

/** Allège ces semaines : garde seulement les premières séances de la liste. Remplace un choix précédent. */
export function allegerSemaines(donnees: DonneesProfil, lundis: readonly Jour[], minimum: number): DonneesProfil {
  minimumValide(minimum);
  const gardes = (donnees.allegements ?? []).filter((a) => !lundis.includes(a.lundi));
  const ajoutes = lundis.map((lundi) => ({ lundi, minimum }));
  return { ...donnees, allegements: [...gardes, ...ajoutes].sort((a, b) => a.lundi.localeCompare(b.lundi)) };
}

/** Remet ces semaines au rythme normal. */
export function remettreAuRythmeNormal(donnees: DonneesProfil, lundis: readonly Jour[]): DonneesProfil {
  return { ...donnees, allegements: (donnees.allegements ?? []).filter((a) => !lundis.includes(a.lundi)) };
}

/** Les minimums qu'on peut choisir : de 0 jusqu'au rythme normal, 3 au plus. */
export function minimumsProposes(donnees: DonneesProfil): number[] {
  const haut = Math.min(CONFIG.modeExamens.minimumDeSeancesMax, seancesParSemaineNormal(donnees));
  return Array.from({ length: haut + 1 }, (_, i) => i);
}
