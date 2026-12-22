/**
 * Lecture d'un horaire en PDF, à partir du texte et de sa place sur la page. TypeScript pur : pas de React,
 * pas de réseau, pas de bibliothèque PDF (elle est dans `pdf.ts`). Ce fichier se teste donc avec des listes de
 * morceaux de texte inventées.
 *
 * Un PDF d'horaire n'a pas de format fixe. On reconnaît deux mises en page courantes, et la personne vérifie
 * toujours l'aperçu avant d'enregistrer :
 *
 * - Grille : une ligne d'en-tête avec les jours en colonnes. Chaque cours porte son horaire (« 08:15 - 10:00 »)
 *   dans la colonne de son jour, ou bien l'horaire est écrit à gauche de la ligne et les cours sont dans les colonnes.
 * - Liste : un titre de jour (« Lundi »), puis un cours par ligne avec son horaire, ou « Lundi 08:15-10:00 Cours ».
 *
 * Un PDF n'a pas de dates fiables : chaque cours est lu comme « chaque semaine ». Les heures sont des heures de Zurich.
 */

import type { EvenementStocke } from "../donnees/types.ts";
import { empreinte, ressembleAUnExamen, type AvertissementImport, type EvenementImporte, type LectureICS } from "./ics.ts";

/** Un morceau de texte du PDF. `haut` grandit vers le bas de la page, comme à l'écran. */
export interface MorceauTexte {
  readonly texte: string;
  readonly x: number;
  readonly haut: number;
  readonly largeur: number;
  readonly hauteur: number;
  readonly page: number;
}

export const MAX_COURS_PDF = 500;
const MAX_TITRE = 100;
/** Un cours qui dure plus que cela n'est pas un cours : c'est probablement une date ou un numéro. */
const DUREE_MAX_MINUTES = 12 * 60;

// --- Jours -----------------------------------------------------------------------------------------

const JOURS: Readonly<Record<string, number>> = {
  lundi: 0,
  lun: 0,
  monday: 0,
  mon: 0,
  montag: 0,
  mardi: 1,
  mar: 1,
  tuesday: 1,
  tue: 1,
  tues: 1,
  dienstag: 1,
  mercredi: 2,
  mer: 2,
  wednesday: 2,
  wed: 2,
  mittwoch: 2,
  jeudi: 3,
  jeu: 3,
  thursday: 3,
  thu: 3,
  thur: 3,
  thurs: 3,
  donnerstag: 3,
  vendredi: 4,
  ven: 4,
  friday: 4,
  fri: 4,
  freitag: 4,
  samedi: 5,
  sam: 5,
  saturday: 5,
  sat: 5,
  samstag: 5,
  dimanche: 6,
  dim: 6,
  sunday: 6,
  sun: 6,
  sonntag: 6,
};

const sansAccents = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** 0 pour lundi, 6 pour dimanche, ou `null` si le mot n'est pas un jour. */
export function jourDuMot(mot: string): number | null {
  const propre = sansAccents(mot).replace(/[.,:;]+$/u, "");
  return Object.hasOwn(JOURS, propre) ? (JOURS[propre] ?? null) : null;
}

// --- Heures ----------------------------------------------------------------------------------------

export interface PlageHoraire {
  readonly debutMinute: number;
  readonly finMinute: number;
  /** Où elle se trouve dans le texte de la ligne. */
  readonly indice: number;
  readonly longueur: number;
}

const HEURE = String.raw`(\d{1,2})(?:\s?([h:.])\s?(\d{2})?)?`;
const PLAGE = new RegExp(String.raw`(?<![\d.:])${HEURE}\s*(?:-|–|—|à)\s*${HEURE}(?!\d)`, "gu");

interface CoteHeure {
  readonly heure: number;
  readonly marque: string | undefined;
  readonly minutes: number | undefined;
}

