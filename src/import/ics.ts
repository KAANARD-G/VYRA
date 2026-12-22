/**
 * Lecture d'un calendrier ICS (brief, section 4.3). TypeScript pur : pas de React, pas de réseau.
 * La bibliothèque `ts-ics` lit le format ; ce fichier le traduit dans nos événements, en heure de Zurich.
 *
 * - Une journée entière n'est pas un cours : elle est rendue à part, la personne dit ce que c'est.
 * - Un cours qui se répète chaque semaine reste un seul événement répété. Les autres répétitions
 *   sont développées jour par jour, sur une durée limitée.
 * - Les heures sans fuseau sont lues comme des heures de Zurich.
 * - Les textes importés restent du texte : l'interface les affiche sans jamais les lire comme du HTML.
 */

import { convertIcsCalendar, extendByRecurrenceRule } from "ts-ics";
import type { IcsDateObject, IcsEvent, IcsRecurrenceRule } from "ts-ics";

import { ajouterJours, instantLocal, jourDeSemaine, versHeureLocale } from "../placement/index.ts";
import type { Jour } from "../placement/index.ts";
import type { EvenementStocke } from "../donnees/types.ts";

export const TAILLE_MAX_ICS_OCTETS = 2 * 1024 * 1024;
/** Au-delà, on s'arrête : un horaire d'étudiant tient largement en dessous. */
export const MAX_EVENEMENTS_IMPORTES = 2000;
const MAX_TITRE = 100;
const MAX_UID = 120;
const MINUTES_PAR_JOUR = 24 * 60;
/** Les répétitions qui ne sont pas « chaque semaine » sont développées sur cette durée au plus. */
const HORIZON_JOURS = 400;
const MS_PAR_JOUR = MINUTES_PAR_JOUR * 60_000;

export type RaisonRefusICS =
  | "vide"
  | "pas-un-calendrier"
  | "trop-gros"
  | "illisible"
  | "aucun-evenement"
  // Les PDF : pas un PDF, protégé par un mot de passe, une image sans texte, aucun horaire reconnu.
  | "pas-un-pdf"
  | "pdf-protege"
  | "image"
  | "aucun-cours";

export interface EvenementImporte {
  readonly evenement: EvenementStocke;
  /** Le titre contient un mot comme « examen » ou « test » : on le propose comme examen, la personne confirme. */
  readonly examenSuggere: boolean;
}

export interface JourneeEntiereImportee {
  readonly id: string;
  readonly titre: string;
  readonly debut: Jour;
  /** Dernier jour compris. */
  readonly fin: Jour;
}

export type CodeAvertissement =
  | "fuseau-inconnu"
  | "coupe-a-minuit"
  | "duree-nulle"
  | "trop-d-evenements"
  | "repetition-developpee"
  | "plusieurs-jours"
  | "annule"
  // Les PDF : pas de dates, un horaire sans jour, un cours sans titre.
  | "pdf-chaque-semaine"
  | "pdf-sans-jour"
  | "pdf-sans-titre"
  // Les images : le texte est reconnu par un programme, les heures de fin sont devinées.
  | "image-reconnue"
  | "image-fins-devinees";

export interface AvertissementImport {
  readonly code: CodeAvertissement;
  readonly nombre: number;
}

export interface LectureICS {
  readonly evenements: readonly EvenementImporte[];
  readonly journeesEntieres: readonly JourneeEntiereImportee[];
  readonly avertissements: readonly AvertissementImport[];
}

export type ResultatICS = ({ readonly ok: true } & LectureICS) | { readonly ok: false; readonly raison: RaisonRefusICS };

// --- Normalisation du texte avant lecture ---------------------------------------------------------

/** Noms de fuseau de Windows qui suivent les mêmes règles que Zurich (heure d'Europe centrale). */
const FUSEAUX_WINDOWS = ["W. Europe Standard Time", "Central Europe Standard Time", "Central European Standard Time", "Romance Standard Time"];

const LIGNE_HEURE = /^(DTSTART|DTEND|RECURRENCE-ID|EXDATE|RDATE)((?:;[^:]*)?):(\d{8}T\d{6}(?:,\d{8}T\d{6})*)\s*$/i;

