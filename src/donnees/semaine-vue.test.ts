import { describe, expect, it } from "vitest";

import { instantLocal } from "../placement/index.ts";
import type { Sport } from "../placement/index.ts";
import { evenementsExemple, sportsExemple } from "./exemple.ts";
import {
  accepterPropositions,
  accepterUneProposition,
  deplacerSeance,
  estProposition,
  horairePerime,
  marquerSeance,
  remettreEnProposition,
  verifierDeplacement,
  vueDeLaSemaine,
} from "./semaine-vue.ts";
import { deplacerSport, dureeDuBloc, iconeDuSport, nombreDeSeances, tempsParSemaine } from "./sports.ts";
import { donneesVides, type DonneesProfil, type EvenementStocke } from "./types.ts";

// Lundi 15 mars 2027, 08:00 : la semaine est devant nous.
const LUNDI = "2027-03-15";
const MAINTENANT = instantLocal(LUNDI, 8 * 60);

function compteur(): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `s${String(n)}`;
  };
}

function avecExemple(): DonneesProfil {
  return { ...donneesVides(), evenements: evenementsExemple(), sports: sportsExemple() };
}

describe("états de la semaine", () => {
  it("sans horaire", () => {
    expect(vueDeLaSemaine(donneesVides(), LUNDI, MAINTENANT).etat).toBe("sans-horaire");
  });

  it("un horaire mais aucun sport", () => {
    const vue = vueDeLaSemaine({ ...donneesVides(), evenements: evenementsExemple() }, LUNDI, MAINTENANT);
    expect(vue.etat).toBe("sans-sport");
    expect(vue.seances).toHaveLength(0);
  });

  it("une proposition par séance voulue, chacune un jour différent", () => {
    const vue = vueDeLaSemaine(avecExemple(), LUNDI, MAINTENANT);
    expect(vue.etat).toBe("proposition");
    expect(vue.seances).toHaveLength(3);
    expect(vue.seances.every((s) => estProposition(s.id) && s.etat === "proposee")).toBe(true);
    expect(new Set(vue.seances.map((s) => s.jourIndex)).size).toBe(3);
    expect(vue.nombreProposees).toBe(3);
  });

  it("accepter la semaine enregistre les trois séances, puis tout rentre", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const apres = accepterPropositions(donnees, vue, compteur());
    expect(apres.seances).toHaveLength(3);
    expect(apres.seances.every((s) => s.etat === "acceptee")).toBe(true);

    const suivante = vueDeLaSemaine(apres, LUNDI, MAINTENANT);
    expect(suivante.etat).toBe("tout-rentre");
    expect(suivante.nombreProposees).toBe(0);
    // Rien à accepter de plus : les données ne changent pas.
    expect(accepterPropositions(apres, suivante, compteur())).toBe(apres);
  });

  it("une séance acceptée ne bouge pas quand l'horaire change ailleurs", () => {
    const donnees = avecExemple();
    const apres = accepterPropositions(donnees, vueDeLaSemaine(donnees, LUNDI, MAINTENANT), compteur());
    const avant = apres.seances.map((s) => [s.jour, s.debutMinute]);
    const plusDeCours: DonneesProfil = { ...apres, evenements: [...apres.evenements, ...evenementsExemple().map((e) => ({ ...e, id: `bis-${e.id}`, jourIndex: 5 }))] };
    const vue = vueDeLaSemaine(plusDeCours, LUNDI, MAINTENANT);
    expect(vue.seances.filter((s) => !estProposition(s.id)).map((s) => [s.jour, s.debutMinute])).toEqual(avant);
  });

  it("une séance sautée n'est pas proposée de nouveau", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const premiere = vue.seances[0];
    expect(premiere).toBeDefined();
    const apres = marquerSeance(donnees, vue, premiere?.id ?? "", "sautee", compteur());
    const suivante = vueDeLaSemaine(apres, LUNDI, MAINTENANT);
    expect(suivante.seances.filter((s) => s.etat === "sautee")).toHaveLength(1);
    expect(suivante.seances).toHaveLength(3);
    expect(suivante.nombreProposees).toBe(2);
  });

  it("marquer une séance faite la compte", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const apres = marquerSeance(donnees, vue, vue.seances[0]?.id ?? "", "faite", compteur());
    expect(vueDeLaSemaine(apres, LUNDI, MAINTENANT).nombreFaites).toBe(1);
  });

  it("une seule proposition acceptée laisse les autres en proposition", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const apres = accepterUneProposition(donnees, vue, vue.seances[1]?.id ?? "", compteur());
    const suivante = vueDeLaSemaine(apres, LUNDI, MAINTENANT);
    expect(apres.seances).toHaveLength(1);
    expect(suivante.nombreProposees).toBe(2);
    expect(suivante.etat).toBe("proposition");
  });

  it("remettre une séance en proposition la retire du profil", () => {
    const donnees = avecExemple();
    const accepte = accepterPropositions(donnees, vueDeLaSemaine(donnees, LUNDI, MAINTENANT), compteur());
    const apres = remettreEnProposition(accepte, accepte.seances[0]?.id ?? "");
    expect(apres.seances).toHaveLength(2);
    expect(vueDeLaSemaine(apres, LUNDI, MAINTENANT).nombreProposees).toBe(1);
  });

  it("une semaine passée ne reçoit pas de proposition", () => {
    const vue = vueDeLaSemaine(avecExemple(), "2027-03-01", MAINTENANT);
    expect(vue.etat).toBe("passee");
    expect(vue.seances).toHaveLength(0);
  });

  it("une semaine de vacances ne reçoit pas de proposition", () => {
    const donnees: DonneesProfil = { ...avecExemple(), vacances: [{ debut: "2027-03-14", fin: "2027-03-28" }] };
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    expect(vue.etat).toBe("vacances");
    expect(vue.seances).toHaveLength(0);
  });

  it("une semaine d'examens garde ses propositions", () => {
    const examen: EvenementStocke = {
      id: "examen-1",
      type: "examen",
      titre: "Examen A",
      repetition: "aucune",
      jourIndex: 2,
      date: "2027-03-17",
      debutMinute: 14 * 60,
      finMinute: 16 * 60,
      depuis: null,
      jusquau: null,
      exceptions: [],
      source: "saisie",
      idOrigine: null,
    };
    const donnees: DonneesProfil = { ...avecExemple(), evenements: [...evenementsExemple(), examen] };
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    expect(vue.etat).toBe("examens");
    expect(vue.nombreExamens).toBe(1);
    expect(vue.nombreProposees).toBeGreaterThan(0);
  });

  it("une séance qui n'a aucune place est signalée, les autres sont placées", () => {
    const impossible: Sport = { id: "geant", nom: "Triathlon", dureeMinutes: 600, fois: 1, momentsPreferes: [], momentsInterdits: [] };
    const donnees: DonneesProfil = { ...avecExemple(), sports: [...sportsExemple(), impossible] };
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    expect(vue.etat).toBe("sans-place");
    expect(vue.sansPlace.map((s) => s.sportNom)).toEqual(["Triathlon"]);
    expect(vue.nombreProposees).toBe(3);
  });

  it("note l'horaire périmé et l'absence de réseau", () => {
    const vieux: DonneesProfil = { ...avecExemple(), horaireMisAJourLe: MAINTENANT - 15 * 24 * 3600 * 1000 };
    expect(horairePerime(vieux, MAINTENANT)).toBe(true);
    expect(horairePerime({ ...vieux, horaireMisAJourLe: MAINTENANT - 13 * 24 * 3600 * 1000 }, MAINTENANT)).toBe(false);
    expect(horairePerime(avecExemple(), MAINTENANT)).toBe(false);
    const vue = vueDeLaSemaine(vieux, LUNDI, MAINTENANT, false);
    expect(vue.notes).toEqual(expect.arrayContaining(["horaire-perime", "hors-ligne"]));
  });

  it("donne le même résultat pour les mêmes entrées", () => {
    expect(vueDeLaSemaine(avecExemple(), LUNDI, MAINTENANT)).toEqual(vueDeLaSemaine(avecExemple(), LUNDI, MAINTENANT));
  });
});

