/** Section 5.3 : le coût d'un créneau, un cas par ligne du tableau. Les coûts sont en soixantièmes. */

import { describe, expect, it } from "vitest";

import { construireContexte } from "./contexte.ts";
import { coutDuCreneau } from "./creneaux.ts";
import { LUN, LUNDI, MAR, MUSCU, entree, evenement, heures } from "./horaires-de-test.ts";
import type { Evenement, Sport } from "./types.ts";

const hm = heures;
const UNITE = 60;

function cout(evenements: Evenement[], sport: Sport, jour: number, debut: string): number {
  const contexte = construireContexte(entree({ evenements, sports: [sport] }));
  return coutDuCreneau(contexte, sport, jour, hm(debut));
}

const soir: Sport = { ...MUSCU, momentsPreferes: ["soir"] };

describe("coût d'un créneau", () => {
  it("un créneau dans un moment préféré, un jour calme, coûte 0", () => {
    expect(cout([], soir, LUN, "17:00")).toBe(0);
  });

  it("un moment non préféré coûte +3", () => {
    expect(cout([], soir, LUN, "12:00")).toBe(3 * UNITE);
  });

  it("un sport sans moment préféré n'a pas de coût de moment", () => {
    expect(cout([], { ...MUSCU, momentsPreferes: [] }, LUN, "12:00")).toBe(0);
  });

  it("plus de 6 h de cours : +1 par heure, au prorata", () => {
    const evenements = [evenement(LUNDI, LUN, "08:00", "12:00"), evenement(LUNDI, LUN, "13:00", "16:15")];
    // 4 h + 3 h 15 = 7 h 15, soit 1 h 15 au-dessus de 6 h : +1,25.
    expect(cout(evenements, soir, LUN, "17:00")).toBe(75);
  });

  it("exactement 6 h de cours ne coûte rien", () => {
    const evenements = [evenement(LUNDI, LUN, "08:00", "12:00"), evenement(LUNDI, LUN, "14:00", "16:00")];
    expect(cout(evenements, soir, LUN, "17:00")).toBe(0);
  });

  it("compte aussi les examens et le travail dans les heures", () => {
    const evenements = [
      evenement(LUNDI, LUN, "08:00", "12:00"),
      evenement(LUNDI, LUN, "13:00", "15:00", "travail"),
      evenement(LUNDI, LUN, "15:00", "16:00", "examen"),
    ];
    // 4 h + 2 h + 1 h = 7 h, +1 par heure au-dessus de 6 h, plus +4 pour l'examen le même jour.
    expect(cout(evenements, soir, LUN, "17:00")).toBe(UNITE + 4 * UNITE);
  });

  it("ne compte pas les événements perso dans les heures, mais ils bloquent leur créneau", () => {
    const evenements = [evenement(LUNDI, LUN, "08:00", "20:00", "perso")];
    expect(cout(evenements, soir, LUN, "20:15")).toBe(0 + UNITE);
  });

  it("un examen le même jour coûte +4", () => {
    expect(cout([evenement(LUNDI, MAR, "09:00", "11:00", "examen")], soir, MAR, "17:00")).toBe(4 * UNITE + 0);
  });

  it("un examen le lendemain coûte +2 si le bloc commence dès 17:00", () => {
    const examenDemain = [evenement(LUNDI, MAR, "09:00", "11:00", "examen")];
    expect(cout(examenDemain, soir, LUN, "17:00")).toBe(2 * UNITE);
    expect(cout(examenDemain, { ...soir, momentsPreferes: [] }, LUN, "16:45")).toBe(0);
  });

  it("un bloc qui commence dès 19:00 coûte +1", () => {
    expect(cout([], soir, LUN, "18:45")).toBe(0);
    expect(cout([], soir, LUN, "19:00")).toBe(UNITE);
  });

  it("les coûts s'additionnent : examen demain, soir tardif et moment non préféré", () => {
    const examenDemain = [evenement(LUNDI, MAR, "09:00", "11:00", "examen")];
    expect(cout(examenDemain, { ...soir, momentsPreferes: ["matin"] }, LUN, "19:30")).toBe((3 + 2 + 1) * UNITE);
  });
});
