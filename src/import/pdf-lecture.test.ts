import { describe, expect, it } from "vitest";

import { jourDuMot, lireMorceaux, plagesDe, type MorceauTexte } from "./pdf-lecture.ts";

/** Un morceau de texte inventé : la largeur suit la longueur du texte. */
const m = (texte: string, x: number, haut: number, page = 1): MorceauTexte => ({
  texte,
  x,
  haut,
  largeur: texte.length * 5,
  hauteur: 10,
  page,
});

function cours(morceaux: readonly MorceauTexte[]) {
  const lecture = lireMorceaux(morceaux);
  if (!lecture.ok) throw new Error(`lecture refusée : ${lecture.raison}`);
  return lecture.evenements.map((e) => [e.evenement.jourIndex, e.evenement.debutMinute, e.evenement.finMinute, e.evenement.titre] as const);
}

describe("jourDuMot", () => {
  it.each([
    ["Lundi", 0],
    ["MARDI", 1],
    ["Mer.", 2],
    ["jeu", 3],
    ["Vendredi", 4],
    ["Sam", 5],
    ["dimanche", 6],
    ["Monday", 0],
    ["mars", null],
    ["cours", null],
  ])("%s", (mot, attendu) => {
    expect(jourDuMot(mot)).toBe(attendu);
  });
});

describe("plagesDe : les heures d'un cours", () => {
  it.each([
    ["08:15 - 10:00", 8 * 60 + 15, 10 * 60],
    ["8h15–10h00", 8 * 60 + 15, 10 * 60],
    ["8h-10h", 8 * 60, 10 * 60],
    ["08.15 - 10.00", 8 * 60 + 15, 10 * 60],
    ["14:00-15:45", 14 * 60, 15 * 60 + 45],
    ["de 8h15 à 10h00", 8 * 60 + 15, 10 * 60],
  ])("%s", (texte, debut, fin) => {
    const plages = plagesDe(texte);
    expect(plages).toHaveLength(1);
    expect(plages[0]).toMatchObject({ debutMinute: debut, finMinute: fin });
  });

  it.each(["10.03 - 12.03", "15.03.2027 - 19.03.2027", "Cours 10-12", "Salle 2-4", "10:00 - 09:00", "25:00 - 26:00", "00h00 - 23h59 - 3"])(
    "ne prend pas « %s » pour une heure",
    (texte) => {
      expect(plagesDe(texte)).toEqual([]);
    },
  );
});

describe("grille : l'horaire est dans le cours, dans la colonne du jour", () => {
  // Un en-tête, puis un cours par colonne : horaire d'abord, titre en dessous.
  const grille = [
    m("Lundi", 60, 20),
    m("Mardi", 160, 20),
    m("Mercredi", 260, 20),
    m("Jeudi", 360, 20),
    m("Vendredi", 460, 20),
    m("08:15 - 10:00", 52, 60),
    m("Analyse I", 56, 72),
    m("10:15 - 12:00", 252, 60),
    m("Algèbre linéaire", 252, 72),
    m("14:15 - 16:00", 352, 120),
    m("Physique générale", 352, 132),
    m("08:15 - 10:00", 452, 60),
    m("Examen de chimie", 452, 72),
  ];

  it("range chaque cours dans son jour, avec son titre", () => {
    expect(cours(grille)).toEqual([
      [0, 8 * 60 + 15, 10 * 60, "Analyse I"],
      [2, 10 * 60 + 15, 12 * 60, "Algèbre linéaire"],
      [3, 14 * 60 + 15, 16 * 60, "Physique générale"],
      [4, 8 * 60 + 15, 10 * 60, "Examen de chimie"],
    ]);
  });

  it("propose un titre comme examen, la personne confirme", () => {
    const lecture = lireMorceaux(grille);
    if (!lecture.ok) throw new Error("refusé");
    expect(lecture.evenements.filter((e) => e.examenSuggere).map((e) => e.evenement.titre)).toEqual(["Examen de chimie"]);
  });

  it("lit un titre écrit avant l'horaire, ou sur la même ligne", () => {
    const lues = cours([
      m("Lun", 60, 20),
      m("Mar", 160, 20),
      m("Mer", 260, 20),
      m("Optique", 160, 60),
      m("09:00-11:00", 160, 72),
      m("Statistiques 13h-15h", 260, 120),
    ]);
    expect(lues).toEqual([
      [1, 9 * 60, 11 * 60, "Optique"],
      [2, 13 * 60, 15 * 60, "Statistiques"],
    ]);
  });
});

