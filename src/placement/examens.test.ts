import { describe, expect, it } from "vitest";

import { proposerModeExamens, rythmeDeRetour, seancesGardees } from "./examens.ts";

describe("mode examens (5.7)", () => {
  it("est proposé dès deux examens", () => {
    expect(proposerModeExamens(1, "ample")).toBe(false);
    expect(proposerModeExamens(2, "ample")).toBe(true);
  });

  it("est proposé quand la semaine ne rentre pas, même sans examen", () => {
    expect(proposerModeExamens(0, "insuffisant")).toBe(true);
    expect(proposerModeExamens(0, "juste")).toBe(false);
    expect(proposerModeExamens(0, null)).toBe(false);
  });

  it("garde les premières séances de la liste", () => {
    expect(seancesGardees(["course", "muscu", "natation"], 2)).toEqual(["course", "muscu"]);
    expect(seancesGardees(["course", "muscu"], 0)).toEqual([]);
    expect(seancesGardees(["course"], 3)).toEqual(["course"]);
  });

  it("refuse un minimum hors de 0 à 3", () => {
    expect(() => seancesGardees(["a"], 4)).toThrow(RangeError);
    expect(() => seancesGardees(["a"], -1)).toThrow(RangeError);
    expect(() => seancesGardees(["a"], 1.5)).toThrow(RangeError);
  });

  it("revient au rythme normal en deux semaines", () => {
    expect(rythmeDeRetour(3, 1, 1)).toBe(2);
    expect(rythmeDeRetour(3, 1, 2)).toBe(3);
    expect(rythmeDeRetour(3, 1, 5)).toBe(3);
    expect(rythmeDeRetour(3, 0, 1)).toBe(2);
  });
});
