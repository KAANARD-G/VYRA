import { describe, expect, it } from "vitest";

import {
  dureeDePeriode,
  etiquettesDe,
  lireImageHoraire,
  zonesDeLaColonne,
  type Boite,
  type ImageGris,
  type MotReconnu,
} from "./image-lecture.ts";

// Une image inventée, dessinée ici : quatre colonnes de 200 pixels, des lignes de 100 pixels qui commencent à 86.
const LARGEUR = 1000;
const HAUTEUR = 700;
const COLONNES = [
  { nom: "lundi", centre: 300 },
  { nom: "mardi", centre: 500 },
  { nom: "mercredi", centre: 700 },
  { nom: "jeudi", centre: 900 },
] as const;
const HAUT_LIGNE = 86;
const PAS = 100;
const HEURES = ["8h15", "9h05", "10h10", "11h00", "11h50"] as const;

const mot = (texte: string, x: number, haut: number, confiance = 96): MotReconnu => ({
  texte,
  x,
  haut,
  largeur: 60,
  hauteur: 24,
  confiance,
});

/** Les jours en haut, les heures à gauche : le texte du texte du texte, comme le moteur de lecture le rend. */
function motsDeLaGrille(sans: readonly string[] = []): MotReconnu[] {
  const mots = COLONNES.map((c) => mot(c.nom, c.centre - 30, 40));
  HEURES.forEach((h, i) => {
    if (!sans.includes(h)) mots.push(mot(h, 120, HAUT_LIGNE + i * PAS + 14));
  });
  return mots;
}

/** Un fond blanc, des cases gris clair entourées d'un trait fin plus sombre. */
function dessiner(cases: readonly { colonne: number; ligneDebut: number; ligneFin: number }[]): ImageGris {
  const donnees = new Uint8ClampedArray(LARGEUR * HAUTEUR).fill(255);
  for (const c of cases) {
    const centre = COLONNES[c.colonne]?.centre ?? 0;
    const haut = HAUT_LIGNE + c.ligneDebut * PAS;
    const bas = HAUT_LIGNE + (c.ligneFin + 1) * PAS;
    for (let y = haut; y <= bas; y++) {
      for (let x = centre - 100; x < centre + 100; x++) {
        const trait = y <= haut + 1 || y >= bas - 1;
        donnees[y * LARGEUR + x] = trait ? 150 : 242;
      }
    }
  }
  return { largeur: LARGEUR, hauteur: HAUTEUR, donnees };
}

const IMAGE = dessiner([
  { colonne: 0, ligneDebut: 0, ligneFin: 1 },
  { colonne: 1, ligneDebut: 2, ligneFin: 2 },
  { colonne: 2, ligneDebut: 0, ligneFin: 3 },
  { colonne: 0, ligneDebut: 2, ligneFin: 2 },
  { colonne: 0, ligneDebut: 3, ligneFin: 3 },
]);

const lignes = (r: Awaited<ReturnType<typeof lireImageHoraire>>): string[] =>
  r.ok
    ? r.evenements.map((e) => `${String(e.evenement.jourIndex)} ${String(e.evenement.debutMinute)}-${String(e.evenement.finMinute)}`)
    : [];

describe("les heures écrites à gauche", () => {
  it("lit les heures de début et ignore ce qui n'en est pas", () => {
    const mots = [...motsDeLaGrille(), mot("Anglais", 400, 120), mot("12345", 100, 300)];
    expect(etiquettesDe(mots, 250).map((e) => e.minute)).toEqual([495, 545, 610, 660, 710]);
  });

  it("écarte une heure qui recule", () => {
    const mots = [mot("8h15", 100, 100), mot("9h05", 100, 200), mot("3h00", 100, 300), mot("10h10", 100, 400), mot("11h00", 100, 500)];
    expect(etiquettesDe(mots, 250).map((e) => e.minute)).toEqual([495, 545, 610, 660]);
  });

  it("garde une seule fois une heure lue deux fois", () => {
    const mots = [mot("8h15", 100, 100), mot("8h15", 102, 102), mot("9h05", 100, 200)];
    expect(etiquettesDe(mots, 250)).toHaveLength(2);
  });

  it("ignore les mots peu sûrs", () => {
    expect(etiquettesDe([mot("8h15", 100, 100, 10)], 250)).toHaveLength(0);
  });
});

describe("la durée d'une période", () => {
  it("vaut 45 minutes sans autre indication", () => {
    expect(dureeDePeriode([])).toBe(45);
    expect(
      dureeDePeriode([
        { minute: 495, y: 1 },
        { minute: 545, y: 2 },
      ]),
    ).toBe(45);
  });

  it("se lit avant une courte pause", () => {
    const e = [
      { minute: 14 * 60 + 55, y: 1 },
      { minute: 15 * 60 + 45, y: 2 },
      { minute: 16 * 60 + 30, y: 3 },
      { minute: 16 * 60 + 35, y: 4 },
    ];
    expect(dureeDePeriode(e)).toBe(45);
  });

  it("refuse une valeur absurde et revient à 45 minutes", () => {
    const e = [
      { minute: 8 * 60, y: 1 },
      { minute: 10 * 60 + 5, y: 2 },
      { minute: 10 * 60 + 10, y: 3 },
    ];
    expect(dureeDePeriode(e)).toBe(45);
  });
});

