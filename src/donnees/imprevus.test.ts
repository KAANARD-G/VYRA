import { describe, expect, it } from "vitest";

import { instantLocal } from "../placement/index.ts";
import { evenementsExemple, sportsExemple } from "./exemple.ts";
import { deplacerCoursCetteSemaine, optionsDeReplacement, SECOURS_BLOC_MINUTES } from "./imprevus.ts";
import { evenementsDeLaSemaine } from "./evenements.ts";
import { accepterPropositions, deplacerSeance, estProposition, remettreALOrigine, vueDeLaSemaine } from "./semaine-vue.ts";
import { donneesVides, type DonneesProfil, type EvenementStocke } from "./types.ts";
import { ecrireExport, lireExport } from "./valider.ts";

const LUNDI = "2027-03-15";
const MAINTENANT = instantLocal(LUNDI, 8 * 60);

function compteur(): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `n${String(n)}`;
  };
}

function accepte(): DonneesProfil {
  const donnees: DonneesProfil = { ...donneesVides(), evenements: evenementsExemple(), sports: sportsExemple() };
  return accepterPropositions(donnees, vueDeLaSemaine(donnees, LUNDI, MAINTENANT), compteur());
}

/** Un événement ponctuel qui prend toute la journée de 07:00 à 22:00. */
function journeeComplete(jour: string, i: number): EvenementStocke {
  return {
    id: `plein-${String(i)}`,
    type: "cours",
    titre: "Plein",
    repetition: "aucune",
    jourIndex: i,
    date: jour,
    debutMinute: 6 * 60,
    finMinute: 23 * 60,
    depuis: null,
    jusquau: null,
    exceptions: [],
    source: "saisie",
    idOrigine: null,
  };
}

describe("un cours a bougé", () => {
  it("un cours qui se répète change pour cette semaine seulement", () => {
    const donnees = accepte();
    const cours = donnees.evenements.find((e) => e.titre === "Cours C");
    expect(cours).toBeDefined();
    const apres = deplacerCoursCetteSemaine(
      donnees,
      cours?.id ?? "",
      { jourOrigine: "2027-03-16", jourCible: "2027-03-18", debutMinute: 15 * 60, finMinute: 17 * 60 },
      compteur(),
    );
    const cetteSemaine = evenementsDeLaSemaine(apres.evenements, LUNDI).filter((e) => e.evenement.titre === "Cours C");
    expect(cetteSemaine).toHaveLength(1);
    expect(cetteSemaine[0]?.jour).toBe("2027-03-18");
    expect(cetteSemaine[0]?.evenement.debutMinute).toBe(15 * 60);
    // La semaine suivante, le cours a sa place d'avant, le mardi à 08:15.
    const suivante = evenementsDeLaSemaine(apres.evenements, "2027-03-22").filter((e) => e.evenement.titre === "Cours C");
    expect(suivante).toHaveLength(1);
    expect(suivante[0]?.jour).toBe("2027-03-23");
    expect(suivante[0]?.evenement.debutMinute).toBe(8 * 60 + 15);
  });

  it("un événement unique est modifié sur place", () => {
    const unique = journeeComplete("2027-03-16", 1);
    const donnees: DonneesProfil = { ...donneesVides(), evenements: [unique] };
    const apres = deplacerCoursCetteSemaine(
      donnees,
      unique.id,
      { jourOrigine: "2027-03-16", jourCible: "2027-03-17", debutMinute: 9 * 60, finMinute: 10 * 60 },
      compteur(),
    );
    expect(apres.evenements).toHaveLength(1);
    expect(apres.evenements[0]).toMatchObject({ date: "2027-03-17", debutMinute: 540, finMinute: 600, jourIndex: 2 });
  });

  it("refuse une fin avant le début ou un événement inconnu", () => {
    const donnees = accepte();
    const cours = donnees.evenements[0];
    const d = { jourOrigine: "2027-03-15", jourCible: "2027-03-15", debutMinute: 600, finMinute: 600 };
    expect(deplacerCoursCetteSemaine(donnees, cours?.id ?? "", d, compteur())).toBe(donnees);
    expect(deplacerCoursCetteSemaine(donnees, "inconnu", { ...d, finMinute: 700 }, compteur())).toBe(donnees);
  });

  it("une séance touchée par le cours devient un imprévu, puis se replace", () => {
    const donnees = accepte();
    const course = vueDeLaSemaine(donnees, LUNDI, MAINTENANT).seances.find((s) => s.sportNom === "Course");
    expect(course).toBeDefined();
    // On met un cours pile sur la séance de Course.
    const cours = donnees.evenements.find((e) => e.titre === "Cours C");
    const apres = deplacerCoursCetteSemaine(
      donnees,
      cours?.id ?? "",
      { jourOrigine: "2027-03-16", jourCible: course?.jour ?? "", debutMinute: (course?.debutMinute ?? 0) + 15, finMinute: (course?.debutMinute ?? 0) + 75 },
      compteur(),
    );
    const vue = vueDeLaSemaine(apres, LUNDI, MAINTENANT);
    expect(vue.etat).toBe("imprevu");
    const touchee = vue.seances.filter((s) => s.enConflit);
    expect(touchee.map((s) => s.sportNom)).toEqual(["Course"]);

    const options = optionsDeReplacement(apres, LUNDI, MAINTENANT, { id: touchee[0]?.id ?? "", sportId: touchee[0]?.sportId ?? "" }, "maintenant");
    expect(options.genre).toBe("propositions");
    expect(options.options.length).toBeGreaterThan(0);
    expect(options.options.length).toBeLessThanOrEqual(3);
    // Aucune option sur le jour d'une autre séance : une séance par jour.
    const joursPris = new Set(vue.seances.filter((s) => s.id !== touchee[0]?.id).map((s) => s.jourIndex));
    expect(options.options.every((o) => !joursPris.has(o.jourIndex))).toBe(true);

    const meilleure = options.options[0];
    const replacee = deplacerSeance(apres, vue, touchee[0]?.id ?? "", meilleure?.jour ?? "", meilleure?.debutMinute ?? 0, compteur(), {
      finMinute: meilleure?.finMinute ?? 0,
      secours: meilleure?.secours ?? false,
    });
    expect(vueDeLaSemaine(replacee, LUNDI, MAINTENANT).seances.some((s) => s.enConflit)).toBe(false);
  });
});

