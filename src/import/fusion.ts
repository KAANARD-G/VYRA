/**
 * Range le résultat d'une lecture ICS dans le profil. Rien n'est enregistré avant que la personne
 * ait vu l'aperçu et dit oui : ces fonctions ne touchent à rien, elles rendent un nouveau profil.
 */

import { ajouterJours, differenceEnJours, jourDeSemaine } from "../placement/index.ts";
import type { Jour } from "../placement/index.ts";
import type { DonneesProfil, EvenementStocke, PeriodeVacances } from "../donnees/types.ts";
import type { JourneeEntiereImportee, LectureICS } from "./ics.ts";

/** Ce que la personne décide pour chaque journée entière. */
export type ChoixJournee = "ignorer" | "vacances" | "examen";

/** Une journée d'examen occupe ces heures : de 08:00 à 18:00. */
export const JOURNEE_EXAMEN = { debutMinute: 8 * 60, finMinute: 18 * 60 } as const;
/** Une journée entière qui dure plus que cela n'est pas transformée en jours d'examen. */
const MAX_JOURS_EXAMEN = 31;

export interface ChoixImport {
  /** Identifiants des événements que la personne confirme comme examens. */
  readonly examens: ReadonlySet<string>;
  /** Pour chaque journée entière, ce que c'est. Absent : « ignorer ». */
  readonly journees: ReadonlyMap<string, ChoixJournee>;
}

export function choixParDefaut(lecture: LectureICS): ChoixImport {
  return {
    examens: new Set(lecture.evenements.filter((e) => e.examenSuggere).map((e) => e.evenement.id)),
    journees: new Map(lecture.journeesEntieres.map((j) => [j.id, "ignorer"])),
  };
}

/** Les événements de la personne qui seront remplacés : les importés avant, et l'exemple. */
export const seraRemplace = (e: EvenementStocke): boolean => e.source !== "saisie";

export interface BilanImport {
  readonly aEnregistrer: number;
  readonly examens: number;
  readonly vacances: number;
  readonly remplaces: number;
  readonly gardes: number;
}

function joursDe(j: JourneeEntiereImportee): Jour[] {
  const n = Math.min(differenceEnJours(j.debut, j.fin) + 1, MAX_JOURS_EXAMEN);
  return Array.from({ length: Math.max(n, 1) }, (_, i) => ajouterJours(j.debut, i));
}

function evenementsDesJournees(lecture: LectureICS, choix: ChoixImport): EvenementStocke[] {
  const resultat: EvenementStocke[] = [];
  for (const j of lecture.journeesEntieres) {
    if (choix.journees.get(j.id) !== "examen") continue;
    for (const jour of joursDe(j)) {
      resultat.push({
        id: `${j.id}:${jour}`,
        type: "examen",
        titre: j.titre,
        repetition: "aucune",
        jourIndex: jourDeSemaine(jour),
        date: jour,
        ...JOURNEE_EXAMEN,
        depuis: null,
        jusquau: null,
        exceptions: [],
        source: "ics",
        idOrigine: j.id,
      });
    }
  }
  return resultat;
}

/**
 * Des vacances de lundi à vendredi couvrent aussi le week-end qui suit : sans cela, la semaine
 * ne serait jamais « entièrement en vacances ».
 */
function finAvecWeekEnd(fin: Jour): Jour {
  const index = jourDeSemaine(fin);
  return index === 4 || index === 5 ? ajouterJours(fin, 6 - index) : fin;
}

function vacancesDesJournees(lecture: LectureICS, choix: ChoixImport): PeriodeVacances[] {
  return lecture.journeesEntieres.filter((j) => choix.journees.get(j.id) === "vacances").map((j) => ({ debut: j.debut, fin: finAvecWeekEnd(j.fin) }));
}

export function bilanDeLImport(donnees: DonneesProfil, lecture: LectureICS, choix: ChoixImport): BilanImport {
  const examensJournees = evenementsDesJournees(lecture, choix).length;
  return {
    aEnregistrer: lecture.evenements.length + examensJournees,
    examens: lecture.evenements.filter((e) => choix.examens.has(e.evenement.id)).length + examensJournees,
    vacances: vacancesDesJournees(lecture, choix).length,
    remplaces: donnees.evenements.filter(seraRemplace).length,
    gardes: donnees.evenements.filter((e) => !seraRemplace(e)).length,
  };
}

export interface OptionsImport {
  /** Instant de l'import. Rempli seulement pour une mise à jour par lien. */
  readonly misAJourLe?: number;
}

/**
 * Le profil après l'import. Les cours saisis à la main restent. Les cours importés avant et l'exemple
 * sont remplacés : importer deux fois le même fichier donne le même résultat. Les séances ne bougent pas.
 */
export function appliquerImport(donnees: DonneesProfil, lecture: LectureICS, choix: ChoixImport, options: OptionsImport = {}): DonneesProfil {
  const importes: EvenementStocke[] = [
    ...lecture.evenements.map(({ evenement }) => (choix.examens.has(evenement.id) ? { ...evenement, type: "examen" as const } : { ...evenement, type: "cours" as const })),
    ...evenementsDesJournees(lecture, choix),
  ];
  const vacances = [...donnees.vacances];
  for (const v of vacancesDesJournees(lecture, choix)) {
    if (!vacances.some((x) => x.debut === v.debut && x.fin === v.fin)) vacances.push(v);
  }
  return {
    ...donnees,
    evenements: [...donnees.evenements.filter((e) => !seraRemplace(e)), ...importes],
    vacances,
    ...(options.misAJourLe === undefined ? {} : { horaireMisAJourLe: options.misAJourLe }),
  };
}
