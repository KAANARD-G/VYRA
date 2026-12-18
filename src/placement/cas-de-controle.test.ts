/**
 * Cas de contrôle du brief, section 5.8. Les résultats attendus viennent d'une implémentation
 * de référence : si un test échoue, on corrige le code, jamais la valeur attendue.
 */

import { describe, expect, it } from "vitest";

import { CONFIG } from "./config.ts";
import {
  COURSE,
  DIM,
  JEU,
  LUN,
  LUNDI,
  MAR,
  MER,
  MUSCU,
  SAM,
  SPORTS_A,
  VEN,
  entree,
  evenement,
  heures,
  horaireA,
  horaireB,
} from "./horaires-de-test.ts";
import { placeDeLaSemaine } from "./place.ts";
import { replacerSeance } from "./replacer.ts";
import { choisirSemaine } from "./semaine.ts";
import { ajouterJours, instantLocal } from "./temps.ts";
import type { Evenement, SeanceFixe, Sport } from "./types.ts";
import { verifierCreneau } from "./verifier.ts";

/** Une séance, lue comme « jour, début, fin du bloc ». */
function lire(resultat: ReturnType<typeof choisirSemaine>) {
  return resultat.seances.map((s) => ({ sport: s.sportId, numero: s.numero, jour: s.jourIndex, debut: s.debutMinute, fin: s.finMinute }));
}

const hm = heures;

describe("cas 1 : horaire A", () => {
  const e = entree({ evenements: horaireA(), sports: SPORTS_A });

  it("place Course lundi, Muscu mercredi et Natation samedi, coût 0", () => {
    const resultat = choisirSemaine(e);
    expect(lire(resultat)).toEqual([
      { sport: "course", numero: 1, jour: LUN, debut: hm("12:15"), fin: hm("13:40") },
      { sport: "muscu", numero: 1, jour: MER, debut: hm("17:00"), fin: hm("18:40") },
      { sport: "natation", numero: 1, jour: SAM, debut: hm("09:00"), fin: hm("10:25") },
    ]);
    expect(resultat.cout).toBe(0);
    expect(resultat.sansPlace).toEqual([]);
  });

  it("trouve 700 minutes de place pour un besoin de 270", () => {
    const place = placeDeLaSemaine(e);
    expect(place).toMatchObject({ connu: true, placeMinutes: 700, besoinMinutes: 270, revisionsMinutes: 0, etat: "ample" });
  });
});

describe("cas 2 : jeudi", () => {
  it("2a : Muscu jeudi 17:00-18:40 est possible dans l'horaire A", () => {
    const e = entree({ evenements: horaireA(), sports: SPORTS_A });
    expect(verifierCreneau(e, "muscu", ajouterJours(LUNDI, JEU), hm("17:00"))).toEqual({ possible: true, motif: null });
  });

  it("2b : le cours de jeudi passé à 17:00-19:00 rend le même créneau impossible", () => {
    const evenements = [...horaireA().filter((_, i) => i !== 7), evenement(LUNDI, JEU, "17:00", "19:00")];
    const e = entree({ evenements, sports: SPORTS_A });
    const verification = verifierCreneau(e, "muscu", ajouterJours(LUNDI, JEU), hm("17:00"));
    expect(verification.possible).toBe(false);
    expect(verification.motif).toBe("chevauche");
  });

  it("2c : replacer la Muscu dès jeudi propose jeudi 19:15, vendredi 17:00 puis dimanche 17:00", () => {
    const evenements = [...horaireA().filter((_, i) => i !== 7), evenement(LUNDI, JEU, "17:00", "19:00")];
    const fixes: SeanceFixe[] = [
      { sportId: "course", jour: ajouterJours(LUNDI, LUN), debutMinute: hm("12:15"), finMinute: hm("13:40") },
      { sportId: "natation", jour: ajouterJours(LUNDI, SAM), debutMinute: hm("09:00"), finMinute: hm("10:25") },
    ];
    const e = entree({
      evenements,
      sports: SPORTS_A,
      seancesFixes: fixes,
      // « Maintenant » : jeudi matin. Lundi à mercredi sont passés.
      maintenant: instantLocal(ajouterJours(LUNDI, JEU), hm("09:00")),
    });
    const resultat = replacerSeance(e, "muscu");
    expect(resultat.type).toBe("propositions");
    const options = resultat.type === "aucune" ? [] : resultat.options;
    expect(options.map((o) => ({ jour: o.jourIndex, debut: o.debutMinute, cout: o.cout }))).toEqual([
      { jour: JEU, debut: hm("19:15"), cout: 1 },
      { jour: VEN, debut: hm("17:00"), cout: 2 },
      { jour: DIM, debut: hm("17:00"), cout: 2 },
    ]);
  });
});

