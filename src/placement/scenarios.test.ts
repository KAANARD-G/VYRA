/**
 * Cas demandés par le brief en plus de la section 5.8 : changement d'heure, événement après
 * minuit, événements qui se chevauchent, jour férié, semaine sur deux années, séance déjà acceptée,
 * moment interdit, « maintenant » jeudi 16:50.
 */

import { describe, expect, it } from "vitest";

import { construireContexte } from "./contexte.ts";
import {
  COURSE,
  DIM,
  JEU,
  LUN,
  LUNDI,
  MAR,
  MER,
  MUSCU,
  NATATION,
  SAM,
  SPORTS_A,
  entree,
  evenement,
  evenementDeNuit,
  heures,
  horaireA,
} from "./horaires-de-test.ts";
import { placeDeLaSemaine } from "./place.ts";
import { replacerSeance } from "./replacer.ts";
import { choisirSemaine } from "./semaine.ts";
import { ajouterJours, instantLocal } from "./temps.ts";
import type { Sport } from "./types.ts";
import { verifierCreneau } from "./verifier.ts";

const hm = heures;

function resume(lundi: string) {
  const resultat = choisirSemaine(entree({ lundi, evenements: horaireA(lundi), sports: SPORTS_A }));
  return resultat.seances.map((s) => ({ sport: s.sportId, jour: s.jour, debut: s.debutMinute }));
}

describe("passage à l'heure d'été et d'hiver", () => {
  it("la semaine du passage à l'heure d'été donne le même plan que le cas 1", () => {
    expect(resume("2027-03-22")).toEqual([
      { sport: "course", jour: "2027-03-22", debut: hm("12:15") },
      { sport: "muscu", jour: "2027-03-24", debut: hm("17:00") },
      { sport: "natation", jour: "2027-03-27", debut: hm("09:00") },
    ]);
  });

  it("la semaine du passage à l'heure d'hiver donne le même plan que le cas 1", () => {
    expect(resume("2026-10-19")).toEqual([
      { sport: "course", jour: "2026-10-19", debut: hm("12:15") },
      { sport: "muscu", jour: "2026-10-21", debut: hm("17:00") },
      { sport: "natation", jour: "2026-10-24", debut: hm("09:00") },
    ]);
  });

  it("trouve 700 minutes de place la semaine du changement d'heure, comme les autres semaines", () => {
    for (const lundi of ["2027-03-22", "2026-10-19"]) {
      const place = placeDeLaSemaine(entree({ lundi, evenements: horaireA(lundi), sports: SPORTS_A }));
      expect(place).toMatchObject({ connu: true, placeMinutes: 700 });
    }
  });

  it("un événement qui traverse le saut d'heure bloque jusqu'à son heure de fin affichée", () => {
    const lundi = "2027-03-22";
    // Samedi 23:00 à dimanche 10:00 (heure locale). Le dimanche, l'horloge saute de 02:00 à 03:00.
    const nuit = evenementDeNuit(lundi, SAM, "23:00", "10:00");
    const e = entree({ lundi, evenements: [nuit], sports: [NATATION] });
    const dimanche = ajouterJours(lundi, DIM);
    expect(verifierCreneau(e, "natation", dimanche, hm("10:00"))).toEqual({ possible: false, motif: "marge" });
    expect(verifierCreneau(e, "natation", dimanche, hm("10:15"))).toEqual({ possible: true, motif: null });
  });
});

describe("événement après minuit", () => {
  const nuit = evenementDeNuit(LUNDI, LUN, "22:00", "06:50", "perso");

  it("est coupé par jour : une heure le lundi, six heures cinquante le mardi", () => {
    const contexte = construireContexte(entree({ evenements: [nuit], sports: SPORTS_A }));
    expect(contexte.occupe).toEqual([{ debut: 22 * 60, fin: 24 * 60 + 6 * 60 + 50 }]);
  });

  it("bloque le mardi matin jusqu'à 07:05 avec la marge de 15 minutes", () => {
    const e = entree({ evenements: [nuit], sports: [NATATION] });
    const mardi = ajouterJours(LUNDI, MAR);
    expect(verifierCreneau(e, "natation", mardi, hm("07:00"))).toEqual({ possible: false, motif: "marge" });
    expect(verifierCreneau(e, "natation", mardi, hm("07:05"))).toEqual({ possible: true, motif: null });
  });

  it("compte les heures de cours dans chaque jour touché", () => {
    const cours = evenementDeNuit(LUNDI, LUN, "20:00", "01:00", "cours");
    const contexte = construireContexte(entree({ evenements: [cours], sports: SPORTS_A }));
    expect(contexte.chargeParJour.slice(0, 2)).toEqual([240, 60]);
  });

  it("un événement de la veille de la semaine bloque le lundi matin", () => {
    const veille = evenementDeNuit(LUNDI, -1, "22:00", "06:50", "perso");
    const e = entree({ evenements: [veille], sports: [NATATION] });
    expect(verifierCreneau(e, "natation", LUNDI, hm("07:00"))).toEqual({ possible: false, motif: "marge" });
    expect(verifierCreneau(e, "natation", LUNDI, hm("07:05"))).toEqual({ possible: true, motif: null });
  });
});

