/**
 * Le calcul doit prendre moins de 50 ms pour 6 séances sur un téléphone moyen.
 * Ici on mesure sur la machine de test, qui est plus rapide qu'un téléphone : un résultat bon ici
 * ne prouve rien pour le téléphone. Il reste « à tester sur ton téléphone ».
 */

import { describe, expect, it } from "vitest";

import { COURSE, LUNDI, MAR, MER, MUSCU, NATATION, entree, evenement, horaireA } from "./horaires-de-test.ts";
import { placeDeLaSemaine } from "./place.ts";
import { choisirSemaine } from "./semaine.ts";
import type { Sport } from "./types.ts";

const SIX_SEANCES: readonly Sport[] = [
  { ...COURSE, fois: 2 },
  { ...MUSCU, fois: 2 },
  { ...NATATION, fois: 2 },
];

function mediane(valeurs: number[]): number {
  const triees = [...valeurs].sort((a, b) => a - b);
  return triees[Math.floor(triees.length / 2)] ?? 0;
}

function chronometrer(travail: () => void): number {
  const temps: number[] = [];
  for (let i = 0; i < 15; i++) {
    const debut = performance.now();
    travail();
    temps.push(performance.now() - debut);
  }
  return mediane(temps);
}

describe("vitesse du calcul", () => {
  const evenements = [...horaireA(), evenement(LUNDI, MER, "16:00", "18:00", "examen"), evenement(LUNDI, MAR, "19:00", "20:00", "perso")];
  const e = entree({ evenements, sports: SIX_SEANCES });

  it("choisit 6 séances en moins de 50 ms (médiane de 15 essais, sur la machine de test)", () => {
    expect(choisirSemaine(e).seances).toHaveLength(6);
    expect(chronometrer(() => choisirSemaine(e))).toBeLessThan(50);
  });

  it("calcule la place de la semaine en moins de 50 ms", () => {
    expect(chronometrer(() => placeDeLaSemaine(e))).toBeLessThan(50);
  });
});
