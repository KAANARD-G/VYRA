/**
 * Lecture d'un horaire qui est une image (une capture d'écran, un scan, un PDF sans texte). TypeScript pur :
 * pas de React, pas de réseau, pas de moteur de reconnaissance. `ocr.ts` donne les mots reconnus et leur place,
 * l'image donne ses pixels, et ce fichier en tire les cours. Il se teste donc avec des listes de mots inventées
 * et des images dessinées dans le test.
 *
 * Il reconnaît une grille : les jours en colonnes, les heures de début des périodes écrites à gauche (« 8h15 »,
 * « 9h05 »), et des cases qui couvrent une ou plusieurs périodes. Les cases se retrouvent dans les pixels : une
 * case est une zone qui n'est pas blanche, bordée de traits fins.
 *
 * Deux choses sont devinées, et on le dit dans l'aperçu :
 * - L'heure de fin : une période dure 45 minutes, sauf si les heures de gauche montrent autre chose.
 * - Les titres : le texte est reconnu automatiquement, une lettre peut être fausse.
 */

import type { AvertissementImport, LectureICS } from "./ics.ts";
import { enteteDe, evenementDe, lignesDe, nettoyerTitre, type Colonne, type Entete, type MorceauTexte } from "./pdf-lecture.ts";

/** Un mot reconnu dans l'image : `haut` est le bord supérieur, en pixels. */
export interface MotReconnu {
  readonly texte: string;
  readonly x: number;
  readonly haut: number;
  readonly largeur: number;
  readonly hauteur: number;
  /** De 0 à 100. */
  readonly confiance: number;
}

/** Une image en niveaux de gris : une valeur de 0 (noir) à 255 (blanc) par pixel, ligne après ligne. */
export interface ImageGris {
  readonly largeur: number;
  readonly hauteur: number;
  readonly donnees: Uint8ClampedArray;
}

/** Un rectangle de l'image, en pixels. */
export interface Boite {
  readonly x: number;
  readonly y: number;
  readonly largeur: number;
  readonly hauteur: number;
}

/**
 * Lit le texte d'une seule case, ligne par ligne. Un texte petit ou sur fond coloré se lit mieux seul que dans
 * toute l'image : `ocr.ts` découpe la case et la relit. Sans cette fonction, on garde les mots de la première lecture.
 */
export type LireUneCase = (boite: Boite) => Promise<readonly string[]>;

interface CaseLue {
  readonly jour: number;
  readonly debutMinute: number;
  readonly finMinute: number;
  titre: string;
  readonly boite: Boite;
}

/**
 * Relit la colonne des heures, à gauche de la grille, avec les chiffres pour seuls caractères possibles. Les heures
 * sont petites et serrées : une lecture de toute l'image en manque parfois une, et sans elle une ligne entière saute.
 * Les mots rendus ont leur place dans l'image entière, pas dans la bande.
 */
export type LireLesHeures = (bande: Boite) => Promise<readonly MotReconnu[]>;

export interface Lecteurs {
  readonly lireCase?: LireUneCase;
  readonly lireLesHeures?: LireLesHeures;
}

export type ResultatLectureImage = ({ readonly ok: true } & LectureICS) | { readonly ok: false; readonly raison: "aucun-cours" };

/** Une période dure 45 minutes quand les heures de gauche ne disent pas le contraire. */
export const PERIODE_PAR_DEFAUT_MINUTES = 45;
/** En dessous, un mot reconnu est du bruit. */
const CONFIANCE_MIN = 25;
/** Une pause entre deux périodes : l'écart entre deux heures de début est de cette durée au plus. */
const PAUSE_MAX_MINUTES = 10;
const MAX_COURS = 500;

const ETIQUETTE = /^(\d{1,2})\s?[hH:.]\s?(\d{2})\W*$/u;

interface Etiquette {
  readonly minute: number;
  readonly y: number;
}

const mediane = (valeurs: readonly number[]): number => {
  const tries = [...valeurs].sort((a, b) => a - b);
  return tries[Math.floor(tries.length / 2)] ?? 0;
};

const hauteurDeTexte = (mots: readonly MotReconnu[]): number => mediane(mots.map((m) => m.hauteur));