describe("replacer une séance", () => {
  it("à partir de demain : aucune option aujourd'hui", () => {
    const donnees = accepte();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const aujourdhui = vue.seances.find((s) => s.jourIndex === 0);
    expect(aujourdhui).toBeDefined();
    const r = optionsDeReplacement(donnees, LUNDI, MAINTENANT, { id: aujourdhui?.id ?? "", sportId: aujourdhui?.sportId ?? "" }, "des-demain");
    expect(r.genre).toBe("propositions");
    expect(r.options.length).toBeGreaterThan(0);
    expect(r.options.every((o) => o.jourIndex >= 1)).toBe(true);
    expect(r.options.every((o) => !o.secours)).toBe(true);
  });

  it("séance de secours aujourd'hui : un bloc de 30 minutes, aujourd'hui seulement", () => {
    const donnees = accepte();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const s = vue.seances.find((x) => x.jourIndex === 0);
    const r = optionsDeReplacement(donnees, LUNDI, MAINTENANT, { id: s?.id ?? "", sportId: s?.sportId ?? "" }, "aujourdhui-secours");
    expect(r.genre).toBe("secours");
    expect(r.options.length).toBeGreaterThan(0);
    for (const o of r.options) {
      expect(o.jourIndex).toBe(0);
      expect(o.finMinute - o.debutMinute).toBe(SECOURS_BLOC_MINUTES);
      expect(o.secours).toBe(true);
    }
  });

  it("une séance de secours enregistrée garde son drapeau, et revient à sa place d'avant", () => {
    const donnees = accepte();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const s = vue.seances[0];
    const apres = deplacerSeance(donnees, vue, s?.id ?? "", "2027-03-20", 10 * 60, compteur(), { finMinute: 10 * 60 + 30, secours: true });
    const stockee = apres.seances.find((x) => x.id === s?.id);
    expect(stockee?.secours).toBe(true);
    expect(stockee?.finMinute).toBe(10 * 60 + 30);

    // Le drapeau survit à un export puis un import.
    const lecture = lireExport(ecrireExport(apres, MAINTENANT));
    expect(lecture.ok).toBe(true);
    if (lecture.ok) expect(lecture.donnees.seances.find((x) => x.id === s?.id)?.secours).toBe(true);

    const retour = remettreALOrigine(apres, s?.id ?? "");
    const avant = donnees.seances.find((x) => x.id === s?.id);
    const revenue = retour.seances.find((x) => x.id === s?.id);
    expect(revenue).toMatchObject({ jour: avant?.jour, debutMinute: avant?.debutMinute, finMinute: avant?.finMinute, deplaceDepuis: null });
    expect(revenue?.secours).toBeUndefined();
  });

  it("sans aucune place : « aucune »", () => {
    const donnees = accepte();
    const pleins = Array.from({ length: 7 }, (_, i) => journeeComplete(`2027-03-${String(15 + i)}`, i));
    const bloque: DonneesProfil = { ...donnees, evenements: pleins, seances: [] };
    const vue = vueDeLaSemaine({ ...bloque, seances: donnees.seances.slice(0, 1) }, LUNDI, MAINTENANT);
    const s = vue.seances.find((x) => !estProposition(x.id));
    const r = optionsDeReplacement({ ...bloque, seances: donnees.seances.slice(0, 1) }, LUNDI, MAINTENANT, { id: s?.id ?? "", sportId: s?.sportId ?? "" }, "maintenant");
    expect(r).toEqual({ genre: "aucune", options: [] });
  });

  it("un sport inconnu ne plante pas", () => {
    expect(optionsDeReplacement(accepte(), LUNDI, MAINTENANT, { id: "x", sportId: "inconnu" }, "maintenant")).toEqual({ genre: "aucune", options: [] });
  });
});