function enMinutes(c: CoteHeure, autre: CoteHeure): number | null {
  const { heure, marque, minutes } = c;
  if (heure > 23) return null;
  if (marque === undefined) return minutes === undefined && autre.marque !== undefined ? heure * 60 : null;
  if (marque === "h") return minutes === undefined ? heure * 60 : minutes < 60 ? heure * 60 + minutes : null;
  if (minutes === undefined || minutes > 59) return null;
  // « 10.03 - 12.03 » est une date : avec un point, seuls les quarts d'heure et les multiples de cinq passent.
  if (marque === "." && minutes % 5 !== 0) return null;
  return heure * 60 + minutes;
}

/** Les plages « 08:15 - 10:00 », « 8h15–10h » ou « 08.15 - 10.00 » d'une ligne. Une date comme « 10.03 - 12.03 » est refusée. */
export function plagesDe(texte: string): PlageHoraire[] {
  const resultat: PlageHoraire[] = [];
  for (const m of texte.matchAll(PLAGE)) {
    const debut: CoteHeure = { heure: Number(m[1]), marque: m[2], minutes: m[3] === undefined ? undefined : Number(m[3]) };
    const fin: CoteHeure = { heure: Number(m[4]), marque: m[5], minutes: m[6] === undefined ? undefined : Number(m[6]) };
    // Deux nombres sans aucune marque (« 10-12 ») ne sont pas des heures.
    if (debut.marque === undefined && fin.marque === undefined) continue;
    const d = enMinutes(debut, fin);
    const f = enMinutes(fin, debut);
    if (d === null || f === null || f <= d || f - d > DUREE_MAX_MINUTES) continue;
    resultat.push({ debutMinute: d, finMinute: f, indice: m.index, longueur: m[0].length });
  }
  return resultat;
}

// --- Lignes ----------------------------------------------------------------------------------------

interface Portion {
  readonly debut: number;
  readonly fin: number;
  readonly x: number;
  readonly largeur: number;
}

export interface Ligne {
  readonly page: number;
  readonly haut: number;
  readonly hauteur: number;
  readonly morceaux: readonly MorceauTexte[];
  readonly texte: string;
  readonly portions: readonly Portion[];
}

function construireLigne(morceaux: readonly MorceauTexte[]): Ligne {
  const tries = [...morceaux].sort((a, b) => a.x - b.x);
  let texte = "";
  const portions: Portion[] = [];
  let precedent: MorceauTexte | null = null;
  for (const m of tries) {
    if (precedent !== null) {
      const ecart = m.x - (precedent.x + precedent.largeur);
      if (ecart > 0.15 * Math.max(m.hauteur, 1) && !texte.endsWith(" ") && !m.texte.startsWith(" ")) texte += " ";
    }
    portions.push({ debut: texte.length, fin: texte.length + m.texte.length, x: m.x, largeur: m.largeur });
    texte += m.texte;
    precedent = m;
  }
  const premier = tries[0];
  return {
    page: premier?.page ?? 0,
    haut: tries.reduce((somme, m) => somme + m.haut, 0) / Math.max(tries.length, 1),
    hauteur: Math.max(...tries.map((m) => m.hauteur), 1),
    morceaux: tries,
    texte,
    portions,
  };
}

/** Regroupe les morceaux qui sont sur la même ligne de la même page, de haut en bas. */
export function lignesDe(morceaux: readonly MorceauTexte[]): Ligne[] {
  const pages = new Map<number, MorceauTexte[]>();
  for (const m of morceaux) {
    if (m.texte.trim() === "") continue;
    pages.set(m.page, [...(pages.get(m.page) ?? []), m]);
  }
  const lignes: Ligne[] = [];
  for (const numero of [...pages.keys()].sort((a, b) => a - b)) {
    const liste = [...(pages.get(numero) ?? [])].sort((a, b) => a.haut - b.haut || a.x - b.x);
    let groupe: MorceauTexte[] = [];
    let ancre = 0;
    let hauteurAncre = 1;
    for (const m of liste) {
      if (groupe.length > 0 && Math.abs(m.haut - ancre) > Math.max(1.5, 0.5 * Math.max(m.hauteur, hauteurAncre))) {
        lignes.push(construireLigne(groupe));
        groupe = [];
      }
      if (groupe.length === 0) {
        ancre = m.haut;
        hauteurAncre = m.hauteur;
      }
      groupe.push(m);
    }
    if (groupe.length > 0) lignes.push(construireLigne(groupe));
  }
  return lignes;
}

