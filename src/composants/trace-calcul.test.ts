import { describe, expect, it } from "vitest";

import { geometrieTrace, positionX, type PointDonnee } from "./trace-calcul.ts";

const semaines = (...places: (number | null)[]): PointDonnee[] =>
  places.map((placeMinutes, i) => ({ libelle: String(i + 1), placeMinutes }));

describe("positionX", () => {
  it("répartit les semaines de gauche à droite", () => {
    expect(positionX(0, 5)).toBe(0);
    expect(positionX(2, 5)).toBe(50);
    expect(positionX(4, 5)).toBe(100);
  });

  it("met une semaine seule au milieu", () => {
    expect(positionX(0, 1)).toBe(50);
  });
});

describe("geometrieTrace", () => {
  it("place plus de place plus haut (y plus petit)", () => {
    const g = geometrieTrace(semaines(600, 300), 360, 0, false);
    const [premier, second] = g.segments[0] ?? [];
    expect(premier?.y).toBeLessThan(second?.y ?? 0);
  });

  it("place le filet du besoin entre une semaine large et une semaine juste", () => {
    const g = geometrieTrace(semaines(600, 120), 360, 0, false);
    const [large, serre] = g.segments[0] ?? [];
    expect(g.baseY).toBeGreaterThan(large?.y ?? 0);
    expect(g.baseY).toBeLessThan(serre?.y ?? 0);
  });

  it("interrompt la ligne à une semaine inconnue au lieu d'inventer une courbe", () => {
    const g = geometrieTrace(semaines(500, null, 400), 360, 0, false);
    expect(g.segments).toHaveLength(2);
    expect(g.segments.flat().map((p) => p.index)).toEqual([0, 2]);
  });

  it("ne dessine rien quand toutes les semaines sont inconnues", () => {
    const g = geometrieTrace(semaines(null, null), 360, 0, false);
    expect(g.segments).toEqual([]);
    expect(g.courant).toBeNull();
    expect(g.creux).toBeNull();
  });

  it("garde tout dans la zone, même avec une seule valeur", () => {
    const g = geometrieTrace(semaines(360), 360, 0, false);
    const point = g.courant;
    expect(point).not.toBeNull();
    expect(point?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect(point?.y ?? 101).toBeLessThanOrEqual(100);
  });

  it("marque la semaine en cours", () => {
    const g = geometrieTrace(semaines(500, 450, 420), 360, 1, false);
    expect(g.courant?.index).toBe(1);
  });

  it("marque la semaine la plus chargée seulement si elle passe sous le besoin", () => {
    expect(geometrieTrace(semaines(500, 200, 420), 360, 0, false).creux?.index).toBe(1);
    expect(geometrieTrace(semaines(500, 400, 420), 360, 0, false).creux).toBeNull();
  });

  it("n'ajoute pas de creux si la semaine en cours est déjà en rouge", () => {
    expect(geometrieTrace(semaines(500, 200, 420), 360, 0, true).creux).toBeNull();
  });

  it("n'ajoute pas de creux quand la semaine la plus chargée est la semaine en cours", () => {
    expect(geometrieTrace(semaines(500, 200, 420), 360, 1, false).creux).toBeNull();
  });
});
