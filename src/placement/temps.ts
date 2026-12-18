/**
 * Le temps, sans bibliothèque : l'API Intl du navigateur (ou de Node) connaît le fuseau
 * et le passage à l'heure d'été et d'hiver.
 *
 * Le placement raisonne en heure du mur (celle de l'horloge). Les créneaux se placent entre
 * 07:00 et 21:30, loin des 02:00 à 03:00 où l'heure change : l'heure du mur y est exacte.
 */

import { marque } from "../personnaliser.ts";

import { MINUTES_PAR_JOUR } from "./config.ts";
import type { Jour } from "./types.ts";

const MS_PAR_MINUTE = 60_000;
const MS_PAR_JOUR = MINUTES_PAR_JOUR * MS_PAR_MINUTE;

const FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: marque.fuseau,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const FORME_DU_JOUR = /^(\d{4})-(\d{2})-(\d{2})$/;

function parties(jour: Jour): readonly [number, number, number] {
  const trouve = FORME_DU_JOUR.exec(jour);
  const [, annee, mois, quantieme] = trouve ?? [];
  if (annee === undefined || mois === undefined || quantieme === undefined) {
    throw new RangeError(`Jour invalide, attendu AAAA-MM-JJ : ${jour}`);
  }
  const lu = [Number(annee), Number(mois), Number(quantieme)] as const;
  const controle = new Date(Date.UTC(lu[0], lu[1] - 1, lu[2]));
  if (controle.getUTCFullYear() !== lu[0] || controle.getUTCMonth() !== lu[1] - 1 || controle.getUTCDate() !== lu[2]) {
    throw new RangeError(`Ce jour n'existe pas : ${jour}`);
  }
  return lu;
}

function joursDepuisEpoque(jour: Jour): number {
  const [annee, mois, quantieme] = parties(jour);
  return Math.round(Date.UTC(annee, mois - 1, quantieme) / MS_PAR_JOUR);
}

export function ajouterJours(jour: Jour, nombre: number): Jour {
  const [annee, mois, quantieme] = parties(jour);
  return new Date(Date.UTC(annee, mois - 1, quantieme + nombre)).toISOString().slice(0, 10);
}

export function differenceEnJours(depuis: Jour, jusqua: Jour): number {
  return joursDepuisEpoque(jusqua) - joursDepuisEpoque(depuis);
}

/** 0 pour lundi, 6 pour dimanche. */
export function jourDeSemaine(jour: Jour): number {
  const [annee, mois, quantieme] = parties(jour);
  return (new Date(Date.UTC(annee, mois - 1, quantieme)).getUTCDay() + 6) % 7;
}

export interface HeureLocale {
  readonly jour: Jour;
  /** Minutes depuis minuit, heure locale. */
  readonly minute: number;
}

/** Heure locale d'un instant UTC, arrondie à la minute inférieure. */
export function versHeureLocale(instant: number): HeureLocale {
  const lues = new Map<string, string>();
  for (const partie of FORMAT.formatToParts(new Date(instant))) {
    lues.set(partie.type, partie.value);
  }
  const lire = (cle: string): string => {
    const valeur = lues.get(cle);
    if (valeur === undefined) {
      throw new Error(`Le formateur de dates n'a pas rendu « ${cle} ».`);
    }
    return valeur;
  };
  return {
    jour: `${lire("year")}-${lire("month")}-${lire("day")}`,
    minute: Number(lire("hour")) * 60 + Number(lire("minute")),
  };
}

/** Écart entre l'heure locale et l'heure UTC à cet instant, en millisecondes. */
function decalage(instant: number): number {
  const locale = versHeureLocale(instant);
  const [annee, mois, quantieme] = parties(locale.jour);
  const lectureEnUtc = Date.UTC(annee, mois - 1, quantieme) + locale.minute * MS_PAR_MINUTE;
  return lectureEnUtc - Math.floor(instant / MS_PAR_MINUTE) * MS_PAR_MINUTE;
}

/**
 * Instant UTC d'une heure locale. Une heure qui n'existe pas (le saut de 02:00 à 03:00
 * au printemps) est décalée d'une heure plus tard. Une heure qui existe deux fois
 * (automne) prend sa première occurrence.
 */
export function instantLocal(jour: Jour, minute: number): number {
  const [annee, mois, quantieme] = parties(jour);
  const lecture = Date.UTC(annee, mois - 1, quantieme) + minute * MS_PAR_MINUTE;
  const decalageAvant = decalage(lecture - MS_PAR_JOUR);
  const decalageApres = decalage(lecture + MS_PAR_JOUR);
  const candidats = [decalageAvant, decalageApres]
    .map((ecart) => ({ ecart, instant: lecture - ecart }))
    .filter(({ ecart, instant }) => decalage(instant) === ecart)
    .map(({ instant }) => instant);
  return candidats.length > 0 ? Math.min(...candidats) : lecture - decalageAvant;
}

/**
 * Minute sur l'axe de la semaine : 0 est lundi à minuit, 1440 est mardi à minuit.
 * Peut être négative (la veille) ou dépasser 7 jours.
 */
export function minuteSurAxe(instant: number, lundi: Jour, arrondi: "inferieur" | "superieur"): number {
  const instantArrondi =
    arrondi === "superieur" ? Math.ceil(instant / MS_PAR_MINUTE) * MS_PAR_MINUTE : Math.floor(instant / MS_PAR_MINUTE) * MS_PAR_MINUTE;
  const locale = versHeureLocale(instantArrondi);
  return differenceEnJours(lundi, locale.jour) * MINUTES_PAR_JOUR + locale.minute;
}
