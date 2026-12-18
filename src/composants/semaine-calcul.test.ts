import { describe, expect, it } from "vitest";

import {
  heuresAffichees,
  minuteSousLeDoigt,
  ordreDeSuperposition,
  plageDessinee,
  plageDesHeures,
  positionDuBloc,
  type BlocSemaine, directionDeGlisse } from "./semaine-calcul.ts";

const bloc = (debutMinute: number, finMinute: number): BlocSemaine => ({
  jourIndex: 0,
  debutMinute,
  finMinute,
  type: "cours",
  titre: "Cours",
});

describe("plageDesHeures", () => {
  it("garde 8 h à 20 h quand tout y tient", () => {
    expect(plageDesHeures([bloc(9 * 60, 11 * 60)])).toEqual({ debut: 8, fin: 20 });
  });

  it("s'agrandit pour un cours tôt le matin, sans couper", () => {
    expect(plageDesHeures([bloc(7 * 60 + 30, 9 * 60)])).toEqual({ debut: 7, fin: 20 });
  });

  it("s'agrandit pour une séance qui finit tard, à l'heure pleine suivante", () => {
    expect(plageDesHeures([bloc(19 * 60, 21 * 60 + 30)])).toEqual({ debut: 8, fin: 22 });
  });

  it("ne dépasse jamais la journée", () => {
    expect(plageDesHeures([bloc(0, 24 * 60)])).toEqual({ debut: 0, fin: 24 });
  });
});

describe("positionDuBloc", () => {
  const plage = { debut: 8, fin: 20 };

  it("place un bloc en haut de la grille", () => {
    const p = positionDuBloc(bloc(8 * 60, 9 * 60), plage);
    expect(p.hautPourcent).toBeCloseTo(0);
    expect(p.hauteurPourcent).toBeCloseTo(100 / 12);
  });

  it("place midi au milieu", () => {
    expect(positionDuBloc(bloc(14 * 60, 15 * 60), plage).hautPourcent).toBeCloseTo(50);
  });

  it("coupe ce qui sort de la plage plutôt que de déborder", () => {
    const p = positionDuBloc(bloc(7 * 60, 9 * 60), plage);
    expect(p.hautPourcent).toBe(0);
    expect(p.hauteurPourcent).toBeCloseTo(100 / 12);
  });
});

describe("heuresAffichees", () => {
  it("écrit la première heure, midi et 18 h", () => {
    expect(heuresAffichees({ debut: 8, fin: 20 })).toEqual([8, 12, 18]);
  });

  it("n'écrit pas deux fois la même heure", () => {
    expect(heuresAffichees({ debut: 12, fin: 20 })).toEqual([12, 18]);
  });

  it("n'écrit pas une heure hors de la plage", () => {
    expect(heuresAffichees({ debut: 7, fin: 16 })).toEqual([7, 12]);
  });
});

describe("ordreDeSuperposition", () => {
  it("dessine l'examen au-dessus des cours et du sport", () => {
    expect(ordreDeSuperposition("examen")).toBeGreaterThan(ordreDeSuperposition("cours"));
    expect(ordreDeSuperposition("examen")).toBeGreaterThan(ordreDeSuperposition("sport"));
  });
});

describe("minuteSousLeDoigt et plageDessinee", () => {
  const plage = { debut: 8, fin: 20 };

  it("arrondit au quart d'heure et reste dans la grille", () => {
    expect(minuteSousLeDoigt(0, plage)).toBe(8 * 60);
    expect(minuteSousLeDoigt(0.5, plage)).toBe(14 * 60);
    expect(minuteSousLeDoigt(1, plage)).toBe(20 * 60);
    expect(minuteSousLeDoigt(-3, plage)).toBe(8 * 60);
    expect(minuteSousLeDoigt(9, plage)).toBe(20 * 60);
    expect(minuteSousLeDoigt(0.51, plage) % 15).toBe(0);
  });

  it("une plage tirée vers le haut vaut la même que vers le bas", () => {
    expect(plageDessinee(600, 720, plage, 90)).toEqual({ debutMinute: 600, finMinute: 720 });
    expect(plageDessinee(720, 600, plage, 90)).toEqual({ debutMinute: 600, finMinute: 720 });
  });

  it("un simple toucher donne la durée par défaut", () => {
    expect(plageDessinee(600, 600, plage, 90)).toEqual({ debutMinute: 600, finMinute: 690 });
  });

  it("un toucher en bas de la grille remonte pour que le bloc tienne", () => {
    expect(plageDessinee(19 * 60 + 45, 19 * 60 + 45, plage, 90)).toEqual({ debutMinute: 18 * 60 + 30, finMinute: 20 * 60 });
  });
});

describe("directionDeGlisse", () => {
  it("un glissement franc vers la gauche montre la semaine suivante", () => {
    expect(directionDeGlisse(-120, 10, 60)).toBe(1);
  });

  it("un glissement franc vers la droite montre la semaine précédente", () => {
    expect(directionDeGlisse(120, -10, 60)).toBe(-1);
  });

  it("un geste trop court ne change rien", () => {
    expect(directionDeGlisse(-40, 0, 60)).toBe(0);
  });

  it("un geste plutôt vertical reste un défilement", () => {
    expect(directionDeGlisse(-100, 80, 60)).toBe(0);
    expect(directionDeGlisse(100, -200, 60)).toBe(0);
  });
});