describe("événements qui se chevauchent", () => {
  it("comptent une seule fois dans la charge du jour", () => {
    const evenements = [evenement(LUNDI, LUN, "08:00", "12:00"), evenement(LUNDI, LUN, "10:00", "14:00")];
    const contexte = construireContexte(entree({ evenements, sports: SPORTS_A }));
    expect(contexte.chargeParJour[0]).toBe(360);
    expect(contexte.occupe).toEqual([{ debut: 480, fin: 840 }]);
  });

  it("bloquent ensemble : le créneau doit attendre la fin du dernier", () => {
    const evenements = [evenement(LUNDI, LUN, "08:00", "12:00"), evenement(LUNDI, LUN, "10:00", "14:00")];
    const e = entree({ evenements, sports: [COURSE] });
    expect(verifierCreneau(e, "course", LUNDI, hm("14:00")).motif).toBe("marge");
    expect(verifierCreneau(e, "course", LUNDI, hm("14:15")).possible).toBe(true);
  });

  it("un événement vide ou à l'envers est ignoré", () => {
    const vide = evenement(LUNDI, LUN, "09:00", "09:00");
    const aLEnvers = evenement(LUNDI, LUN, "12:00", "10:00");
    const contexte = construireContexte(entree({ evenements: [vide, aLEnvers], sports: SPORTS_A }));
    expect(contexte.occupe).toEqual([]);
  });
});

describe("jour férié", () => {
  it("un jour férié prend la fenêtre du week-end : rien avant 09:00", () => {
    const mercredi = ajouterJours(LUNDI, MER);
    const normal = entree({ evenements: [], sports: [NATATION] });
    const ferie = entree({ evenements: [], sports: [NATATION], joursFeries: [mercredi] });
    expect(verifierCreneau(normal, "natation", mercredi, hm("07:00")).possible).toBe(true);
    expect(verifierCreneau(ferie, "natation", mercredi, hm("07:00"))).toEqual({ possible: false, motif: "hors-fenetre" });
    expect(verifierCreneau(ferie, "natation", mercredi, hm("09:00")).possible).toBe(true);
  });

  it("on peut y placer du sport", () => {
    const lundi = ajouterJours(LUNDI, LUN);
    const e = entree({ evenements: [], sports: [{ ...COURSE, momentsPreferes: [] }], joursFeries: [lundi] });
    expect(choisirSemaine(e).seances[0]).toMatchObject({ jourIndex: LUN, debutMinute: hm("09:00") });
  });
});

describe("semaine à cheval sur deux années", () => {
  it("garde les bons jours, du 28 décembre au 3 janvier", () => {
    expect(resume("2026-12-28")).toEqual([
      { sport: "course", jour: "2026-12-28", debut: hm("12:15") },
      { sport: "muscu", jour: "2026-12-30", debut: hm("17:00") },
      { sport: "natation", jour: "2027-01-02", debut: hm("09:00") },
    ]);
  });
});

describe("séance déjà acceptée", () => {
  const course2: Sport = { ...COURSE, fois: 2 };
  const fixe = { sportId: "course", jour: ajouterJours(LUNDI, LUN), debutMinute: hm("12:15"), finMinute: hm("13:40") };

  it("ne bouge pas : seule la séance qui manque est placée, un autre jour", () => {
    const resultat = choisirSemaine(entree({ evenements: horaireA(), sports: [course2], seancesFixes: [fixe] }));
    expect(resultat.seances).toHaveLength(1);
    expect(resultat.seances[0]).toMatchObject({ sportId: "course", numero: 2, jourIndex: JEU, debutMinute: hm("12:15") });
    expect(resultat.sansPlace).toEqual([]);
  });

  it("garde son jour : aucune nouvelle séance n'y est placée", () => {
    const resultat = choisirSemaine(entree({ evenements: horaireA(), sports: SPORTS_A, seancesFixes: [{ ...fixe, sportId: "muscu" }] }));
    expect(resultat.seances.map((s) => s.jourIndex)).not.toContain(LUN);
    expect(resultat.seances.map((s) => s.sportId)).toEqual(["course", "natation"]);
  });

  it("compte les paires de jours avec une séance fixe", () => {
    const resultat = choisirSemaine(entree({ evenements: [], sports: [{ ...MUSCU, momentsPreferes: [] }], seancesFixes: [{ ...fixe, sportId: "autre" }] }));
    // Le lundi est pris : le mardi coûterait une paire, le mercredi non.
    expect(resultat.seances[0]).toMatchObject({ jourIndex: MER });
    expect(resultat.cout).toBe(0);
  });
});

