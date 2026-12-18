/**
 * Calculs de la grille « Semaine » (charte, page 13), séparés de l'affichage pour être testés.
 * La grille montre les heures de `semaine.debut` à `semaine.fin` (8 h à 20 h). Si un bloc sort de
 * cette plage, la grille s'agrandit jusqu'à l'heure pleine la plus proche : rien n'est jamais coupé.
 */

import { semaine } from "../theme/theme.ts";

const MINUTES_PAR_HEURE = 60;
const MINUTES_PAR_JOUR = 24 * MINUTES_PAR_HEURE;

export type TypeBloc = "cours" | "sport" | "prochaine" | "examen" | "proposition" | "conflit";

export interface BlocSemaine {
  /** Sert à retrouver le bloc quand on le touche. */
  readonly id?: string;
  /** 0 pour lundi, 6 pour dimanche. */
  jourIndex: number;
  /** Minutes depuis minuit. */
  debutMinute: number;
  finMinute: number;
  type: TypeBloc;
  /** Texte lu à voix haute, par exemple « Course ». Affiché dans le bloc seulement sur grand écran. */
  titre: string;
}

export interface PlageHeures {
  /** Première heure affichée, entière. */
  debut: number;
  /** Heure de fin affichée, entière (exclue). */
  fin: number;
}

/** Plage par défaut, agrandie pour contenir tous les blocs. */
export function plageDesHeures(blocs: readonly BlocSemaine[]): PlageHeures {
  let debut: number = semaine.debut;
  let fin: number = semaine.fin;
  for (const bloc of blocs) {
    debut = Math.min(debut, Math.floor(bloc.debutMinute / MINUTES_PAR_HEURE));
    fin = Math.max(fin, Math.ceil(bloc.finMinute / MINUTES_PAR_HEURE));
  }
  return { debut: Math.max(0, debut), fin: Math.min(MINUTES_PAR_JOUR / MINUTES_PAR_HEURE, fin) };
}

export interface PositionBloc {
  /** Distance depuis le haut de la grille, en pour cent de sa hauteur. */
  hautPourcent: number;
  hauteurPourcent: number;
}

export function positionDuBloc(bloc: Pick<BlocSemaine, "debutMinute" | "finMinute">, plage: PlageHeures): PositionBloc {
  const total = (plage.fin - plage.debut) * MINUTES_PAR_HEURE;
  const depart = plage.debut * MINUTES_PAR_HEURE;
  const debut = Math.max(bloc.debutMinute, depart);
  const fin = Math.min(bloc.finMinute, plage.fin * MINUTES_PAR_HEURE);
  return {
    hautPourcent: ((debut - depart) / total) * 100,
    hauteurPourcent: (Math.max(0, fin - debut) / total) * 100,
  };
}

/** Heures écrites à gauche : la première, midi et 18 h si elles sont dans la plage. */
export function heuresAffichees(plage: PlageHeures): number[] {
  const reperes = [plage.debut, 12, 18];
  return reperes.filter((h, i) => h >= plage.debut && h < plage.fin && reperes.indexOf(h) === i);
}

/** Un bloc d'examen est dessiné au-dessus des autres : plus la valeur est grande, plus il est devant. */
export function ordreDeSuperposition(type: TypeBloc): number {
  switch (type) {
    case "cours":
      return 1;
    case "sport":
    case "prochaine":
      return 2;
    case "proposition":
      return 3;
    case "examen":
      return 4;
    case "conflit":
      return 5;
  }
}

const PAS_DE_DESSIN_MINUTES = 15;

/** La minute du jour qui correspond à une hauteur dans la grille, arrondie au quart d'heure. */
export function minuteSousLeDoigt(fraction: number, plage: PlageHeures): number {
  const total = (plage.fin - plage.debut) * MINUTES_PAR_HEURE;
  const brut = plage.debut * MINUTES_PAR_HEURE + Math.min(1, Math.max(0, fraction)) * total;
  return Math.round(brut / PAS_DE_DESSIN_MINUTES) * PAS_DE_DESSIN_MINUTES;
}

/**
 * Une plage dessinée, du premier point au dernier, dans n'importe quel sens. Un simple toucher
 * (moins d'un quart d'heure) donne un bloc de `dureeParDefaut` minutes, qui reste dans la grille.
 */
export function plageDessinee(
  depart: number,
  arrivee: number,
  plage: PlageHeures,
  dureeParDefaut: number,
): { debutMinute: number; finMinute: number } {
  const haut = plage.fin * MINUTES_PAR_HEURE;
  if (Math.abs(arrivee - depart) < PAS_DE_DESSIN_MINUTES) {
    const debutMinute = Math.min(depart, haut - dureeParDefaut);
    return { debutMinute: Math.max(plage.debut * MINUTES_PAR_HEURE, debutMinute), finMinute: Math.min(haut, debutMinute + dureeParDefaut) };
  }
  return { debutMinute: Math.min(depart, arrivee), finMinute: Math.max(depart, arrivee) };
}

/**
 * Un glissement du doigt change de semaine seulement s'il est franc : assez long et plutôt
 * horizontal. Un geste plutôt vertical reste un défilement de la page.
 */
export function directionDeGlisse(dx: number, dy: number, seuil: number): -1 | 0 | 1 {
  if (Math.abs(dx) < seuil || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}
