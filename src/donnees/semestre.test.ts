import { describe, expect, it } from "vitest";

import { instantLocal } from "../placement/index.ts";
import { allegementDe, allegerSemaines, minimumsProposes, remettreAuRythmeNormal, seancesVisees, sportsPourLaSemaine } from "./allegements.ts";
import { evenementsExemple, sportsExemple } from "./exemple.ts";
import { vueDeLaSemaine } from "./semaine-vue.ts";
import { bilanDuDimanche, noterLeBilan, numeroDeSemaine, SEMAINES_MAX, vueDuSemestre } from "./semestre.ts";
import { donneesVides, type DonneesProfil, type EvenementStocke, type SeanceStockee } from "./types.ts";
import { verifierDonnees } from "./valider.ts";

// Lundi 15 mars 2027, 08:00.
const LUNDI = "2027-03-15";
const MAINTENANT = instantLocal(LUNDI, 8 * 60);

function examen(id: string, date: string): EvenementStocke {
  return {
    id,
    type: "examen",
    titre: `Examen ${id}`,
    repetition: "aucune",
    jourIndex: 0,
    date,
    debutMinute: 16 * 60,
    finMinute: 18 * 60,
    depuis: null,
    jusquau: null,
    exceptions: [],
    source: "saisie",
    idOrigine: null,
  };
}

/** L'horaire d'exemple jusqu'au 25 avril, avec deux examens la semaine du 12 avril. */
function avecExamens(): DonneesProfil {
  const cours = evenementsExemple().map((e) => ({ ...e, jusquau: "2027-04-25" }));
  return { ...donneesVides(), evenements: [...cours, examen("a", "2027-04-14"), examen("b", "2027-04-16")], sports: sportsExemple() };
}

function premierCours(): EvenementStocke {
  const cours = evenementsExemple()[0];
  if (cours === undefined) throw new Error("L'horaire d'exemple est vide.");
  return cours;
}

function seance(id: string, jour: string, etat: SeanceStockee["etat"]): SeanceStockee {
  return { id, sportId: "exemple-course", numero: 1, jour, debutMinute: 12 * 60 + 15, finMinute: 13 * 60 + 40, etat, deplaceDepuis: null };
}

describe("numéro de semaine", () => {
  it("suit la norme ISO, y compris autour du nouvel an", () => {
    expect(numeroDeSemaine("2027-03-15")).toBe("11");
    expect(numeroDeSemaine("2027-01-04")).toBe("1");
    expect(numeroDeSemaine("2026-12-28")).toBe("53");
    expect(numeroDeSemaine("2024-12-30")).toBe("1");
  });
});