/** Les heures de début écrites à gauche de la grille, de haut en bas, sans les erreurs de lecture. */
export function etiquettesDe(mots: readonly MotReconnu[], gaucheDeLaGrille: number): Etiquette[] {
  const lues: Etiquette[] = [];
  for (const m of mots) {
    if (m.confiance < CONFIANCE_MIN || m.x + m.largeur / 2 >= gaucheDeLaGrille) continue;
    const trouve = ETIQUETTE.exec(m.texte.trim());
    if (trouve === null) continue;
    const heure = Number(trouve[1]);
    const minutes = Number(trouve[2]);
    if (heure > 23 || minutes > 59) continue;
    lues.push({ minute: heure * 60 + minutes, y: m.haut + m.hauteur / 2 });
  }
  lues.sort((a, b) => a.y - b.y);
  // Deux lectures de la même heure, presque au même endroit, n'en font qu'une.
  const ecart = 0.5 * hauteurDeTexte(mots);
  const sansDoublon = lues.filter((e, i) => {
    const avant = lues[i - 1];
    return avant?.minute !== e.minute || Math.abs(avant.y - e.y) > ecart;
  });
  // Les heures grandissent de haut en bas : une heure qui recule ou saute de plus de trois heures est une erreur.
  const sures: Etiquette[] = [];
  for (const e of sansDoublon) {
    const derniere = sures.at(-1);
    if (derniere === undefined || (e.minute > derniere.minute && e.minute - derniere.minute <= 180)) sures.push(e);
  }
  return sures;
}

/** La durée d'une période : l'écart entre deux heures qui suivent une pause courte, ou 45 minutes. */
export function dureeDePeriode(etiquettes: readonly Etiquette[]): number {
  const candidats: number[] = [];
  etiquettes.forEach((e, i) => {
    const avant = etiquettes[i - 1];
    const apres = etiquettes[i + 1];
    if (avant !== undefined && apres !== undefined && apres.minute - e.minute <= PAUSE_MAX_MINUTES) candidats.push(e.minute - avant.minute);
  });
  // Une période dure entre 30 et 60 minutes : une autre valeur vient d'une heure mal lue.
  const d = mediane(candidats.filter((c) => c >= 30 && c <= 60));
  return d >= 30 ? d : PERIODE_PAR_DEFAUT_MINUTES;
}

// --- Les cases, dans les pixels --------------------------------------------------------------------

export interface Zone {
  readonly haut: number;
  readonly bas: number;
}

/**
 * Les zones pleines d'une colonne : de haut en bas, ce qui n'est pas blanc et qui n'est pas un trait fin.
 * Un trait fin est une ligne de pixels sombre sur presque toute la largeur, d'un gris à peu près uniforme : c'est la
 * bordure entre deux cases. Une ligne de gros texte est sombre aussi, mais elle mêle du noir et du clair : on la
 * reconnaît à l'écart entre ses pixels les plus sombres et les plus clairs. Un trait ne dépasse pas
 * `epaisseurTraitMax` pixels.
 */
export function zonesDeLaColonne(
  image: ImageGris,
  gauche: number,
  droite: number,
  yMin: number,
  yMax: number,
  hauteurMin: number,
  epaisseurTraitMax: number,
): Zone[] {
  const x0 = Math.max(0, Math.floor(gauche));
  const x1 = Math.min(image.largeur, Math.ceil(droite));
  const y0 = Math.max(0, Math.floor(yMin));
  const y1 = Math.min(image.hauteur, Math.ceil(yMax));
  const n = x1 - x0;
  if (n <= 0 || y1 <= y0) return [];

  const p50: number[] = [];
  const p90: number[] = [];
  const p10: number[] = [];
  const histogramme = new Uint32Array(256);
  for (let y = y0; y < y1; y++) {
    histogramme.fill(0);
    for (let x = x0; x < x1; x++) {
      const v = image.donnees[y * image.largeur + x] ?? 255;
      histogramme[v] = (histogramme[v] ?? 0) + 1;
    }
    let cumul = 0;
    let dixieme = 255;
    let moitie = 255;
    let neuf = 255;
    let aDixieme = false;
    let aMoitie = false;
    for (let v = 0; v < 256; v++) {
      cumul += histogramme[v] ?? 0;
      if (!aDixieme && cumul >= n * 0.1) {
        dixieme = v;
        aDixieme = true;
      }
      if (!aMoitie && cumul >= n * 0.5) {
        moitie = v;
        aMoitie = true;
      }
      if (cumul >= n * 0.9) {
        neuf = v;
        break;
      }
    }
    p10.push(dixieme);
    p50.push(moitie);
    p90.push(neuf);
  }

  const sombre = p90.map((v, i) => {
    const voisins: number[] = [];
    for (let k = -8; k <= 8; k++) if (Math.abs(k) > 2 && p90[i + k] !== undefined) voisins.push(p90[i + k] ?? 255);
    return voisins.length > 0 && v < mediane(voisins) - 10 && v - (p10[i] ?? v) <= 40;
  });
  // On ne garde que les suites de lignes sombres assez fines pour être un trait.
  const trait = sombre.map(() => false);
  for (let i = 0; i < sombre.length; ) {
    if (sombre[i] !== true) {
      i += 1;
      continue;
    }
    let fin = i;
    while (sombre[fin + 1] === true) fin += 1;
    if (fin - i + 1 <= epaisseurTraitMax) for (let k = i; k <= fin; k++) trait[k] = true;
    i = fin + 1;
  }

  const zones: Zone[] = [];
  let debut = -1;
  const fermer = (fin: number): void => {
    if (debut >= 0 && fin - debut + 1 >= hauteurMin) zones.push({ haut: y0 + debut, bas: y0 + fin });
    debut = -1;
  };
  p50.forEach((v, i) => {
    const plein = v < 250 && trait[i] !== true;
    if (plein && debut < 0) debut = i;
    if (!plein) fermer(i - 1);
  });
  fermer(p50.length - 1);
  return zones;
}