/** Où se trouve, sur la page, le caractère `indice` du texte d'une ligne. */
export function xDe(ligne: Ligne, indice: number): number {
  const p = ligne.portions.find((q) => indice >= q.debut && indice < Math.max(q.fin, q.debut + 1)) ?? ligne.portions.at(-1);
  if (p === undefined) return 0;
  const longueur = Math.max(p.fin - p.debut, 1);
  return p.x + ((indice - p.debut) / longueur) * p.largeur;
}

// --- En-têtes de colonnes ----------------------------------------------------------------------------

export interface Colonne {
  readonly jour: number;
  readonly gauche: number;
  readonly centre: number;
}

export interface Entete {
  readonly page: number;
  readonly haut: number;
  readonly colonnes: readonly Colonne[];
  /** Largeur typique d'une colonne. */
  readonly largeur: number;
}

function jetonsDe(ligne: Ligne): { mot: string; indice: number }[] {
  return [...ligne.texte.matchAll(/\S+/gu)].map((m) => ({ mot: m[0], indice: m.index }));
}

/** Une ligne qui nomme au moins trois jours différents et ne contient aucune heure est un en-tête de grille. */
export function enteteDe(ligne: Ligne): Entete | null {
  if (plagesDe(ligne.texte).length > 0) return null;
  const colonnes: Colonne[] = [];
  for (const { mot, indice } of jetonsDe(ligne)) {
    const jour = jourDuMot(mot);
    if (jour === null || colonnes.some((c) => c.jour === jour)) continue;
    colonnes.push({ jour, gauche: xDe(ligne, indice), centre: xDe(ligne, indice + mot.length / 2) });
  }
  if (colonnes.length < 3) return null;
  colonnes.sort((a, b) => a.centre - b.centre);
  const ecarts = colonnes.slice(1).map((c, i) => c.centre - (colonnes[i]?.centre ?? 0));
  const largeur = [...ecarts].sort((a, b) => a - b)[Math.floor(ecarts.length / 2)] ?? 0;
  return { page: ligne.page, haut: ligne.haut, colonnes, largeur };
}

/** La colonne d'un texte : la plus proche par son centre ou par son bord gauche. */
export function colonneDe(entete: Entete, gauche: number, centre: number): Colonne | null {
  let meilleure: Colonne | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const c of entete.colonnes) {
    const d = Math.min(Math.abs(centre - c.centre), Math.abs(gauche - c.gauche));
    if (d < distance) {
      distance = d;
      meilleure = c;
    }
  }
  return meilleure;
}

// --- Titres ----------------------------------------------------------------------------------------

export function nettoyerTitre(brut: string): string {
  const propre = brut
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/gu, " ")
    .replace(/^[\s|•·:;,\-–—/()]+|[\s|•·:;,\-–—/]+$/gu, "")
    .trim();
  if (/^[\d\s.:h-]*$/u.test(propre)) return "";
  return propre.length > MAX_TITRE ? `${propre.slice(0, MAX_TITRE - 1)}…` : propre;
}

/** Le texte d'une ligne, sans l'horaire ni les noms de jours. */
function titreDeLaLigne(texte: string): string {
  const sansHoraire = texte.replace(PLAGE, " ");
  const mots = sansHoraire.split(/\s+/u).filter((mot) => mot !== "" && jourDuMot(mot) === null);
  return nettoyerTitre(mots.join(" "));
}