describe("la vue du semestre", () => {
  it("sans horaire, ou sans sport, il n'y a rien à calculer", () => {
    expect(vueDuSemestre(donneesVides(), MAINTENANT).etat).toBe("sans-horaire");
    expect(vueDuSemestre({ ...donneesVides(), evenements: evenementsExemple() }, MAINTENANT).etat).toBe("sans-sport");
  });

  it("une semaine normale a 700 minutes de place, une semaine à deux examens 340", () => {
    const vue = vueDuSemestre(avecExamens(), MAINTENANT);
    expect(vue.besoinMinutes).toBe(270);
    expect(vue.semaines.map((s) => s.placeMinutes)).toEqual([700, 700, 700, 700, 340, 700]);
    expect(vue.semaines.map((s) => s.numero)).toEqual(["11", "12", "13", "14", "15", "16"]);
    expect(vue.indexCourant).toBe(0);
  });

  it("deux examens proposent le mode examens, même si la place suffit", () => {
    const vue = vueDuSemestre(avecExamens(), MAINTENANT);
    const semaine = vue.semaines[4];
    expect(semaine?.etat).toBe("ample");
    expect(semaine?.nombreExamens).toBe(2);
    expect(semaine?.modeExamensPropose).toBe(true);
    expect(vue.aAlleger).toEqual(["2027-04-12"]);
    expect(vue.semaines.filter((s) => s.modeExamensPropose)).toHaveLength(1);
    expect(vue.etat).toBe("des-semaines-serrees");
  });

  it("un seul examen et assez de place : rien n'est proposé", () => {
    const donnees = { ...avecExamens(), evenements: avecExamens().evenements.filter((e) => e.id !== "b") };
    const vue = vueDuSemestre(donnees, MAINTENANT);
    expect(vue.aAlleger).toEqual([]);
    expect(vue.etat).toBe("aucune-semaine-serree");
    expect(vue.examens.map((e) => e.jour)).toEqual(["2027-04-14"]);
  });

  it("les examens sont listés dans l'ordre, avec leur jour", () => {
    const vue = vueDuSemestre(avecExamens(), MAINTENANT);
    expect(vue.examens.map((e) => [e.titre, e.jour, e.debutMinute])).toEqual([
      ["Examen a", "2027-04-14", 960],
      ["Examen b", "2027-04-16", 960],
    ]);
  });

  it("une semaine qui ne rentre pas est serrée et propose le mode examens", () => {
    const toutLeTemps = ["lun", "mar", "mer", "jeu", "ven"].map((j, jourIndex) => ({
      ...premierCours(),
      id: `plein-${j}`,
      jourIndex,
      debutMinute: 6 * 60,
      finMinute: 22 * 60,
      jusquau: "2027-03-28",
    }));
    const donnees = { ...donneesVides(), evenements: toutLeTemps, sports: sportsExemple() };
    const vue = vueDuSemestre(donnees, MAINTENANT);
    expect(vue.semaines[0]?.etat).toBe("insuffisant");
    expect(vue.semaines[0]?.serree).toBe(true);
    expect(vue.semaines[0]?.modeExamensPropose).toBe(true);
    expect(vue.aAlleger).toEqual(["2027-03-15", "2027-03-22"]);
  });

  it("une semaine sans événement n'a pas de valeur : la trace s'arrête", () => {
    const unique = (id: string, date: string): EvenementStocke => ({ ...examen(id, date), type: "cours", titre: id });
    const donnees = { ...donneesVides(), evenements: [unique("a", "2027-03-16"), unique("b", "2027-03-30")], sports: sportsExemple() };
    const vue = vueDuSemestre(donnees, MAINTENANT);
    expect(vue.semaines).toHaveLength(3);
    expect(vue.semaines.map((s) => s.connue)).toEqual([true, false, true]);
    expect(vue.semaines[1]?.placeMinutes).toBeNull();
    expect(vue.semaines[1]?.etat).toBeNull();
  });

  it("une semaine de vacances n'a pas de valeur et ne propose rien", () => {
    const donnees = { ...avecExamens(), vacances: [{ debut: "2027-04-12", fin: "2027-04-18" }] };
    const vue = vueDuSemestre(donnees, MAINTENANT);
    expect(vue.semaines[4]?.vacances).toBe(true);
    expect(vue.semaines[4]?.placeMinutes).toBeNull();
    expect(vue.semaines[4]?.modeExamensPropose).toBe(false);
    expect(vue.aAlleger).toEqual([]);
  });

  it("les séances déjà acceptées ne retirent pas de place", () => {
    const base = avecExamens();
    const avec = { ...base, seances: [seance("s1", "2027-03-15", "acceptee"), seance("s2", "2027-03-17", "faite")] };
    expect(vueDuSemestre(avec, MAINTENANT).semaines.map((s) => s.placeMinutes)).toEqual(
      vueDuSemestre(base, MAINTENANT).semaines.map((s) => s.placeMinutes),
    );
  });

  it("on ne regarde pas plus de vingt semaines en avant", () => {
    const sansFin = evenementsExemple().map((e) => ({ ...e, jusquau: null }));
    const vue = vueDuSemestre({ ...donneesVides(), evenements: sansFin, sports: sportsExemple() }, MAINTENANT);
    expect(vue.semaines).toHaveLength(SEMAINES_MAX);
  });

  it("le calcul reste rapide sur vingt semaines", () => {
    const sansFin = evenementsExemple().map((e) => ({ ...e, jusquau: null }));
    const donnees = { ...donneesVides(), evenements: sansFin, sports: sportsExemple() };
    const debut = performance.now();
    vueDuSemestre(donnees, MAINTENANT);
    expect(performance.now() - debut).toBeLessThan(500);
  });
});