// --- Lecture ---------------------------------------------------------------------------------------

function borneDeColonne(entete: Entete, i: number, largeurImage: number): { gauche: number; droite: number } {
  const c = entete.colonnes[i];
  const avant = entete.colonnes[i - 1];
  const apres = entete.colonnes[i + 1];
  const centre = c?.centre ?? 0;
  const gauche = avant === undefined ? centre - entete.largeur / 2 : (avant.centre + centre) / 2;
  const droite = apres === undefined ? centre + entete.largeur / 2 : (centre + apres.centre) / 2;
  return { gauche: Math.max(0, gauche), droite: Math.min(largeurImage, droite) };
}

/** Le titre d'une case : ses lignes de texte sans la dernière, qui est la salle quand il y en a deux ou plus. */
function titreDeLaCase(lignes: readonly string[]): string {
  const propres = lignes.map((l) => nettoyerTitre(l)).filter((l) => l !== "");
  if (propres.length >= 2) return propres.slice(0, -1).join(" ");
  return propres[0] ?? "";
}

/**
 * Lit les cours d'une image d'horaire. `mots` vient de `ocr.ts`, `image` des mêmes pixels que ceux qu'on a lus.
 */
export async function lireImageHoraire(
  mots: readonly MotReconnu[],
  image: ImageGris,
  lecteurs: Lecteurs = {},
): Promise<ResultatLectureImage> {
  const { lireCase, lireLesHeures } = lecteurs;
  const sures = mots.filter((m) => m.confiance >= CONFIANCE_MIN && m.texte.trim() !== "");
  const morceaux: MorceauTexte[] = sures.map((m) => ({
    texte: m.texte,
    x: m.x,
    haut: m.haut + m.hauteur / 2,
    largeur: m.largeur,
    hauteur: m.hauteur,
    page: 1,
  }));
  const entete = lignesDe(morceaux)
    .map(enteteDe)
    .find((e): e is Entete => e !== null);
  const premiere = entete?.colonnes[0];
  if (entete === undefined || premiere === undefined) return { ok: false, raison: "aucun-cours" };

  const gaucheDeLaGrille = premiere.centre - entete.largeur / 2;
  let heures = sures;
  if (lireLesHeures !== undefined) {
    const bas = image.hauteur;
    const dessous = Math.min(image.hauteur - 1, entete.haut + 1.5 * hauteurDeTexte(sures));
    const relues = await lireLesHeures({ x: 0, y: dessous, largeur: Math.max(1, gaucheDeLaGrille), hauteur: Math.max(1, bas - dessous) });
    heures = [...sures, ...relues.filter((m) => m.confiance >= CONFIANCE_MIN)];
  }
  const etiquettes = etiquettesDe(heures, gaucheDeLaGrille);
  if (etiquettes.length < 3) return { ok: false, raison: "aucun-cours" };

  const pas = mediane(etiquettes.slice(1).map((e, i) => e.y - (etiquettes[i]?.y ?? 0)));
  const periode = dureeDePeriode(etiquettes);
  // Le texte d'une heure est un peu plus bas que le trait qui ouvre sa ligne.
  const hautDeLigne = etiquettes.map((e) => e.y - 0.26 * pas);
  const bas = (hautDeLigne.at(-1) ?? 0) + pas;
  const tops = [...hautDeLigne, bas];
  // Une ligne dont l'heure suivante est toute proche est une pause, pas une période.
  const estPause = etiquettes.map((e, i) => {
    const suivante = etiquettes[i + 1];
    return suivante !== undefined && suivante.minute - e.minute <= PAUSE_MAX_MINUTES;
  });

  const plusProche = (valeur: number, indices: readonly number[]): number | null => {
    let meilleur: number | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const i of indices) {
      const d = Math.abs((tops[i] ?? 0) - valeur);
      if (d < distance) {
        distance = d;
        meilleur = i;
      }
    }
    return meilleur !== null && distance <= 0.6 * pas ? meilleur : null;
  };
  const lignes = etiquettes.map((_, i) => i);

  const trouves: CaseLue[] = [];
  entete.colonnes.forEach((colonne: Colonne, i) => {
    const { gauche, droite } = borneDeColonne(entete, i, image.largeur);
    const marge = 0.15 * (droite - gauche);
    const zones = zonesDeLaColonne(
      image,
      gauche + marge,
      droite - marge,
      (tops[0] ?? 0) - 0.5 * pas,
      bas + 0.5 * pas,
      0.5 * pas,
      Math.max(4, Math.round(0.12 * pas)),
    );
    for (const zone of zones) {
      const premierePeriode = plusProche(
        zone.haut,
        lignes.filter((k) => !estPause[k]),
      );
      if (premierePeriode === null) continue;
      const fin = plusProche(
        zone.bas,
        lignes.map((k) => k + 1).filter((k) => k > premierePeriode && k <= etiquettes.length),
      );
      if (fin === null) continue;
      // La dernière période de la case est celle qui précède la ligne où elle se termine, hors pause.
      let derniere = fin - 1;
      while (derniere > premierePeriode && estPause[derniere] === true) derniere -= 1;
      const debut = Math.min(premierePeriode, derniere);
      const minuteDebut = etiquettes[debut]?.minute;
      const minuteDerniere = etiquettes[derniere]?.minute;
      if (minuteDebut === undefined || minuteDerniere === undefined) continue;
      const suivante = etiquettes[derniere + 1]?.minute;
      const minuteFin = suivante === undefined ? minuteDerniere + periode : Math.min(minuteDerniere + periode, suivante);

      const dedans = morceaux.filter((m) => {
        const centre = m.x + m.largeur / 2;
        return centre >= gauche && centre < droite && m.haut >= zone.haut - 2 && m.haut <= zone.bas + 2;
      });
      const titre = titreDeLaCase(lignesDe(dedans).map((l) => l.texte));
      const boite = { x: gauche, y: zone.haut, largeur: droite - gauche, hauteur: zone.bas - zone.haut };
      trouves.push({ jour: colonne.jour, debutMinute: minuteDebut, finMinute: minuteFin, titre, boite });
    }
  });

  const vus = new Set<string>();
  const uniques = trouves.filter((c) => {
    const cle = `${String(c.jour)}|${String(c.debutMinute)}|${String(c.finMinute)}|${c.titre}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
  if (uniques.length === 0) return { ok: false, raison: "aucun-cours" };

  const gardes = [...uniques].sort((a, b) => a.jour - b.jour || a.debutMinute - b.debutMinute).slice(0, MAX_COURS);
  if (lireCase !== undefined) {
    // Une case après l'autre : le moteur de reconnaissance ne fait qu'une lecture à la fois.
    for (const c of gardes) {
      const titre = titreDeLaCase(await lireCase(c.boite));
      if (titre !== "") c.titre = titre;
    }
  }
  const sansTitre = gardes.filter((c) => c.titre === "").length;
  const avertissements: AvertissementImport[] = [
    { code: "pdf-chaque-semaine", nombre: gardes.length },
    { code: "image-reconnue", nombre: gardes.length },
    { code: "image-fins-devinees", nombre: periode },
  ];
  if (sansTitre > 0) avertissements.push({ code: "pdf-sans-titre", nombre: sansTitre });
  if (uniques.length > MAX_COURS) avertissements.push({ code: "trop-d-evenements", nombre: uniques.length - MAX_COURS });
  return { ok: true, evenements: gardes.map(evenementDe), journeesEntieres: [], avertissements };
}
