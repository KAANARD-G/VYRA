import { describe, expect, it } from "vitest";

import { enMinutes, verifierBrouillon } from "./Horaire.tsx";

const brouillon = (debut: string, fin: string, extra: Partial<Parameters<typeof verifierBrouillon>[0]> = {}) => ({
  id: null,
  titre: "",
  jourIndex: 0,
  debut,
  fin,
  chaqueSemaine: true,
  date: "2027-03-01",
  ...extra,
});

describe("enMinutes", () => {
  it.each([
    ["00:00", 0],
    ["08:15", 495],
    ["23:59", 1439],
  ])("%s vaut %i minutes", (heure, minutes) => {
    expect(enMinutes(heure)).toBe(minutes);
  });

  it.each(["", "8:15", "24:00", "12:60", "ab:cd", "08:15:00"])("refuse « %s »", (heure) => {
    expect(enMinutes(heure)).toBeNull();
  });
});

describe("verifierBrouillon", () => {
  it("accepte un cours dont la fin vient après le début", () => {
    const v = verifierBrouillon(brouillon("08:15", "10:00"));
    expect(v.valide).toBe(true);
    expect(v.debutMinute).toBe(495);
    expect(v.finMinute).toBe(600);
  });

  it("refuse une fin égale ou avant le début", () => {
    expect(verifierBrouillon(brouillon("10:00", "10:00")).valide).toBe(false);
    expect(verifierBrouillon(brouillon("10:00", "09:00")).erreurFin).toBeDefined();
  });

  it("refuse une heure vide", () => {
    const v = verifierBrouillon(brouillon("", "10:00"));
    expect(v.valide).toBe(false);
    expect(v.erreurDebut).toBeDefined();
  });

  it("demande une date seulement quand le cours n'est pas chaque semaine", () => {
    expect(verifierBrouillon(brouillon("08:00", "09:00", { chaqueSemaine: true, date: "" })).valide).toBe(true);
    expect(verifierBrouillon(brouillon("08:00", "09:00", { chaqueSemaine: false, date: "" })).erreurDate).toBeDefined();
    expect(verifierBrouillon(brouillon("08:00", "09:00", { chaqueSemaine: false, date: "2027-03-02" })).valide).toBe(true);
  });
});
