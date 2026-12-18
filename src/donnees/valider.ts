/**
 * Lire et vérifier un fichier d'export (docs/FORMAT.md). Un fichier peut venir d'un inconnu :
 * on contrôle sa taille et sa structure, on ne garde que les champs connus, on borne les
 * valeurs, et on refuse le reste avec une raison que l'interface sait expliquer.
 *
 * Les textes sont toujours affichés comme du texte, jamais comme du HTML.
 */

import { MOMENTS } from "../placement/index.ts";
import type { Moment, Reglages, Sport, TypeEvenement } from "../placement/index.ts";
import { marque } from "../personnaliser.ts";
import {
  donneesVides,
  VERSION_FORMAT,
  type Allegement,
  type ChoixTheme,
  type DonneesProfil,
  type EtatSeance,
  type EvenementStocke,
  type PeriodeVacances,
  type SeanceStockee,
  type SourceEvenement,
} from "./types.ts";

export const TAILLE_MAX_EXPORT_OCTETS = 2 * 1024 * 1024;

const MAX_EVENEMENTS = 5000;
const MAX_SPORTS = 50;
const MAX_SEANCES = 5000;
const MAX_VACANCES = 100;
const MAX_ALLEGEMENTS = 200;
const MAX_TEXTE = 120;
const MINUTES_PAR_JOUR = 24 * 60;

export type RaisonRefus =
  /** Plus de 2 Mo. */
  | "trop-gros"
  /** Ce n'est pas du JSON. */
  | "illisible"
  /** C'est du JSON, mais pas un export de l'application. */
  | "pas-un-profil"
  /** Créé par une version plus récente. */
  | "version-trop-recente"
  /** Un champ n'a pas la forme attendue. */
  | "invalide";

export type Lecture =
  | { readonly ok: true; readonly donnees: DonneesProfil }
  | { readonly ok: false; readonly raison: RaisonRefus; readonly detail?: string };

type Brut = Record<string, unknown>;

class Invalide extends Error {}

function refuser(detail: string): never {
  throw new Invalide(detail);
}

function estObjet(valeur: unknown): valeur is Brut {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

function tableau(valeur: unknown, chemin: string, max: number): unknown[] {
  if (!Array.isArray(valeur)) return refuser(`${chemin} : une liste est attendue`);
  if (valeur.length > max) return refuser(`${chemin} : trop d'éléments`);
  return valeur as unknown[];
}

function objet(valeur: unknown, chemin: string): Brut {
  return estObjet(valeur) ? valeur : refuser(`${chemin} : un objet est attendu`);
}

function texte(valeur: unknown, chemin: string, max = MAX_TEXTE): string {
  if (typeof valeur !== "string") return refuser(`${chemin} : du texte est attendu`);
  return valeur.slice(0, max);
}

function entier(valeur: unknown, chemin: string, min: number, max: number): number {
  if (typeof valeur !== "number" || !Number.isInteger(valeur) || valeur < min || valeur > max) {
    return refuser(`${chemin} : un nombre entier entre ${String(min)} et ${String(max)} est attendu`);
  }
  return valeur;
}

function nombreOuNul(valeur: unknown, chemin: string): number | null {
  if (valeur === null || valeur === undefined) return null;
  if (typeof valeur !== "number" || !Number.isFinite(valeur) || valeur < 0) return refuser(`${chemin} : un nombre est attendu`);
  return valeur;
}

const FORME_JOUR = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function jour(valeur: unknown, chemin: string): string {
  if (typeof valeur !== "string" || !FORME_JOUR.test(valeur)) return refuser(`${chemin} : une date AAAA-MM-JJ est attendue`);
  const [annee, mois, j] = valeur.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(annee, mois - 1, j));
  if (date.getUTCMonth() !== mois - 1) return refuser(`${chemin} : cette date n'existe pas`);
  return valeur;
}

function jourOuNul(valeur: unknown, chemin: string): string | null {
  return valeur === null || valeur === undefined ? null : jour(valeur, chemin);
}

function parmi<T extends string>(valeur: unknown, permis: readonly T[], chemin: string): T {
  const trouve = permis.find((p) => p === valeur);
  return trouve ?? refuser(`${chemin} : valeur inconnue`);
}

const TYPES: readonly TypeEvenement[] = ["cours", "examen", "travail", "perso"];
const SOURCES: readonly SourceEvenement[] = ["saisie", "ics", "exemple"];
const ETATS: readonly EtatSeance[] = ["proposee", "acceptee", "faite", "sautee"];
const THEMES: readonly ChoixTheme[] = ["systeme", "sombre", "clair"];