describe("déplacer une séance", () => {
  it("déplacer une proposition l'enregistre comme acceptée, avec son origine", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const proposee = vue.seances[0];
    expect(proposee).toBeDefined();
    const apres = deplacerSeance(donnees, vue, proposee?.id ?? "", "2027-03-20", 10 * 60, compteur());
    const deplacee = apres.seances[0];
    expect(deplacee?.etat).toBe("acceptee");
    expect(deplacee?.jour).toBe("2027-03-20");
    expect(deplacee?.debutMinute).toBe(600);
    expect(deplacee?.deplaceDepuis).toEqual({ jour: proposee?.jour, debutMinute: proposee?.debutMinute });
    // Le bloc garde sa longueur : sport plus trajet et douche.
    expect((deplacee?.finMinute ?? 0) - (deplacee?.debutMinute ?? 0)).toBe((proposee?.finMinute ?? 0) - (proposee?.debutMinute ?? 0));
  });

  it("un deuxième déplacement garde la toute première origine", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const proposee = vue.seances[0];
    const une = deplacerSeance(donnees, vue, proposee?.id ?? "", "2027-03-20", 600, compteur());
    const vue2 = vueDeLaSemaine(une, LUNDI, MAINTENANT);
    const stockee = vue2.seances.find((s) => !estProposition(s.id));
    const deux = deplacerSeance(une, vue2, stockee?.id ?? "", "2027-03-21", 660, compteur());
    expect(deux.seances[0]?.deplaceDepuis).toEqual({ jour: proposee?.jour, debutMinute: proposee?.debutMinute });
  });

  it("signale un créneau impossible, sans l'interdire", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const s = vue.seances[0];
    expect(s).toBeDefined();
    const cible = { id: s?.id ?? "", sportId: s?.sportId ?? "" };
    expect(verifierDeplacement(donnees, LUNDI, MAINTENANT, cible, "2027-03-16", 3 * 60).problemes).toContain("hors-fenetre");
    // Mardi 16 mars, Cours C de 08:15 à 10:00.
    expect(verifierDeplacement(donnees, LUNDI, MAINTENANT, cible, "2027-03-16", 9 * 60).problemes).toContain("chevauche");
    expect(verifierDeplacement(donnees, LUNDI, MAINTENANT, cible, "2027-03-16", 22 * 60).problemes).toContain("hors-fenetre");
    expect(verifierDeplacement(donnees, LUNDI, MAINTENANT, cible, "2027-03-20", 10 * 60).problemes).toEqual([]);
  });

  it("signale une autre séance le même jour", () => {
    const donnees = avecExemple();
    const accepte = accepterPropositions(donnees, vueDeLaSemaine(donnees, LUNDI, MAINTENANT), compteur());
    const [a, b] = accepte.seances;
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    const v = verifierDeplacement(accepte, LUNDI, MAINTENANT, { id: a?.id ?? "", sportId: a?.sportId ?? "" }, b?.jour ?? "", 20 * 60);
    expect(v.problemes).toContain("autre-seance");
  });

  it("signale un bloc qui passerait minuit", () => {
    const donnees = avecExemple();
    const vue = vueDeLaSemaine(donnees, LUNDI, MAINTENANT);
    const s = vue.seances[0];
    const v = verifierDeplacement(donnees, LUNDI, MAINTENANT, { id: s?.id ?? "", sportId: s?.sportId ?? "" }, "2027-03-20", 23 * 60 + 30);
    expect(v.problemes).toContain("apres-minuit");
  });
});

