import { describe, expect, it } from "vitest";

import { formaterDuree, formaterHeure, formaterJourCourt, formaterJourLong, formaterMinuteur, formaterSemaine } from "./format.ts";

describe("formaterDuree", () => {
  it.each([
    [0, "0 min"],
    [45, "45 min"],
    [60, "1 h"],
    [120, "2 h"],
    [270, "4 h 30"],
    [65, "1 h 05"],
  ])("%i minutes s'écrit %s", (minutes, attendu) => {
    expect(formaterDuree(minutes)).toBe(attendu);
  });

  it("ne descend jamais sous zéro", () => {
    expect(formaterDuree(-20)).toBe("0 min");
  });
});

describe("formaterHeure", () => {
  it.each([
    [0, "00:00"],
    [735, "12:15"],
    [1290, "21:30"],
    [425, "07:05"],
  ])("la minute %i s'écrit %s", (minute, attendu) => {
    expect(formaterHeure(minute)).toBe(attendu);
  });
});

describe("dates en français", () => {
  const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

  it("écrit un jour court, avec « 1er » pour le premier du mois", () => {
    expect(formaterJourCourt("2027-03-15")).toBe("15 mars");
    expect(formaterJourCourt("2027-03-01")).toBe("1er mars");
    expect(formaterJourCourt("2027-12-31")).toBe("31 décembre");
  });

  it("écrit un jour long avec son nom", () => {
    expect(formaterJourLong("2027-03-16", JOURS)).toBe("Mardi 16 mars");
    expect(formaterJourLong("2027-03-21", JOURS)).toBe("Dimanche 21 mars");
  });

  it("écrit une semaine dans un seul mois", () => {
    expect(formaterSemaine("2027-03-15")).toBe("Du 15 au 21 mars");
  });

  it("écrit une semaine à cheval sur deux mois ou deux années", () => {
    expect(formaterSemaine("2027-03-29")).toBe("Du 29 mars au 4 avril");
    expect(formaterSemaine("2027-12-27")).toBe("Du 27 décembre au 2 janvier");
  });

  it("n'est pas gêné par le changement d'heure", () => {
    expect(formaterSemaine("2027-03-22")).toBe("Du 22 au 28 mars");
    expect(formaterJourCourt("2027-03-28")).toBe("28 mars");
  });
});

describe("formaterMinuteur", () => {
  it.each([
    [20 * 60_000, "20:00"],
    [19 * 60_000 + 42_000, "19:42"],
    [61_000, "01:01"],
    [1, "00:01"],
    [0, "00:00"],
    [-500, "00:00"],
  ])("%i ms s'écrit %s", (ms, attendu) => {
    expect(formaterMinuteur(ms)).toBe(attendu);
  });
});
