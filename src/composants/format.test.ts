import { describe, expect, it } from "vitest";

import { formaterDuree, formaterHeure } from "./format.ts";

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
