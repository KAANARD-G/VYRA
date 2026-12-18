import { describe, expect, it } from "vitest";

import { identifiantDe, lienSecours, ongletDe, routeDe } from "./routes.ts";

describe("routes", () => {
  it("reconnaît chaque écran, et prend la semaine pour tout ce qui est inconnu", () => {
    expect(routeDe("")).toBe("semaine");
    expect(routeDe("#/profil")).toBe("profil");
    expect(routeDe("#/horaire")).toBe("horaire");
    expect(routeDe("#/secours/abc")).toBe("secours");
    expect(routeDe("#composants")).toBe("composants");
    expect(routeDe("#/nimporte-quoi")).toBe("semaine");
  });

  it("lit l'identifiant après le nom de l'écran", () => {
    expect(identifiantDe("#/secours/abc")).toBe("abc");
    expect(identifiantDe("#/secours/")).toBeNull();
    expect(identifiantDe("#/secours")).toBeNull();
    expect(identifiantDe("#/semaine")).toBeNull();
  });

  it("le lien de la séance de secours se lit dans les deux sens, même avec des caractères spéciaux", () => {
    const id = "séance/1 2";
    expect(identifiantDe(lienSecours(id))).toBe(id);
    expect(routeDe(lienSecours(id))).toBe("secours");
  });

  it("la séance de secours se range sous l'onglet Semaine, l'horaire sous Profil", () => {
    expect(ongletDe("secours")).toBe("semaine");
    expect(ongletDe("horaire")).toBe("profil");
    expect(ongletDe("sports")).toBe("sports");
  });
});
