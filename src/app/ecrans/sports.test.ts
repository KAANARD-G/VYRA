import { describe, expect, it } from "vitest";

import { verifierBrouillon } from "./Sports.tsx";

const bon = { nom: "Course", duree: "45", fois: "2", trajet: "", preferes: [], interdits: [] } as const;

describe("verifierBrouillon (sports)", () => {
  it("accepte un sport complet, sans trajet propre", () => {
    const v = verifierBrouillon(bon);
    expect(v.sport).toEqual({ nom: "Course", dureeMinutes: 45, fois: 2, momentsPreferes: [], momentsInterdits: [] });
  });

  it("garde un trajet propre au sport, même zéro", () => {
    expect(verifierBrouillon({ ...bon, trajet: "0" }).sport?.trajetEtDoucheMinutes).toBe(0);
    expect(verifierBrouillon({ ...bon, trajet: "25" }).sport?.trajetEtDoucheMinutes).toBe(25);
  });

  it("enlève les espaces autour du nom et refuse un nom vide", () => {
    expect(verifierBrouillon({ ...bon, nom: "  Yoga  " }).sport?.nom).toBe("Yoga");
    expect(verifierBrouillon({ ...bon, nom: "   " }).erreurNom).toBeDefined();
  });

  it.each([["4"], ["601"], ["abc"], [""], ["45.5"], ["-3"]])("refuse la durée « %s »", (duree) => {
    const v = verifierBrouillon({ ...bon, duree });
    expect(v.erreurDuree).toBeDefined();
    expect(v.sport).toBeNull();
  });

  it.each([["0"], ["15"], [""], ["x"]])("refuse %s fois par semaine", (fois) => {
    expect(verifierBrouillon({ ...bon, fois }).erreurFois).toBeDefined();
  });

  it("accepte les bornes", () => {
    expect(verifierBrouillon({ ...bon, duree: "5", fois: "1", trajet: "240" }).sport).not.toBeNull();
    expect(verifierBrouillon({ ...bon, duree: "600", fois: "14" }).sport).not.toBeNull();
  });

  it("refuse un trajet trop long ou illisible", () => {
    expect(verifierBrouillon({ ...bon, trajet: "241" }).erreurTrajet).toBeDefined();
    expect(verifierBrouillon({ ...bon, trajet: "x" }).erreurTrajet).toBeDefined();
  });

  it("refuse un moment à la fois préféré et interdit", () => {
    const v = verifierBrouillon({ ...bon, preferes: ["soir"], interdits: ["soir"] });
    expect(v.erreurMoments).toBeDefined();
    expect(v.sport).toBeNull();
    expect(verifierBrouillon({ ...bon, preferes: ["soir"], interdits: ["matin"] }).sport).not.toBeNull();
  });
});