describe("moment interdit", () => {
  const natationSansMatin: Sport = { ...NATATION, momentsPreferes: ["matin", "soir"], momentsInterdits: ["matin"] };

  it("rend le créneau impossible", () => {
    const e = entree({ evenements: [], sports: [natationSansMatin] });
    expect(verifierCreneau(e, "natation", ajouterJours(LUNDI, SAM), hm("09:00"))).toEqual({ possible: false, motif: "moment-interdit" });
  });

  it("n'est jamais choisi, même quand il serait préféré", () => {
    const resultat = choisirSemaine(entree({ evenements: [], sports: [natationSansMatin] }));
    expect(resultat.seances[0]?.moment).toBe("soir");
  });
});

describe("maintenant est jeudi 16:50", () => {
  const maintenant = instantLocal(ajouterJours(LUNDI, JEU), hm("16:50"));
  const e = entree({ evenements: horaireA(), sports: [MUSCU], maintenant });
  const jeudi = ajouterJours(LUNDI, JEU);

  it("refuse un créneau qui commence moins de 30 minutes plus tard", () => {
    expect(verifierCreneau(e, "muscu", jeudi, hm("17:15"))).toEqual({ possible: false, motif: "passe" });
    expect(verifierCreneau(e, "muscu", jeudi, hm("17:20")).possible).toBe(true);
  });

  it("refuse tout ce qui est passé", () => {
    expect(verifierCreneau(e, "muscu", ajouterJours(LUNDI, MER), hm("17:00"))).toEqual({ possible: false, motif: "passe" });
  });

  it("propose jeudi 17:30 en premier, la première étape de 15 minutes après 17:20", () => {
    const resultat = replacerSeance(e, "muscu");
    expect(resultat.type).toBe("propositions");
    expect(resultat.type === "propositions" ? resultat.options[0] : undefined).toMatchObject({ jourIndex: JEU, debutMinute: hm("17:30"), cout: 0 });
  });
});

describe("séance de secours (5.6)", () => {
  const jours = [LUN, MAR, MER, 3, 4, SAM, DIM];

  it("propose un bloc de 30 minutes quand aucun créneau ordinaire n'existe", () => {
    // Tout est pris, sauf un trou de 19:00 à 19:45 le samedi.
    const evenements = jours.flatMap((jour) =>
      jour === SAM
        ? [evenement(LUNDI, jour, "09:00", "19:00"), evenement(LUNDI, jour, "19:45", "21:30")]
        : [evenement(LUNDI, jour, "07:00", "21:30")],
    );
    const resultat = replacerSeance(entree({ evenements, sports: [MUSCU] }), "muscu");
    expect(resultat.type).toBe("secours");
    const option = resultat.type === "secours" ? resultat.options[0] : undefined;
    expect(option).toMatchObject({ jourIndex: SAM, debutMinute: hm("19:15"), finMinute: hm("19:45") });
  });

  it("dit qu'il n'y a pas de place quand même le bloc de secours ne tient pas", () => {
    const evenements = jours.map((jour) => evenement(LUNDI, jour, "07:00", "21:30"));
    expect(replacerSeance(entree({ evenements, sports: [MUSCU] }), "muscu")).toEqual({ type: "aucune" });
  });
});

describe("horaire inconnu et entrées fausses", () => {
  it("une semaine sans horaire connu n'a pas de valeur de place", () => {
    expect(placeDeLaSemaine({ ...entree({ evenements: [], sports: SPORTS_A }), horaireConnu: false })).toEqual({ connu: false });
  });

  it("refuse un premier jour qui n'est pas un lundi", () => {
    expect(() => choisirSemaine(entree({ lundi: "2026-03-03", evenements: [], sports: SPORTS_A }))).toThrow(RangeError);
  });

  it("refuse un sport inconnu pour un replacement", () => {
    expect(() => replacerSeance(entree({ evenements: [], sports: SPORTS_A }), "yoga")).toThrow(RangeError);
  });

  it("le trajet et la douche d'un sport remplacent le réglage général", () => {
    const sansTrajet: Sport = { ...COURSE, trajetEtDoucheMinutes: 0 };
    const resultat = choisirSemaine(entree({ evenements: [], sports: [sansTrajet] }));
    const seance = resultat.seances[0];
    expect(seance === undefined ? 0 : seance.finMinute - seance.debutMinute).toBe(45);
  });

  it("les réglages de la personne remplacent ceux du brief", () => {
    const e = entree({ evenements: [], sports: [NATATION], reglages: { fenetreSemaine: { debut: hm("06:00"), fin: hm("21:30") } } });
    expect(verifierCreneau(e, "natation", LUNDI, hm("06:00")).possible).toBe(true);
  });
});