describe("les semaines allégées", () => {
  const donnees = (): DonneesProfil => allegerSemaines(avecExamens(), ["2027-04-12"], 1);

  it("garde les premières séances de la liste, dans l'ordre de priorité", () => {
    const deux = allegerSemaines(avecExamens(), ["2027-04-12"], 2);
    expect(sportsPourLaSemaine(deux, "2027-04-12").map((s) => s.nom)).toEqual(["Course", "Muscu"]);
    expect(sportsPourLaSemaine(donnees(), "2027-04-12").map((s) => s.nom)).toEqual(["Course"]);
    expect(sportsPourLaSemaine(allegerSemaines(avecExamens(), ["2027-04-12"], 0), "2027-04-12")).toEqual([]);
  });

  it("un sport qui revient deux fois garde d'abord ses deux séances", () => {
    const base = avecExamens();
    const double = { ...base, sports: base.sports.map((s, i) => (i === 0 ? { ...s, fois: 2 } : s)) };
    const gardees = sportsPourLaSemaine(allegerSemaines(double, ["2027-04-12"], 2), "2027-04-12");
    expect(gardees.map((s) => [s.nom, s.fois])).toEqual([["Course", 2]]);
  });

  it("la semaine suivante reprend à mi-chemin, la deuxième au rythme normal", () => {
    const d = donnees();
    expect(seancesVisees(d, "2027-04-05")).toBe(3);
    expect(seancesVisees(d, "2027-04-12")).toBe(1);
    expect(seancesVisees(d, "2027-04-19")).toBe(2);
    expect(seancesVisees(d, "2027-04-26")).toBe(3);
  });

  it("le minimum est un entier de 0 à 3", () => {
    for (const mauvais of [-1, 4, 1.5, Number.NaN]) {
      expect(() => allegerSemaines(avecExamens(), ["2027-04-12"], mauvais)).toThrow(RangeError);
    }
  });

  it("un nouveau choix remplace l'ancien, et remettre le rythme normal l'enlève", () => {
    const deux = allegerSemaines(donnees(), ["2027-04-12", "2027-04-05"], 2);
    expect(deux.allegements).toEqual([
      { lundi: "2027-04-05", minimum: 2 },
      { lundi: "2027-04-12", minimum: 2 },
    ]);
    expect(allegementDe(remettreAuRythmeNormal(deux, ["2027-04-12"]), "2027-04-12")).toBeUndefined();
    expect(remettreAuRythmeNormal(deux, ["2027-04-05", "2027-04-12"]).allegements).toEqual([]);
  });

  it("le choix des minimums va de 0 au rythme normal, trois au plus", () => {
    expect(minimumsProposes(avecExamens())).toEqual([0, 1, 2, 3]);
    expect(minimumsProposes({ ...avecExamens(), sports: sportsExemple().slice(0, 2) })).toEqual([0, 1, 2]);
  });

  it("la semaine propose moins de séances, et le dit", () => {
    const d = donnees();
    const maintenant = instantLocal("2027-04-12", 8 * 60);
    const allegee = vueDeLaSemaine(d, "2027-04-12", maintenant);
    expect(allegee.nombreProposees).toBe(1);
    expect(allegee.seancesVisees).toBe(1);
    expect(allegee.notes).toContain("allegee");
    const reprise = vueDeLaSemaine(d, "2027-04-19", maintenant);
    expect(reprise.nombreProposees).toBe(2);
    expect(reprise.notes).toContain("reprise");
    expect(vueDeLaSemaine(d, "2027-04-26", maintenant).notes).not.toContain("reprise");
  });

  it("la trace garde le besoin normal pour une semaine allégée", () => {
    const vue = vueDuSemestre(donnees(), MAINTENANT);
    expect(vue.besoinMinutes).toBe(270);
    expect(vue.semaines[4]?.allegee).toBe(1);
    expect(vue.semaines[5]?.retourEnDouceur).toBe(true);
    expect(vue.aAlleger).toEqual([]);
  });
});