describe("cas 3 : horaire A avec deux examens", () => {
  const examens: Evenement[] = [evenement(LUNDI, MER, "16:00", "18:00", "examen"), evenement(LUNDI, VEN, "16:15", "18:15", "examen")];
  const e = entree({ evenements: [...horaireA(), ...examens], sports: SPORTS_A });

  it("place Course jeudi, Muscu lundi et Natation samedi, coût 0", () => {
    const resultat = choisirSemaine(e);
    expect(lire(resultat)).toEqual([
      { sport: "course", numero: 1, jour: JEU, debut: hm("12:15"), fin: hm("13:40") },
      { sport: "muscu", numero: 1, jour: LUN, debut: hm("17:00"), fin: hm("18:40") },
      { sport: "natation", numero: 1, jour: SAM, debut: hm("09:00"), fin: hm("10:25") },
    ]);
    expect(resultat.cout).toBe(0);
  });

  it("retire 2 × 180 minutes de révision : 700 - 360 = 340", () => {
    expect(placeDeLaSemaine(e)).toMatchObject({ connu: true, placeMinutes: 340, revisionsMinutes: 360 });
  });
});

/** Tous les jours pris de 07:00 à 21:30, sauf ceux de la liste. */
function joursPris(sauf: readonly number[] = []): Evenement[] {
  return [LUN, MAR, MER, JEU, VEN, SAM, DIM].filter((jour) => !sauf.includes(jour)).map((jour) => evenement(LUNDI, jour, "07:00", "21:30"));
}

describe("cas 4 : tous les jours pris", () => {
  const e = entree({ evenements: joursPris(), sports: SPORTS_A });

  it("ne place rien et signale les trois séances sans place", () => {
    const resultat = choisirSemaine(e);
    expect(resultat.seances).toEqual([]);
    expect(resultat.sansPlace.map((s) => s.sportId)).toEqual(["course", "muscu", "natation"]);
  });

  it("n'a aucune place", () => {
    expect(placeDeLaSemaine(e)).toMatchObject({ connu: true, placeMinutes: 0, etat: "insuffisant" });
  });
});

describe("cas 5 : mercredi et samedi libres", () => {
  it("place Course mercredi 11:00 et Muscu samedi 17:00, la Natation reste sans place", () => {
    const e = entree({ evenements: joursPris([MER, SAM]), sports: SPORTS_A });
    const resultat = choisirSemaine(e);
    expect(lire(resultat)).toEqual([
      { sport: "course", numero: 1, jour: MER, debut: hm("11:00"), fin: hm("12:25") },
      { sport: "muscu", numero: 1, jour: SAM, debut: hm("17:00"), fin: hm("18:40") },
    ]);
    expect(resultat.sansPlace).toEqual([{ sportId: "natation", numero: 1, raison: "pas-assez-de-jours" }]);
  });
});

describe("cas 6 : horaire B, école professionnelle", () => {
  const apresMidiOuSoir = ["apres-midi", "soir"] as const;
  const course: Sport = { ...COURSE, fois: 2, momentsPreferes: apresMidiOuSoir };
  const muscu: Sport = { ...MUSCU, fois: 1, momentsPreferes: apresMidiOuSoir };

  it("place Course lundi 14:15, Course mercredi 14:00 et Muscu samedi 14:00, coût 0", () => {
    const resultat = choisirSemaine(entree({ evenements: horaireB(), sports: [course, muscu] }));
    expect(lire(resultat)).toEqual([
      { sport: "course", numero: 1, jour: LUN, debut: hm("14:15"), fin: hm("15:40") },
      { sport: "course", numero: 2, jour: MER, debut: hm("14:00"), fin: hm("15:25") },
      { sport: "muscu", numero: 1, jour: SAM, debut: hm("14:00"), fin: hm("15:40") },
    ]);
    expect(resultat.cout).toBe(0);
  });
});

describe("pause de midi, avec un cours le lundi de 08:00 à 12:00", () => {
  /** Un sport dont le bloc (sport + trajet et douche de 40 minutes) dure `bloc` minutes. */
  const sportDeBloc = (bloc: number): Sport => ({
    id: "essai",
    nom: "Essai",
    dureeMinutes: bloc - CONFIG.trajetEtDoucheMinutes,
    fois: 1,
    momentsPreferes: [],
    momentsInterdits: [],
  });
  const lundi = ajouterJours(LUNDI, LUN);

  function verifier(debut: string, bloc: number, autreCours?: string) {
    const evenements = [evenement(LUNDI, LUN, "08:00", "12:00"), ...(autreCours === undefined ? [] : [evenement(LUNDI, LUN, autreCours, "16:00")])];
    return verifierCreneau(entree({ evenements, sports: [sportDeBloc(bloc)] }), "essai", lundi, hm(debut));
  }

  it("12:15-13:40 avec un autre cours dès 13:45 : possible", () => {
    expect(verifier("12:15", 85, "13:45")).toEqual({ possible: true, motif: null });
  });

  it("12:00-13:25 avec un autre cours dès 13:45 : impossible, marge de 15 minutes", () => {
    expect(verifier("12:00", 85, "13:45")).toEqual({ possible: false, motif: "marge" });
  });

  it("12:15-13:55 avec un autre cours dès 14:00 : possible, il reste exactement 20 minutes", () => {
    expect(verifier("12:15", 100, "14:00")).toEqual({ possible: true, motif: null });
  });

  it("12:15-14:15 sans autre cours : impossible, il ne reste que 15 minutes", () => {
    expect(verifier("12:15", 120)).toEqual({ possible: false, motif: "pause-de-midi" });
  });
});