// --- Lecture ---------------------------------------------------------------------------------------

export interface CoursTrouve {
  readonly jour: number;
  readonly debutMinute: number;
  readonly finMinute: number;
  readonly titre: string;
}

export type ResultatLecturePDF = ({ readonly ok: true } & LectureICS) | { readonly ok: false; readonly raison: "image" | "aucun-cours" };

export function evenementDe(c: CoursTrouve): EvenementImporte {
  const id = `pdf-${empreinte(`${String(c.jour)}|${String(c.debutMinute)}|${String(c.finMinute)}|${c.titre}`)}`;
  const evenement: EvenementStocke = {
    id,
    type: "cours",
    titre: c.titre,
    repetition: "hebdomadaire",
    jourIndex: c.jour,
    date: null,
    debutMinute: c.debutMinute,
    finMinute: c.finMinute,
    depuis: null,
    jusquau: null,
    exceptions: [],
    // « ics » veut dire « importé » : le remplacement et l'aperçu sont les mêmes que pour un calendrier.
    source: "ics",
    idOrigine: id,
  };
  return { evenement, examenSuggere: ressembleAUnExamen(c.titre) };
}

/** Le texte des morceaux d'une ligne qui tombent dans la colonne `colonne` de l'en-tête. */
function texteDeLaColonne(ligne: Ligne, entete: Entete, colonne: Colonne): string {
  const morceaux = ligne.morceaux.filter((m) => {
    const c = colonneDe(entete, m.x, m.x + m.largeur / 2);
    return c?.jour === colonne.jour;
  });
  return morceaux
    .map((m) => m.texte)
    .join(" ")
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * Lit les cours d'un PDF d'horaire. `morceaux` vient de `pdf.ts` ; `pagesSansTexte` dit combien de pages n'avaient
 * aucun texte (une image ou un scan).
 */
export function lireMorceaux(morceaux: readonly MorceauTexte[]): ResultatLecturePDF {
  const lignes = lignesDe(morceaux);
  if (lignes.length === 0) return { ok: false, raison: "image" };

  const entetes = lignes.map(enteteDe).filter((e): e is Entete => e !== null);
  const trouves: CoursTrouve[] = [];
  let sansJour = 0;
  let sansTitre = 0;
  let jourCourant: number | null = null;

  const garder = (jour: number, plage: PlageHoraire, titre: string): void => {
    if (titre === "") sansTitre += 1;
    trouves.push({ jour, debutMinute: plage.debutMinute, finMinute: plage.finMinute, titre });
  };

  lignes.forEach((ligne, i) => {
    const plages = plagesDe(ligne.texte);
    const entete = entetes.findLast((e) => e.page === ligne.page && e.haut < ligne.haut) ?? null;

    if (plages.length === 0) {
      // Un titre de jour (« Lundi », « Lundi 15 mars ») ouvre une liste.
      const premier = jetonsDe(ligne)[0];
      const jour = premier === undefined ? null : jourDuMot(premier.mot);
      if (jour !== null && enteteDe(ligne) === null) jourCourant = jour;
      return;
    }

    const premiere = plages[0];
    if (entete !== null && premiere !== undefined) {
      const bordDroit = xDe(ligne, premiere.indice + premiere.longueur - 1);
      const premiereColonne = entete.colonnes[0];
      // Un horaire qui finit avant la première colonne est une étiquette de ligne.
      const enEtiquette = premiereColonne !== undefined && plages.length === 1 && bordDroit < premiereColonne.gauche;
      if (enEtiquette) {
        // L'horaire est écrit à gauche : les cours de la ligne sont dans les colonnes, jusqu'à l'horaire suivant.
        const suivante = lignes.findIndex((l, k) => k > i && l.page === ligne.page && plagesDe(l.texte).length > 0);
        const fin = suivante < 0 ? lignes.length : suivante;
        const region = lignes.slice(i, fin).filter((l) => l.page === ligne.page && l.haut - ligne.haut < 6 * ligne.hauteur);
        for (const colonne of entete.colonnes) {
          const textes = region.map((l) => texteDeLaColonne(l, entete, colonne).replace(PLAGE, " ")).filter((t) => nettoyerTitre(t) !== "");
          const titre = nettoyerTitre(textes[0] ?? "");
          if (textes.length > 0) garder(colonne.jour, premiere, titre);
        }
        return;
      }

      // Chaque cours porte son horaire, dans la colonne de son jour.
      for (const plage of plages) {
        const gauche = xDe(ligne, plage.indice);
        const centre = xDe(ligne, plage.indice + plage.longueur / 2);
        const colonne = colonneDe(entete, gauche, centre);
        if (colonne === null) {
          sansJour += 1;
          continue;
        }
        let titre = nettoyerTitre(texteDeLaColonne(ligne, entete, colonne).replace(PLAGE, " "));
        if (titre === "") {
          // Le titre est sur la ligne d'après (ou d'avant), dans la même colonne, sans autre horaire.
          const voisines = [lignes[i + 1], lignes[i + 2], lignes[i - 1]];
          for (const v of voisines) {
            if (v?.page !== ligne.page || Math.abs(v.haut - ligne.haut) > 3 * ligne.hauteur) continue;
            if (plagesDe(v.texte).length > 0) continue;
            titre = nettoyerTitre(texteDeLaColonne(v, entete, colonne));
            if (titre !== "") break;
          }
        }
        garder(colonne.jour, plage, titre);
      }
      return;
    }

    // Liste : le jour est sur la ligne avant l'horaire, sinon c'est le dernier titre de jour.
    for (const plage of plages) {
      const avant = jetonsDe(ligne)
        .filter((j) => j.indice < plage.indice)
        .map((j) => jourDuMot(j.mot));
      const jour = avant.findLast((j) => j !== null) ?? jourCourant;
      if (jour === null) {
        sansJour += 1;
        continue;
      }
      let titre = titreDeLaLigne(ligne.texte.slice(plage.indice + plage.longueur));
      if (titre === "") titre = titreDeLaLigne(ligne.texte.slice(0, plage.indice));
      if (titre === "") {
        const v = lignes[i + 1];
        if (
          v?.page === ligne.page &&
          plagesDe(v.texte).length === 0 &&
          jetonsDe(v)[0] !== undefined &&
          jourDuMot(jetonsDe(v)[0]?.mot ?? "") === null
        ) {
          titre = titreDeLaLigne(v.texte);
        }
      }
      garder(jour, plage, titre);
    }
  });

  // Un même cours lu deux fois (une semaine A et une semaine B identiques, une page répétée) ne compte qu'une fois.
  const vus = new Set<string>();
  const uniques = trouves.filter((c) => {
    const cle = `${String(c.jour)}|${String(c.debutMinute)}|${String(c.finMinute)}|${c.titre}`;
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  });
  if (uniques.length === 0) return { ok: false, raison: "aucun-cours" };

  const gardes = [...uniques].sort((a, b) => a.jour - b.jour || a.debutMinute - b.debutMinute).slice(0, MAX_COURS_PDF);
  const avertissements: AvertissementImport[] = [{ code: "pdf-chaque-semaine", nombre: gardes.length }];
  if (sansJour > 0) avertissements.push({ code: "pdf-sans-jour", nombre: sansJour });
  if (sansTitre > 0) avertissements.push({ code: "pdf-sans-titre", nombre: sansTitre });
  if (uniques.length > MAX_COURS_PDF) avertissements.push({ code: "trop-d-evenements", nombre: uniques.length - MAX_COURS_PDF });
  return { ok: true, evenements: gardes.map(evenementDe), journeesEntieres: [], avertissements };
}
