import { describe, expect, it } from "vitest";

import { donneesVides, type EvenementStocke } from "../donnees/types.ts";
import { evenementsExemple } from "../donnees/exemple.ts";
import { appliquerImport, bilanDeLImport, choixParDefaut, JOURNEE_EXAMEN } from "./fusion.ts";
import type { EvenementImporte, LectureICS } from "./ics.ts";

const unique = (id: string, titre: string, source: EvenementStocke["source"] = "ics"): EvenementStocke => ({
  id,
  type: "cours",
  titre,
  repetition: "aucune",
  jourIndex: 0,
  date: "2027-03-15",
  debutMinute: 8 * 60,
  finMinute: 10 * 60,
  depuis: null,
  jusquau: null,
  exceptions: [],
  source,
  idOrigine: id,
});

const importe = (id: string, titre: string, examenSuggere = false): EvenementImporte => ({ evenement: unique(id, titre), examenSuggere });

const lecture: LectureICS = {
  evenements: [importe("ics:a", "Cours A"), importe("ics:b", "Examen B", true)],
  journeesEntieres: [
    { id: "ics:v", titre: "Vacances", debut: "2027-04-05", fin: "2027-04-09" },
    { id: "ics:e", titre: "Semaine d'examens", debut: "2027-06-14", fin: "2027-06-16" },
    { id: "ics:f", titre: "Férié", debut: "2027-05-06", fin: "2027-05-06" },
  ],
  avertissements: [],
};

describe("appliquerImport", () => {
  it("propose d'abord les examens reconnus et ignore les journées entières", () => {
    const choix = choixParDefaut(lecture);
    expect([...choix.examens]).toEqual(["ics:b"]);
    expect([...choix.journees.values()]).toEqual(["ignorer", "ignorer", "ignorer"]);
    const profil = appliquerImport(donneesVides(), lecture, choix);
    expect(profil.evenements.map((e) => [e.titre, e.type])).toEqual([["Cours A", "cours"], ["Examen B", "examen"]]);
    expect(profil.vacances).toEqual([]);
  });

  it("la personne peut défaire un examen proposé, et en confirmer un autre", () => {
    const choix = { examens: new Set(["ics:a"]), journees: new Map() };
    const profil = appliquerImport(donneesVides(), lecture, choix);
    expect(profil.evenements.map((e) => [e.titre, e.type])).toEqual([["Cours A", "examen"], ["Examen B", "cours"]]);
  });

  it("transforme les journées entières en vacances ou en jours d'examen, selon le choix", () => {
    const choix = { examens: new Set<string>(), journees: new Map([["ics:v", "vacances" as const], ["ics:e", "examen" as const]]) };
    const profil = appliquerImport(donneesVides(), lecture, choix);
    // Du lundi 5 au vendredi 9 avril : le week-end qui suit est compris.
    expect(profil.vacances).toEqual([{ debut: "2027-04-05", fin: "2027-04-11" }]);
    const jours = profil.evenements.filter((e) => e.titre === "Semaine d'examens");
    expect(jours.map((e) => e.date)).toEqual(["2027-06-14", "2027-06-15", "2027-06-16"]);
    expect(jours.every((e) => e.type === "examen" && e.debutMinute === JOURNEE_EXAMEN.debutMinute && e.finMinute === JOURNEE_EXAMEN.finMinute)).toBe(true);
    expect(new Set(jours.map((e) => e.id)).size).toBe(3);
  });

  it("garde les cours saisis, remplace l'exemple et les cours importés avant", () => {
    const avant = {
      ...donneesVides(),
      evenements: [unique("saisi", "À la main", "saisie"), unique("ancien", "Ancien import"), ...evenementsExemple()],
    };
    const profil = appliquerImport(avant, lecture, choixParDefaut(lecture));
    expect(profil.evenements.map((e) => e.titre)).toEqual(["À la main", "Cours A", "Examen B"]);
    const bilan = bilanDeLImport(avant, lecture, choixParDefaut(lecture));
    expect(bilan).toEqual({ aEnregistrer: 2, examens: 1, vacances: 0, remplaces: 1 + evenementsExemple().length, gardes: 1 });
  });

  it("importer deux fois le même fichier donne le même profil, sans doublon de vacances", () => {
    const choix = { examens: new Set<string>(), journees: new Map([["ics:v", "vacances" as const]]) };
    const une = appliquerImport(donneesVides(), lecture, choix);
    const deux = appliquerImport(une, lecture, choix);
    expect(deux).toEqual(une);
  });

  it("ne touche ni aux séances ni aux sports, et date la mise à jour seulement si on le demande", () => {
    const avant = { ...donneesVides(), sports: [{ id: "s", nom: "Course", dureeMinutes: 45, fois: 1, momentsPreferes: [], momentsInterdits: [] }] };
    expect(appliquerImport(avant, lecture, choixParDefaut(lecture)).horaireMisAJourLe).toBeNull();
    const date = appliquerImport(avant, lecture, choixParDefaut(lecture), { misAJourLe: 123 });
    expect(date.horaireMisAJourLe).toBe(123);
    expect(date.sports).toEqual(avant.sports);
  });
});