/** Rend le texte lisible par la bibliothèque : retours à la ligne, fuseaux de Windows, heures sans fuseau. */
export function normaliserTexte(texte: string): string {
  const sansMarque = texte.startsWith("\uFEFF") ? texte.slice(1) : texte;
  return sansMarque
    .split(/\r\n|\r|\n/)
    .map((ligne) => {
      let propre = ligne;
      for (const nom of FUSEAUX_WINDOWS) propre = propre.replaceAll(`TZID=${nom}`, "TZID=Europe/Zurich").replaceAll(`TZID="${nom}"`, "TZID=Europe/Zurich");
      const m = LIGNE_HEURE.exec(propre);
      if (m !== null) {
        const [, nom = "", parametres = "", valeur = ""] = m;
        if (!/TZID=/i.test(parametres) && !/VALUE=DATE(?!-)/i.test(parametres)) propre = `${nom}${parametres};TZID=Europe/Zurich:${valeur}`;
      }
      return propre;
    })
    .join("\r\n");
}

// --- Petits outils -------------------------------------------------------------------------------

/** Une empreinte courte et stable, pour fabriquer un identifiant sans garder le texte d'origine. */
export function empreinte(texte: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texte.length; i++) {
    const c = texte.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function nettoyerTitre(brut: string | undefined): string {
  // eslint-disable-next-line no-control-regex
  const sansControle = (brut ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  return sansControle.length > MAX_TITRE ? `${sansControle.slice(0, MAX_TITRE - 1)}…` : sansControle;
}

const sansAccents = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const MOT_EXAMEN = /(^|[^a-z])(examens?|exam|tests?|controles?|epreuves?)([^a-z]|$)/;

/** Brief 4.2 : examen, exam, test, contrôle, épreuve. */
export function ressembleAUnExamen(titre: string): boolean {
  return MOT_EXAMEN.test(sansAccents(titre));
}

function fuseauConnu(nom: string): boolean {
  try {
    new Intl.DateTimeFormat("fr-CH", { timeZone: nom });
    return true;
  } catch {
    return false;
  }
}

const jourUtc = (d: Date): Jour => d.toISOString().slice(0, 10);

interface Heure {
  readonly jour: Jour;
  readonly minute: number;
  readonly fuseauInconnu: boolean;
}

/** Jour et minute à Zurich d'une date de calendrier. */
function heureDe(d: IcsDateObject): Heure {
  if (d.local !== undefined && !fuseauConnu(d.local.timezone)) {
    // La bibliothèque met l'heure « du mur » dans `local.date`, lue comme UTC.
    return { jour: jourUtc(d.local.date), minute: d.local.date.getUTCHours() * 60 + d.local.date.getUTCMinutes(), fuseauInconnu: true };
  }
  return { ...versHeureLocale(d.date.getTime()), fuseauInconnu: false };
}

const JOURS_ICS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;

/** La date de fin d'un événement, ou `null` s'il n'en a pas (il a alors une durée). */
function finDe(e: IcsEvent): IcsDateObject | null {
  return "end" in e ? (e.end ?? null) : null;
}

function dureeEnMs(e: IcsEvent): number | null {
  const fin = finDe(e);
  if (fin !== null) return fin.date.getTime() - e.start.date.getTime();
  const d = "duration" in e ? e.duration : undefined;
  if (d !== undefined && d !== null) {
    const ms = (((d.weeks ?? 0) * 7 + (d.days ?? 0)) * 24 * 3600 + (d.hours ?? 0) * 3600 + (d.minutes ?? 0) * 60 + (d.seconds ?? 0)) * 1000;
    return d.before === true ? -ms : ms;
  }
  return null;
}

/** Les jours de la semaine d'une règle « chaque semaine », ou `null` si la règle est plus compliquée. */
function reglePourChaqueSemaine(regle: IcsRecurrenceRule, jourDuDebut: number): number[] | null {
  if (regle.frequency !== "WEEKLY") return null;
  if ((regle.interval ?? 1) !== 1) return null;
  const autres = [regle.bySecond, regle.byMinute, regle.byHour, regle.byMonthday, regle.byYearday, regle.byWeekNo, regle.byMonth, regle.bySetPos];
  if (autres.some((a) => a !== undefined && a.length > 0)) return null;
  if (regle.byDay === undefined || regle.byDay.length === 0) return [jourDuDebut];
  const indices: number[] = [];
  for (const j of regle.byDay) {
    if (j.occurrence !== undefined) return null;
    const i = JOURS_ICS.indexOf(j.day);
    if (i < 0) return null;
    indices.push(i);
  }
  return [...new Set(indices)].sort((a, b) => a - b);
}

/** Le dernier jour d'une répétition limitée par COUNT : on compte les jours de la semaine un à un. */
function dernierJourAvecCompte(premier: Jour, jours: readonly number[], compte: number): Jour {
  let restant = compte;
  const lundiDepart = ajouterJours(premier, -jourDeSemaine(premier));
  let dernier = premier;
  for (let semaine = 0; semaine < 600 && restant > 0; semaine++) {
    for (const j of jours) {
      const jour = ajouterJours(lundiDepart, semaine * 7 + j);
      if (jour < premier) continue;
      dernier = jour;
      restant -= 1;
      if (restant === 0) break;
    }
  }
  return dernier;
}

// --- Lecture --------------------------------------------------------------------------------------

class Compteur {
  private readonly valeurs = new Map<CodeAvertissement, number>();
  ajouter(code: CodeAvertissement, n = 1): void {
    this.valeurs.set(code, (this.valeurs.get(code) ?? 0) + n);
  }
  liste(): AvertissementImport[] {
    return [...this.valeurs].map(([code, nombre]) => ({ code, nombre }));
  }
}

function identifiantsDe(uid: string): { idOrigine: string; base: string } {
  const idOrigine = uid.length > MAX_UID ? uid.slice(0, MAX_UID) : uid;
  return { idOrigine, base: `ics:${empreinte(uid)}` };
}

/**
 * Lit un calendrier.
 * @param maintenant instant actuel en millisecondes : il borne le développement des répétitions compliquées.
 */
export function lireICS(texte: string, maintenant: number): ResultatICS {
  if (texte.trim() === "") return { ok: false, raison: "vide" };
  if (texte.length > TAILLE_MAX_ICS_OCTETS) return { ok: false, raison: "trop-gros" };
  if (!/^\s*BEGIN:VCALENDAR/i.test(texte.replace(/^\uFEFF/, ""))) return { ok: false, raison: "pas-un-calendrier" };

  let calendrier: ReturnType<typeof convertIcsCalendar>;
  try {
    calendrier = convertIcsCalendar(undefined, normaliserTexte(texte));
  } catch {
    // Le message de la bibliothèque peut citer une ligne du calendrier : on ne le garde pas.
    return { ok: false, raison: "illisible" };
  }

  const avertissements = new Compteur();
  const evenements: EvenementImporte[] = [];
  const journees = new Map<string, JourneeEntiereImportee>();
  const evenementsIcs = calendrier.events ?? [];
  if (evenementsIcs.length === 0) return { ok: false, raison: "aucun-evenement" };

  const horizon = maintenant + HORIZON_JOURS * MS_PAR_JOUR;
  const exceptionsParUid = new Map<string, Jour[]>();
  const surcharges = evenementsIcs.filter((e) => e.recurrenceId !== undefined);
  for (const s of surcharges) {
    if (s.recurrenceId === undefined) continue;
    const liste = exceptionsParUid.get(s.uid) ?? [];
    liste.push(heureDe(s.recurrenceId.value).jour);
    exceptionsParUid.set(s.uid, liste);
  }

  const ajouter = (e: EvenementStocke): void => {
    if (evenements.length >= MAX_EVENEMENTS_IMPORTES) {
      avertissements.ajouter("trop-d-evenements");
      return;
    }
    const examenSuggere = ressembleAUnExamen(e.titre);
    evenements.push({ evenement: examenSuggere ? { ...e, type: "examen" } : e, examenSuggere });
  };

  for (const e of evenementsIcs) {
    if (e.status === "CANCELLED") {
      avertissements.ajouter("annule");
      continue;
    }
    const titre = nettoyerTitre(e.summary);
    const { idOrigine, base } = identifiantsDe(e.uid);

    // Journée entière : on demande ce que c'est.
    if (e.start.type === "DATE") {
      const debut = jourUtc(e.start.date);
      const finDate = finDe(e);
      const finExclue = finDate !== null ? jourUtc(finDate.date) : ajouterJours(debut, 1);
      const fin = finExclue > debut ? ajouterJours(finExclue, -1) : debut;
      const id = `${base}:${debut}`;
      if (!journees.has(id)) journees.set(id, { id, titre, debut, fin });
      continue;
    }

    const duree = dureeEnMs(e);
    const depart = heureDe(e.start);
    if (depart.fuseauInconnu) avertissements.ajouter("fuseau-inconnu");
    if (duree === null || duree <= 0) {
      avertissements.ajouter("duree-nulle");
      continue;
    }
    const arrivee = heureDe({ ...e.start, date: new Date(e.start.date.getTime() + duree), ...(e.start.local === undefined ? {} : { local: { ...e.start.local, date: new Date(e.start.local.date.getTime() + duree) } }) });
    let finMinute: number;
    if (arrivee.jour === depart.jour) finMinute = arrivee.minute;
    else if (arrivee.jour === ajouterJours(depart.jour, 1) && arrivee.minute === 0) finMinute = MINUTES_PAR_JOUR;
    else if (arrivee.jour === ajouterJours(depart.jour, 1)) {
      avertissements.ajouter("coupe-a-minuit");
      finMinute = MINUTES_PAR_JOUR;
    } else {
      // Plusieurs jours de suite : ce n'est pas un cours, on demande.
      avertissements.ajouter("plusieurs-jours");
      const id = `${base}:${depart.jour}`;
      if (!journees.has(id)) journees.set(id, { id, titre, debut: depart.jour, fin: arrivee.jour });
      continue;
    }
    if (finMinute <= depart.minute) {
      avertissements.ajouter("duree-nulle");
      continue;
    }

    const gabarit = {
      type: "cours" as const,
      titre,
      debutMinute: depart.minute,
      finMinute,
      source: "ics" as const,
    };
    const uneFois = (jour: Jour, suffixe: string, origine: string): EvenementStocke => ({
      id: `${base}${suffixe}`,
      ...gabarit,
      repetition: "aucune",
      jourIndex: jourDeSemaine(jour),
      date: jour,
      depuis: null,
      jusquau: null,
      exceptions: [],
      idOrigine: origine,
    });

    // Une occurrence déplacée : un événement unique à sa nouvelle place.
    if (e.recurrenceId !== undefined) {
      const jourInitial = heureDe(e.recurrenceId.value).jour;
      ajouter(uneFois(depart.jour, `@${jourInitial}`, `${idOrigine}#${jourInitial}`.slice(0, MAX_UID + 12)));
      continue;
    }

    const exceptions = [...(exceptionsParUid.get(e.uid) ?? []), ...(e.exceptionDates ?? []).map((d) => heureDe(d).jour)];
    const regle = e.recurrenceRule;
    if (regle === undefined) {
      ajouter(uneFois(depart.jour, "", idOrigine));
      continue;
    }

    const jours = reglePourChaqueSemaine(regle, jourDeSemaine(depart.jour));
    if (jours !== null) {
      let jusquau: Jour | null = null;
      if (regle.until !== undefined) {
        const fin = heureDe(regle.until);
        jusquau = regle.until.type === "DATE" || instantLocal(fin.jour, depart.minute) <= regle.until.date.getTime() ? fin.jour : ajouterJours(fin.jour, -1);
      } else if (regle.count !== undefined) {
        jusquau = dernierJourAvecCompte(depart.jour, jours, regle.count);
      }
      for (const j of jours) {
        const suffixe = jours.length > 1 ? `:${String(j)}` : "";
        ajouter({
          id: `${base}${suffixe}`,
          ...gabarit,
          repetition: "hebdomadaire",
          jourIndex: j,
          date: null,
          depuis: depart.jour,
          jusquau,
          exceptions: [...new Set(exceptions)].sort(),
          idOrigine,
        });
      }
      continue;
    }

    // Une autre répétition (tous les 15 jours, tous les mois…) : on la développe, sur une durée limitée.
    avertissements.ajouter("repetition-developpee");
    const fin = regle.until !== undefined ? Math.min(regle.until.date.getTime(), horizon) : horizon;
    let occurrences: Date[];
    try {
      occurrences = extendByRecurrenceRule(regle, { start: e.start.date, end: new Date(fin) });
    } catch {
      avertissements.ajouter("duree-nulle");
      continue;
    }
    const vus = new Set<Jour>();
    for (const instant of occurrences.slice(0, 500)) {
      const jour = versHeureLocale(instant.getTime()).jour;
      if (exceptions.includes(jour) || vus.has(jour)) continue;
      vus.add(jour);
      ajouter(uneFois(jour, `@${jour}`, `${idOrigine}#${jour}`.slice(0, MAX_UID + 12)));
    }
  }

  evenements.sort((a, b) => {
    const ja = a.evenement.date ?? a.evenement.depuis ?? "";
    const jb = b.evenement.date ?? b.evenement.depuis ?? "";
    return ja === jb ? a.evenement.debutMinute - b.evenement.debutMinute : ja < jb ? -1 : 1;
  });
  return {
    ok: true,
    evenements,
    journeesEntieres: [...journees.values()].sort((a, b) => (a.debut < b.debut ? -1 : 1)),
    avertissements: avertissements.liste(),
  };
}
