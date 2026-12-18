/** Les bords des règles de la section 5.2, à la minute près. */

import { describe, expect, it } from "vitest";

import { COURSE, LUNDI, entree, evenement, heures } from "./horaires-de-test.ts";
import type { Evenement, Sport } from "./types.ts";
import { verifierCreneau } from "./verifier.ts";

const hm = heures;
/** Bloc de 85 minutes : 45 minutes de sport, 40 de trajet et de douche. Sans moment préféré. */
const sport: Sport = { ...COURSE, momentsPreferes: [] };

function verifier(evenements: Evenement[], debut: string) {
  return verifierCreneau(entree({ evenements, sports: [sport] }), "course", LUNDI, hm(debut));
}

describe("bords des règles", () => {
  it("un événement qui commence juste à la fin du bloc : possible, aucune marge avant le suivant", () => {
    // Bloc 15:00-16:25, événement dès 16:25.
    expect(verifier([evenement(LUNDI, 0, "16:25", "18:00")], "15:00")).toEqual({ possible: true, motif: null });
  });

  it("un événement qui commence 5 minutes avant la fin du bloc : impossible", () => {
    expect(verifier([evenement(LUNDI, 0, "16:20", "18:00")], "15:00")).toEqual({ possible: false, motif: "chevauche" });
  });

  it("un événement qui finit juste au début du bloc : impossible, marge de 15 minutes", () => {
    expect(verifier([evenement(LUNDI, 0, "13:00", "15:00")], "15:00")).toEqual({ possible: false, motif: "marge" });
    expect(verifier([evenement(LUNDI, 0, "13:00", "14:50")], "15:00")).toEqual({ possible: false, motif: "marge" });
  });

  it("un événement qui finit 15 minutes avant le bloc : possible", () => {
    expect(verifier([evenement(LUNDI, 0, "13:00", "14:45")], "15:00")).toEqual({ possible: true, motif: null });
  });

  it("un événement qui finit une minute après le début du bloc : impossible, chevauchement", () => {
    expect(verifier([evenement(LUNDI, 0, "13:00", "15:01")], "15:00")).toEqual({ possible: false, motif: "chevauche" });
  });

  it("la fenêtre du lundi au vendredi va de 07:00 à 21:30, bloc entier compris", () => {
    expect(verifier([], "07:00").possible).toBe(true);
    expect(verifier([], "06:45")).toEqual({ possible: false, motif: "hors-fenetre" });
    expect(verifier([], "20:05").possible).toBe(true); // fin à 21:30
    expect(verifier([], "20:10")).toEqual({ possible: false, motif: "hors-fenetre" });
  });

  it("la fenêtre du samedi commence à 09:00", () => {
    const samedi = "2026-03-07";
    const e = entree({ evenements: [], sports: [sport] });
    expect(verifierCreneau(e, "course", samedi, hm("08:45"))).toEqual({ possible: false, motif: "hors-fenetre" });
    expect(verifierCreneau(e, "course", samedi, hm("09:00")).possible).toBe(true);
  });
});