describe("grille : les horaires sont à gauche, les cours dans les colonnes", () => {
  it("lit chaque case non vide de la ligne", () => {
    const lues = cours([
      m("Lundi", 100, 20),
      m("Mardi", 200, 20),
      m("Mercredi", 300, 20),
      m("08:15 - 10:00", 10, 60),
      m("Analyse", 100, 60),
      m("Chimie", 300, 60),
      m("10:15 - 12:00", 10, 110),
      m("Algèbre", 200, 110),
    ]);
    expect(lues).toEqual([
      [0, 8 * 60 + 15, 10 * 60, "Analyse"],
      [1, 10 * 60 + 15, 12 * 60, "Algèbre"],
      [2, 8 * 60 + 15, 10 * 60, "Chimie"],
    ]);
  });
});

describe("liste : un titre de jour, puis un cours par ligne", () => {
  it("lit les cours sous le dernier titre de jour", () => {
    const lues = cours([
      m("Lundi", 20, 20),
      m("08:15 - 10:00", 20, 40),
      m("Analyse I", 120, 40),
      m("10:15 - 12:00 Algèbre", 20, 60),
      m("Mercredi 15 mars", 20, 100),
      m("14:00 - 16:00", 20, 120),
      m("Physique", 120, 120),
    ]);
    expect(lues).toEqual([
      [0, 8 * 60 + 15, 10 * 60, "Analyse I"],
      [0, 10 * 60 + 15, 12 * 60, "Algèbre"],
      [2, 14 * 60, 16 * 60, "Physique"],
    ]);
  });

  it("lit « Lundi 08:15-10:00 Cours » sur une seule ligne", () => {
    expect(cours([m("Lundi 08:15-10:00 Analyse I", 20, 20), m("Jeudi 14h-16h Physique", 20, 40)])).toEqual([
      [0, 8 * 60 + 15, 10 * 60, "Analyse I"],
      [3, 14 * 60, 16 * 60, "Physique"],
    ]);
  });

  it("continue sur la page suivante", () => {
    const lues = cours([m("Jeudi", 20, 20), m("08:00 - 10:00 Chimie", 20, 40), m("14:00 - 16:00 Biologie", 20, 40, 2)]);
    expect(lues).toEqual([
      [3, 8 * 60, 10 * 60, "Chimie"],
      [3, 14 * 60, 16 * 60, "Biologie"],
    ]);
  });
});

describe("ce que la lecture avoue", () => {
  it("dit toujours qu'un PDF n'a pas de dates", () => {
    const lecture = lireMorceaux([m("Lundi 08:15-10:00 Analyse I", 20, 20)]);
    if (!lecture.ok) throw new Error("refusé");
    expect(lecture.avertissements).toContainEqual({ code: "pdf-chaque-semaine", nombre: 1 });
    const e = lecture.evenements[0]?.evenement;
    expect(e).toMatchObject({ repetition: "hebdomadaire", date: null, depuis: null, jusquau: null, type: "cours" });
  });

  it("compte les horaires sans jour, et les ignore", () => {
    const lecture = lireMorceaux([m("08:15 - 10:00 Analyse", 20, 20), m("Lundi 10:15-12:00 Algèbre", 20, 40)]);
    if (!lecture.ok) throw new Error("refusé");
    expect(lecture.evenements).toHaveLength(1);
    expect(lecture.avertissements).toContainEqual({ code: "pdf-sans-jour", nombre: 1 });
  });

  it("compte les cours sans titre", () => {
    const lecture = lireMorceaux([m("Lundi", 20, 20), m("08:15 - 10:00", 20, 40)]);
    if (!lecture.ok) throw new Error("refusé");
    expect(lecture.evenements[0]?.evenement.titre).toBe("");
    expect(lecture.avertissements).toContainEqual({ code: "pdf-sans-titre", nombre: 1 });
  });

  it("ne garde qu'une fois un cours écrit deux fois", () => {
    expect(cours([m("Lundi 08:15-10:00 Analyse", 20, 20), m("Lundi 08:15-10:00 Analyse", 20, 20, 2)])).toHaveLength(1);
  });

  it("refuse un PDF sans texte : c'est une image", () => {
    expect(lireMorceaux([])).toEqual({ ok: false, raison: "image" });
    expect(lireMorceaux([m("   ", 10, 10)])).toEqual({ ok: false, raison: "image" });
  });

  it("refuse un PDF sans horaire reconnu", () => {
    expect(lireMorceaux([m("Rapport annuel 2027", 20, 20), m("Lundi", 20, 40)])).toEqual({ ok: false, raison: "aucun-cours" });
  });

  it("donne le même identifiant au même cours, pour comparer deux imports", () => {
    const a = lireMorceaux([m("Lundi 08:15-10:00 Analyse", 20, 20)]);
    const b = lireMorceaux([m("Lundi 08:15-10:00 Analyse", 30, 99)]);
    if (!a.ok || !b.ok) throw new Error("refusé");
    expect(a.evenements[0]?.evenement.id).toBe(b.evenements[0]?.evenement.id);
  });
});
