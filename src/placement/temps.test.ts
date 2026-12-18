import { describe, expect, it } from "vitest";

import { ajouterJours, differenceEnJours, instantLocal, jourDeSemaine, minuteSurAxe, versHeureLocale } from "./temps.ts";

describe("jours", () => {
  it("connaît le jour de la semaine, lundi vaut 0", () => {
    expect(jourDeSemaine("2026-03-02")).toBe(0);
    expect(jourDeSemaine("2026-03-08")).toBe(6);
  });

  it("passe d'une année à l'autre", () => {
    expect(ajouterJours("2026-12-28", 5)).toBe("2027-01-02");
    expect(ajouterJours("2027-01-01", -1)).toBe("2026-12-31");
    expect(differenceEnJours("2026-12-28", "2027-01-03")).toBe(6);
  });

  it("refuse un jour qui n'existe pas", () => {
    expect(() => jourDeSemaine("2026-02-30")).toThrow(RangeError);
    expect(() => jourDeSemaine("demain")).toThrow(RangeError);
  });
});

describe("heure locale de Zurich", () => {
  it("convertit dans les deux sens, en hiver et en été", () => {
    for (const [jour, minute] of [
      ["2026-01-15", 495],
      ["2026-07-15", 495],
      ["2026-07-15", 0],
      ["2026-12-31", 1439],
    ] as const) {
      expect(versHeureLocale(instantLocal(jour, minute))).toEqual({ jour, minute });
    }
  });

  it("l'hiver est à UTC+1 et l'été à UTC+2", () => {
    expect(instantLocal("2026-01-15", 8 * 60)).toBe(Date.UTC(2026, 0, 15, 7, 0));
    expect(instantLocal("2026-07-15", 8 * 60)).toBe(Date.UTC(2026, 6, 15, 6, 0));
  });

  it("le dimanche du passage à l'heure d'été est bien un dimanche", () => {
    expect(jourDeSemaine("2027-03-28")).toBe(6);
    expect(jourDeSemaine("2026-10-25")).toBe(6);
  });

  it("un cours à 08:15 reste à 08:15 après le passage à l'heure d'été", () => {
    const avant = instantLocal("2027-03-22", 8 * 60 + 15);
    const apres = instantLocal("2027-03-29", 8 * 60 + 15);
    expect(versHeureLocale(avant).minute).toBe(495);
    expect(versHeureLocale(apres).minute).toBe(495);
    // Une semaine en heures UTC, moins l'heure perdue au printemps.
    expect(apres - avant).toBe(7 * 24 * 3_600_000 - 3_600_000);
  });

  it("au printemps, 02:30 n'existe pas : l'heure est décalée à 03:30", () => {
    expect(versHeureLocale(instantLocal("2027-03-28", 150))).toEqual({ jour: "2027-03-28", minute: 210 });
  });

  it("à l'automne, 02:30 existe deux fois : on prend la première", () => {
    expect(instantLocal("2026-10-25", 150)).toBe(Date.UTC(2026, 9, 25, 0, 30));
  });

  it("place un instant sur l'axe de la semaine, la veille est négative", () => {
    expect(minuteSurAxe(instantLocal("2026-03-02", 495), "2026-03-02", "inferieur")).toBe(495);
    expect(minuteSurAxe(instantLocal("2026-03-03", 60), "2026-03-02", "inferieur")).toBe(1500);
    expect(minuteSurAxe(instantLocal("2026-03-01", 1380), "2026-03-02", "inferieur")).toBe(-60);
  });

  it("arrondit une fin à la minute supérieure, un début à l'inférieure", () => {
    const instant = instantLocal("2026-03-02", 600) + 30_000;
    expect(minuteSurAxe(instant, "2026-03-02", "inferieur")).toBe(600);
    expect(minuteSurAxe(instant, "2026-03-02", "superieur")).toBe(601);
  });
});