function evenement(brut: unknown, chemin: string): EvenementStocke {
  const o = objet(brut, chemin);
  const debutMinute = entier(o.debutMinute, `${chemin}.debutMinute`, 0, MINUTES_PAR_JOUR);
  const finMinute = entier(o.finMinute, `${chemin}.finMinute`, 0, MINUTES_PAR_JOUR);
  if (finMinute <= debutMinute) refuser(`${chemin} : la fin doit venir après le début`);
  return {
    id: texte(o.id, `${chemin}.id`),
    type: parmi(o.type, TYPES, `${chemin}.type`),
    titre: texte(o.titre, `${chemin}.titre`),
    repetition: parmi(o.repetition, ["hebdomadaire", "aucune"] as const, `${chemin}.repetition`),
    jourIndex: entier(o.jourIndex, `${chemin}.jourIndex`, 0, 6),
    date: jourOuNul(o.date, `${chemin}.date`),
    debutMinute,
    finMinute,
    depuis: jourOuNul(o.depuis, `${chemin}.depuis`),
    jusquau: jourOuNul(o.jusquau, `${chemin}.jusquau`),
    exceptions: tableau(o.exceptions ?? [], `${chemin}.exceptions`, 1000).map((j, i) => jour(j, `${chemin}.exceptions[${String(i)}]`)),
    source: parmi(o.source, SOURCES, `${chemin}.source`),
    idOrigine: o.idOrigine === null || o.idOrigine === undefined ? null : texte(o.idOrigine, `${chemin}.idOrigine`, 500),
  };
}

function moments(brut: unknown, chemin: string): Moment[] {
  return tableau(brut ?? [], chemin, MOMENTS.length).map((m, i) => parmi(m, MOMENTS, `${chemin}[${String(i)}]`));
}

function sport(brut: unknown, chemin: string): Sport {
  const o = objet(brut, chemin);
  const base = {
    id: texte(o.id, `${chemin}.id`),
    nom: texte(o.nom, `${chemin}.nom`),
    dureeMinutes: entier(o.dureeMinutes, `${chemin}.dureeMinutes`, 5, 600),
    fois: entier(o.fois, `${chemin}.fois`, 0, 14),
    momentsPreferes: moments(o.momentsPreferes, `${chemin}.momentsPreferes`),
    momentsInterdits: moments(o.momentsInterdits, `${chemin}.momentsInterdits`),
  };
  return o.trajetEtDoucheMinutes === undefined || o.trajetEtDoucheMinutes === null
    ? base
    : { ...base, trajetEtDoucheMinutes: entier(o.trajetEtDoucheMinutes, `${chemin}.trajetEtDoucheMinutes`, 0, 240) };
}

function seance(brut: unknown, chemin: string): SeanceStockee {
  const o = objet(brut, chemin);
  const deplace = o.deplaceDepuis;
  return {
    id: texte(o.id, `${chemin}.id`),
    sportId: texte(o.sportId, `${chemin}.sportId`),
    numero: entier(o.numero, `${chemin}.numero`, 1, 14),
    jour: jour(o.jour, `${chemin}.jour`),
    debutMinute: entier(o.debutMinute, `${chemin}.debutMinute`, 0, MINUTES_PAR_JOUR),
    finMinute: entier(o.finMinute, `${chemin}.finMinute`, 0, MINUTES_PAR_JOUR),
    etat: parmi(o.etat, ETATS, `${chemin}.etat`),
    deplaceDepuis:
      deplace === null || deplace === undefined
        ? null
        : {
            jour: jour(objet(deplace, `${chemin}.deplaceDepuis`).jour, `${chemin}.deplaceDepuis.jour`),
            debutMinute: entier(objet(deplace, `${chemin}.deplaceDepuis`).debutMinute, `${chemin}.deplaceDepuis.debutMinute`, 0, MINUTES_PAR_JOUR),
          },
    ...(o.secours === true ? { secours: true } : {}),
  };
}

function fenetre(brut: unknown, chemin: string): { debut: number; fin: number } {
  const o = objet(brut, chemin);
  const debut = entier(o.debut, `${chemin}.debut`, 0, MINUTES_PAR_JOUR);
  const fin = entier(o.fin, `${chemin}.fin`, 0, MINUTES_PAR_JOUR);
  if (fin <= debut) refuser(`${chemin} : la fin doit venir après le début`);
  return { debut, fin };
}

function reglages(brut: unknown): Partial<Reglages> {
  if (brut === undefined || brut === null) return {};
  const o = objet(brut, "reglages");
  const r: { -readonly [K in keyof Reglages]?: Reglages[K] } = {};
  if (o.trajetEtDoucheMinutes !== undefined) r.trajetEtDoucheMinutes = entier(o.trajetEtDoucheMinutes, "reglages.trajetEtDoucheMinutes", 0, 240);
  if (o.fenetreSemaine !== undefined) r.fenetreSemaine = fenetre(o.fenetreSemaine, "reglages.fenetreSemaine");
  if (o.fenetreWeekEnd !== undefined) r.fenetreWeekEnd = fenetre(o.fenetreWeekEnd, "reglages.fenetreWeekEnd");
  if (o.pauseDeMidi !== undefined) {
    const p = objet(o.pauseDeMidi, "reglages.pauseDeMidi");
    r.pauseDeMidi = { ...fenetre(p, "reglages.pauseDeMidi"), libreMinutes: entier(p.libreMinutes, "reglages.pauseDeMidi.libreMinutes", 0, MINUTES_PAR_JOUR) };
  }
  if (o.revisionParExamenMinutes !== undefined) r.revisionParExamenMinutes = entier(o.revisionParExamenMinutes, "reglages.revisionParExamenMinutes", 0, 1200);
  return r;
}