describe("les sports", () => {
  const sports = sportsExemple();

  it("compte les séances et le temps par semaine, trajet et douche compris", () => {
    expect(nombreDeSeances(sports)).toBe(3);
    // 45 + 60 + 45 de sport, plus 3 fois 40 de trajet et de douche.
    expect(tempsParSemaine(sports)).toBe(150 + 120);
    expect(tempsParSemaine(sports, 20)).toBe(150 + 60);
  });

  it("le trajet propre à un sport remplace celui des réglages", () => {
    const course: Sport = { id: "c", nom: "Course", dureeMinutes: 45, fois: 1, momentsPreferes: [], momentsInterdits: [] };
    expect(dureeDuBloc({ ...course, trajetEtDoucheMinutes: 10 })).toBe(55);
    expect(dureeDuBloc(course)).toBe(85);
  });

  it("déplace un sport dans la liste de priorité, sans sortir de la liste", () => {
    const ids = (liste: readonly Sport[]) => liste.map((s) => s.id);
    expect(ids(deplacerSport(sports, "exemple-muscu", -1))).toEqual(["exemple-muscu", "exemple-course", "exemple-natation"]);
    expect(ids(deplacerSport(sports, "exemple-muscu", 1))).toEqual(["exemple-course", "exemple-natation", "exemple-muscu"]);
    expect(ids(deplacerSport(sports, "exemple-course", -1))).toEqual(ids(sports));
    expect(ids(deplacerSport(sports, "exemple-natation", 1))).toEqual(ids(sports));
    expect(ids(deplacerSport(sports, "inconnu", 1))).toEqual(ids(sports));
  });

  it("choisit une icône d'après le nom", () => {
    expect(iconeDuSport("Natation")).toBe("natation");
    expect(iconeDuSport("  vélo ")).toBe("velo");
    expect(iconeDuSport("Padel")).toBe("course");
  });
});