describe("le bilan du dimanche", () => {
  const dimanche = "2027-03-21";
  const soir = instantLocal(dimanche, 18 * 60);
  const avecSeances = (): DonneesProfil => ({
    ...avecExamens(),
    seances: [seance("s1", "2027-03-15", "faite"), seance("s2", "2027-03-17", "faite"), seance("s3", "2027-03-19", "acceptee")],
  });

  it("dit combien de séances sur combien, le dimanche seulement", () => {
    expect(bilanDuDimanche(avecSeances(), soir)).toEqual({ dimanche, faites: 2, prevues: 3 });
    expect(bilanDuDimanche(avecSeances(), instantLocal("2027-03-20", 18 * 60))).toBeNull();
    expect(bilanDuDimanche(avecSeances(), instantLocal("2027-03-22", 8 * 60))).toBeNull();
  });

  it("une séance sautée compte comme prévue, sans reproche", () => {
    const d = { ...avecExamens(), seances: [seance("s1", "2027-03-15", "sautee"), seance("s2", "2027-03-17", "faite")] };
    expect(bilanDuDimanche(d, soir)).toEqual({ dimanche, faites: 1, prevues: 2 });
  });

  it("rien à dire sans séance, ni quand il a déjà été vu", () => {
    expect(bilanDuDimanche(avecExamens(), soir)).toBeNull();
    expect(bilanDuDimanche({ ...avecSeances(), bilanVuLe: dimanche }, soir)).toBeNull();
  });

  it("« On garde » note le bilan sans rien changer d'autre", () => {
    const bilan = bilanDuDimanche(avecSeances(), soir);
    if (bilan === null) throw new Error("Le bilan devrait être proposé.");
    const apres = noterLeBilan(avecSeances(), bilan, false);
    expect(apres.bilanVuLe).toBe(dimanche);
    expect(apres.allegements).toBeUndefined();
    expect(bilanDuDimanche(apres, soir)).toBeNull();
  });

  it("« Alléger la semaine prochaine » garde une séance de moins", () => {
    const bilan = bilanDuDimanche(avecSeances(), soir);
    if (bilan === null) throw new Error("Le bilan devrait être proposé.");
    const apres = noterLeBilan(avecSeances(), bilan, true);
    expect(apres.allegements).toEqual([{ lundi: "2027-03-22", minimum: 2 }]);
    expect(seancesVisees(apres, "2027-03-22")).toBe(2);
  });
});

describe("l'enregistrement et l'export", () => {
  it("les semaines allégées et le bilan vu survivent à un export", () => {
    const d = { ...allegerSemaines(avecExamens(), ["2027-04-12"], 1), bilanVuLe: "2027-03-21" };
    const relu = verifierDonnees(JSON.parse(JSON.stringify(d)));
    expect(relu.allegements).toEqual([{ lundi: "2027-04-12", minimum: 1 }]);
    expect(relu.bilanVuLe).toBe("2027-03-21");
  });

  it("un profil sans ces champs reste valide, et ne les invente pas", () => {
    const relu = verifierDonnees(JSON.parse(JSON.stringify(avecExamens())));
    expect(relu.allegements).toBeUndefined();
    expect(relu.bilanVuLe).toBeUndefined();
  });

  it("refuse un minimum hors de 0 à 3 et une date qui n'existe pas", () => {
    const base = JSON.parse(JSON.stringify(avecExamens())) as Record<string, unknown>;
    expect(() => verifierDonnees({ ...base, allegements: [{ lundi: "2027-04-12", minimum: 5 }] })).toThrow();
    expect(() => verifierDonnees({ ...base, allegements: [{ lundi: "2027-02-30", minimum: 1 }] })).toThrow();
    expect(() => verifierDonnees({ ...base, bilanVuLe: "demain" })).toThrow();
  });
});