function vacances(brut: unknown, chemin: string): PeriodeVacances[] {
  return tableau(brut ?? [], chemin, MAX_VACANCES).map((v, i) => {
    const o = objet(v, `${chemin}[${String(i)}]`);
    const debut = jour(o.debut, `${chemin}[${String(i)}].debut`);
    const fin = jour(o.fin, `${chemin}[${String(i)}].fin`);
    if (fin < debut) refuser(`${chemin}[${String(i)}] : la fin doit venir après le début`);
    return { debut, fin };
  });
}

function allegements(brut: unknown, chemin: string): Allegement[] {
  return tableau(brut ?? [], chemin, MAX_ALLEGEMENTS).map((a, i) => {
    const o = objet(a, `${chemin}[${String(i)}]`);
    return {
      lundi: jour(o.lundi, `${chemin}[${String(i)}].lundi`),
      minimum: entier(o.minimum, `${chemin}[${String(i)}].minimum`, 0, 3),
    };
  });
}

/** Vérifie les données d'un profil (celles d'un export, ou celles lues dans le stockage). */
export function verifierDonnees(brut: unknown): DonneesProfil {
  const o = objet(brut, "profil");
  const version = entier(o.version, "profil.version", 1, Number.MAX_SAFE_INTEGER);
  if (version > VERSION_FORMAT) throw new VersionTropRecente();
  const prenom = o.prenom === null || o.prenom === undefined ? null : texte(o.prenom, "profil.prenom", 40).trim() || null;
  return {
    version: VERSION_FORMAT,
    prenom,
    theme: o.theme === undefined ? donneesVides().theme : parmi(o.theme, THEMES, "profil.theme"),
    evenements: tableau(o.evenements ?? [], "profil.evenements", MAX_EVENEMENTS).map((e, i) => evenement(e, `evenements[${String(i)}]`)),
    sports: tableau(o.sports ?? [], "profil.sports", MAX_SPORTS).map((s, i) => sport(s, `sports[${String(i)}]`)),
    seances: tableau(o.seances ?? [], "profil.seances", MAX_SEANCES).map((s, i) => seance(s, `seances[${String(i)}]`)),
    reglages: reglages(o.reglages),
    vacances: vacances(o.vacances, "profil.vacances"),
    derniereSauvegarde: nombreOuNul(o.derniereSauvegarde, "profil.derniereSauvegarde"),
    horaireMisAJourLe: nombreOuNul(o.horaireMisAJourLe, "profil.horaireMisAJourLe"),
    ...(o.allegements === undefined || o.allegements === null ? {} : { allegements: allegements(o.allegements, "profil.allegements") }),
    ...(o.bilanVuLe === undefined || o.bilanVuLe === null ? {} : { bilanVuLe: jour(o.bilanVuLe, "profil.bilanVuLe") }),
  };
}

class VersionTropRecente extends Error {}

/** Lit le texte d'un fichier d'export. Ne lève jamais d'erreur : renvoie la raison du refus. */
export function lireExport(contenu: string): Lecture {
  if (new Blob([contenu]).size > TAILLE_MAX_EXPORT_OCTETS) return { ok: false, raison: "trop-gros" };
  let brut: unknown;
  try {
    brut = JSON.parse(contenu);
  } catch {
    return { ok: false, raison: "illisible" };
  }
  if (!estObjet(brut) || brut.format !== marque.formatExport) return { ok: false, raison: "pas-un-profil" };
  try {
    return { ok: true, donnees: verifierDonnees(brut.profil) };
  } catch (erreur) {
    if (erreur instanceof VersionTropRecente) return { ok: false, raison: "version-trop-recente" };
    if (erreur instanceof Invalide) return { ok: false, raison: "invalide", detail: erreur.message };
    throw erreur;
  }
}

/** Écrit un export : un fichier texte, lisible, avec un numéro de version. */
export function ecrireExport(donnees: DonneesProfil, maintenant: number): string {
  return JSON.stringify(
    { format: marque.formatExport, version: VERSION_FORMAT, exporteLe: new Date(maintenant).toISOString(), profil: donnees },
    null,
    2,
  );
}

/** Ce qui change si on remplace `avant` par `apres` : de quoi montrer un aperçu avant de confirmer. */
export function comparerProfils(avant: DonneesProfil, apres: DonneesProfil) {
  return {
    evenements: { avant: avant.evenements.length, apres: apres.evenements.length },
    sports: { avant: avant.sports.length, apres: apres.sports.length },
    seances: { avant: avant.seances.length, apres: apres.seances.length },
  };
}
