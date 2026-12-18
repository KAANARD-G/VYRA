/**
 * Les sports : la liste de départ du brief (section 6) et quelques calculs sur la liste.
 * L'ordre de la liste est l'ordre de priorité : le premier sport est gardé en dernier.
 */

import { REGLAGES_PAR_DEFAUT } from "../placement/index.ts";
import type { Moment, Sport } from "../placement/index.ts";
import type { NomIcone } from "../composants/Icone.tsx";

export interface ModeleSport {
  readonly cle: string;
  readonly nom: string;
  readonly icone: NomIcone;
  readonly dureeMinutes: number;
  readonly momentsPreferes: readonly Moment[];
}

/** Liste de départ : course, muscu, natation, vélo, yoga, marche, sport collectif, golf, escalade, autre. */
export const MODELES_SPORTS: readonly ModeleSport[] = [
  { cle: "course", nom: "Course", icone: "course", dureeMinutes: 45, momentsPreferes: ["midi", "soir"] },
  { cle: "muscu", nom: "Muscu", icone: "muscu", dureeMinutes: 60, momentsPreferes: ["soir"] },
  { cle: "natation", nom: "Natation", icone: "natation", dureeMinutes: 45, momentsPreferes: [] },
  { cle: "velo", nom: "Vélo", icone: "velo", dureeMinutes: 60, momentsPreferes: [] },
  { cle: "yoga", nom: "Yoga", icone: "yoga", dureeMinutes: 45, momentsPreferes: ["soir"] },
  { cle: "marche", nom: "Marche", icone: "marche", dureeMinutes: 45, momentsPreferes: ["midi"] },
  { cle: "collectif", nom: "Sport collectif", icone: "course", dureeMinutes: 90, momentsPreferes: ["soir"] },
  { cle: "golf", nom: "Golf", icone: "marche", dureeMinutes: 120, momentsPreferes: [] },
  { cle: "escalade", nom: "Escalade", icone: "muscu", dureeMinutes: 90, momentsPreferes: ["soir"] },
  { cle: "autre", nom: "Autre sport", icone: "course", dureeMinutes: 45, momentsPreferes: [] },
];

export const DUREE_MIN_MINUTES = 5;
export const DUREE_MAX_MINUTES = 600;
export const FOIS_MAX = 14;
export const TRAJET_MAX_MINUTES = 240;

/** Un nouveau sport à partir d'un modèle, une fois par semaine. */
export function sportDepuisModele(modele: ModeleSport, id: string): Sport {
  return {
    id,
    nom: modele.nom,
    dureeMinutes: modele.dureeMinutes,
    fois: 1,
    momentsPreferes: modele.momentsPreferes,
    momentsInterdits: [],
  };
}

/** L'icône d'un sport d'après son nom : celle du modèle qui porte le même nom, sinon la course. */
export function iconeDuSport(nom: string): NomIcone {
  const cherche = nom.trim().toLowerCase();
  return MODELES_SPORTS.find((m) => m.nom.toLowerCase() === cherche)?.icone ?? "course";
}

/** Durée d'un bloc : le sport plus le trajet et la douche (ceux du sport, sinon ceux des réglages). */
export function dureeDuBloc(sport: Sport, trajetParDefautMinutes: number = REGLAGES_PAR_DEFAUT.trajetEtDoucheMinutes): number {
  return sport.dureeMinutes + (sport.trajetEtDoucheMinutes ?? trajetParDefautMinutes);
}

/** Temps de sport par semaine, blocs compris. */
export function tempsParSemaine(sports: readonly Sport[], trajetParDefautMinutes?: number): number {
  return sports.reduce((total, s) => total + s.fois * dureeDuBloc(s, trajetParDefautMinutes), 0);
}

export function nombreDeSeances(sports: readonly Sport[]): number {
  return sports.reduce((total, s) => total + s.fois, 0);
}

/** Déplace un sport d'un cran dans la liste de priorité. Une liste trop courte reste inchangée. */
export function deplacerSport(sports: readonly Sport[], id: string, sens: -1 | 1): Sport[] {
  const i = sports.findIndex((s) => s.id === id);
  const j = i + sens;
  const copie = [...sports];
  const a = copie[i];
  const b = copie[j];
  if (i < 0 || a === undefined || b === undefined) return copie;
  copie[i] = b;
  copie[j] = a;
  return copie;
}
