/**
 * Prépare une semaine : événements remis sur un axe de minutes, charge de chaque jour,
 * examens, jours déjà pris par une séance fixe.
 */

import { CONFIG, MINUTES_PAR_JOUR, REGLAGES_PAR_DEFAUT } from "./config.ts";
import { ajouterJours, differenceEnJours, jourDeSemaine, minuteSurAxe } from "./temps.ts";
import type { EntreeSemaine, Fenetre, Jour, Reglages, TypeEvenement } from "./types.ts";

/** Intervalle sur l'axe de la semaine, en minutes depuis lundi à minuit. */
export interface Intervalle {
  readonly debut: number;
  readonly fin: number;
}

export interface Contexte {
  readonly lundi: Jour;
  readonly jours: readonly Jour[];
  readonly reglages: Reglages;
  /** Tous les événements, fusionnés quand ils se touchent ou se chevauchent. */
  readonly occupe: readonly Intervalle[];
  /** Minutes de cours, d'examens et de travail de chaque jour (du lundi au dimanche). */
  readonly chargeParJour: readonly number[];
  /** Un examen touche-t-il ce jour ? De lundi à lundi suivant (8 valeurs). */
  readonly examenParJour: readonly boolean[];
  /** Examens qui commencent pendant la semaine. */
  readonly nombreExamens: number;
  /** Samedi, dimanche et jours fériés : fenêtre du week-end. */
  readonly jourDeCongeParJour: readonly boolean[];
  /** Un créneau commence au plus tôt à cette minute de l'axe. */
  readonly debutPossible: number;
  /** Jours de la semaine (0 à 6) qui ont déjà une séance fixe. */
  readonly joursFixes: ReadonlySet<number>;
  /** Séances fixes par sport, pour savoir combien il en reste à placer. */
  readonly fixesParSport: ReadonlyMap<string, number>;
}

interface Segment {
  readonly type: TypeEvenement;
  readonly debut: number;
  readonly fin: number;
}

function fusionner(intervalles: readonly Intervalle[]): Intervalle[] {
  const tries = [...intervalles].sort((a, b) => a.debut - b.debut || a.fin - b.fin);
  const fusion: Intervalle[] = [];
  for (const intervalle of tries) {
    const dernier = fusion.at(-1);
    if (dernier !== undefined && intervalle.debut <= dernier.fin) {
      fusion[fusion.length - 1] = { debut: dernier.debut, fin: Math.max(dernier.fin, intervalle.fin) };
    } else {
      fusion.push({ debut: intervalle.debut, fin: intervalle.fin });
    }
  }
  return fusion;
}

function recouvrement(intervalle: Intervalle, debut: number, fin: number): number {
  return Math.max(0, Math.min(intervalle.fin, fin) - Math.max(intervalle.debut, debut));
}

export function fusionnerReglages(partiel: Partial<Reglages> | undefined): Reglages {
  return { ...REGLAGES_PAR_DEFAUT, ...partiel };
}

export function fenetreDuJour(contexte: Contexte, jourIndex: number): Fenetre {
  return contexte.jourDeCongeParJour[jourIndex] === true ? contexte.reglages.fenetreWeekEnd : contexte.reglages.fenetreSemaine;
}

export function construireContexte(entree: EntreeSemaine): Contexte {
  const { lundi } = entree;
  if (jourDeSemaine(lundi) !== 0) {
    throw new RangeError(`Le premier jour de la semaine doit être un lundi : ${lundi}`);
  }
  const jours = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
  const feries = new Set(entree.joursFeries ?? []);

  // Un événement qui passe minuit est coupé par jour au moment de lire l'axe.
  // Un événement vide ou à l'envers est ignoré.
  const segments: Segment[] = [];
  for (const evenement of entree.evenements) {
    const debut = minuteSurAxe(evenement.debut, lundi, "inferieur");
    const fin = minuteSurAxe(evenement.fin, lundi, "superieur");
    if (fin <= debut || fin <= -MINUTES_PAR_JOUR || debut >= 8 * MINUTES_PAR_JOUR) continue;
    segments.push({ type: evenement.type, debut, fin });
  }

  const occupe = fusionner(segments);
  const charge = fusionner(segments.filter((s) => s.type !== "perso"));
  const examens = segments.filter((s) => s.type === "examen");

  const chargeParJour = jours.map((_, i) => {
    const debut = i * MINUTES_PAR_JOUR;
    return charge.reduce((somme, intervalle) => somme + recouvrement(intervalle, debut, debut + MINUTES_PAR_JOUR), 0);
  });
  const examenParJour = Array.from({ length: 8 }, (_, i) => {
    const debut = i * MINUTES_PAR_JOUR;
    return examens.some((examen) => recouvrement(examen, debut, debut + MINUTES_PAR_JOUR) > 0);
  });
  const nombreExamens = examens.filter((examen) => examen.debut >= 0 && examen.debut < 7 * MINUTES_PAR_JOUR).length;
  const jourDeCongeParJour = jours.map((jour, i) => i >= 5 || feries.has(jour));

  const joursFixes = new Set<number>();
  const fixesParSport = new Map<string, number>();
  for (const fixe of entree.seancesFixes ?? []) {
    const index = differenceEnJours(lundi, fixe.jour);
    if (index < 0 || index > 6) continue;
    joursFixes.add(index);
    fixesParSport.set(fixe.sportId, (fixesParSport.get(fixe.sportId) ?? 0) + 1);
  }

  return {
    lundi,
    jours,
    reglages: fusionnerReglages(entree.reglages),
    occupe,
    chargeParJour,
    examenParJour,
    nombreExamens,
    jourDeCongeParJour,
    debutPossible: minuteSurAxe(entree.maintenant, lundi, "superieur") + CONFIG.delaiApresMaintenantMinutes,
    joursFixes,
    fixesParSport,
  };
}