describe("les cases dans les pixels", () => {
  it("trouve les cases d'une colonne, séparées par leur trait", () => {
    const zones = zonesDeLaColonne(IMAGE, 220, 380, 50, 650, 40, 8);
    // Le lundi : deux lignes, puis une, puis une. Chaque case commence et finit près de son trait.
    expect(zones).toHaveLength(3);
    const attendues = [
      [87, 286],
      [287, 386],
      [387, 486],
    ] as const;
    zones.forEach((z, i) => {
      expect(Math.abs(z.haut - (attendues[i]?.[0] ?? 0))).toBeLessThanOrEqual(4);
      expect(Math.abs(z.bas - (attendues[i]?.[1] ?? 0))).toBeLessThanOrEqual(4);
    });
  });

  it("ne coupe pas une case à cause d'une ligne de texte sombre", () => {
    const image = dessiner([{ colonne: 0, ligneDebut: 0, ligneFin: 2 }]);
    for (let x = 210; x < 390; x += 2) for (let y = 230; y < 240; y++) image.donnees[y * LARGEUR + x] = 20;
    expect(zonesDeLaColonne(image, 220, 380, 50, 650, 40, 8)).toHaveLength(1);
  });

  it("ne voit rien dans une image blanche", () => {
    const blanche = { largeur: LARGEUR, hauteur: HAUTEUR, donnees: new Uint8ClampedArray(LARGEUR * HAUTEUR).fill(255) };
    expect(zonesDeLaColonne(blanche, 220, 380, 50, 650, 40, 8)).toEqual([]);
  });
});

describe("lire un horaire en image", () => {
  it("trouve les cours, leurs jours et leurs heures", async () => {
    const r = await lireImageHoraire(motsDeLaGrille(), IMAGE);
    expect(lignes(r)).toEqual([
      "0 495-590", // lundi 8h15 à 9h50 : deux lignes
      "0 610-655", // lundi 10h10
      "0 660-705", // lundi 11h00
      "1 610-655", // mardi 10h10
      "2 495-705", // mercredi 8h15 à 11h45 : quatre lignes
    ]);
  });

  it("dit que les heures de fin sont devinées", async () => {
    const r = await lireImageHoraire(motsDeLaGrille(), IMAGE);
    expect(r.ok && r.avertissements.map((a) => a.code)).toEqual(
      expect.arrayContaining(["image-reconnue", "image-fins-devinees", "pdf-chaque-semaine"]),
    );
  });

  it("lit le titre dans les mots de la case, sans la salle", async () => {
    const mots = [...motsDeLaGrille(), mot("Anglais", 270, 120), mot("Salle", 270, 160)];
    const r = await lireImageHoraire(mots, IMAGE);
    expect(r.ok && r.evenements[0]?.evenement.titre).toBe("Anglais");
  });

  it("préfère le texte lu case par case, quand il y en a un", async () => {
    const lues: Boite[] = [];
    const r = await lireImageHoraire(motsDeLaGrille(), IMAGE, {
      lireCase: (boite) => {
        lues.push(boite);
        return Promise.resolve(["Chimie", "Salle 12"]);
      },
    });
    expect(lues).toHaveLength(5);
    expect(r.ok && r.evenements.every((e) => e.evenement.titre === "Chimie")).toBe(true);
  });

  it("garde les mots de la première lecture quand la case ne donne rien", async () => {
    const mots = [...motsDeLaGrille(), mot("Anglais", 270, 120)];
    const r = await lireImageHoraire(mots, IMAGE, { lireCase: () => Promise.resolve(["", "  "]) });
    expect(r.ok && r.evenements[0]?.evenement.titre).toBe("Anglais");
  });

  it("retrouve une heure manquante grâce à la lecture de la colonne des heures", async () => {
    const sans = motsDeLaGrille(["10h10"]);
    const avant = await lireImageHoraire(sans, IMAGE);
    const apres = await lireImageHoraire(sans, IMAGE, {
      lireLesHeures: () => Promise.resolve([mot("10h10", 120, HAUT_LIGNE + 2 * PAS + 14)]),
    });
    expect(lignes(avant)).not.toEqual(lignes(apres));
    expect(lignes(apres)).toContain("1 610-655");
  });

  it("refuse une image sans en-tête de jours", async () => {
    const r = await lireImageHoraire(
      motsDeLaGrille().filter((m) => !/^[a-z]+di$/.test(m.texte)),
      IMAGE,
    );
    expect(r).toEqual({ ok: false, raison: "aucun-cours" });
  });

  it("refuse une image avec trop peu d'heures", async () => {
    const r = await lireImageHoraire(motsDeLaGrille(["9h05", "10h10", "11h00"]), IMAGE);
    expect(r).toEqual({ ok: false, raison: "aucun-cours" });
  });

  it("refuse une image sans aucune case", async () => {
    const blanche = { largeur: LARGEUR, hauteur: HAUTEUR, donnees: new Uint8ClampedArray(LARGEUR * HAUTEUR).fill(255) };
    expect(await lireImageHoraire(motsDeLaGrille(), blanche)).toEqual({ ok: false, raison: "aucun-cours" });
  });
});
