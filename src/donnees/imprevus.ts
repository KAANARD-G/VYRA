/**
 * Les imprévus (brief, section 5.6) : replacer une séance, déplacer un cours pour une semaine,
 * séance de secours. Le calcul des créneaux reste dans `src/placement/` ; ce fichier prépare
 * ses entrées et range ses résultats. Tout est pur : la date actuelle est un paramètre.
 */

import { CONFIG, ajouterJours, differenceEnJours, instantLocal, jourDeSemaine, replacerSeance } from "../placement/index.ts";
import type { Jour, Moment, SeanceFixe } from "../placement/index.ts";
import { aujourdhuiLocal, entreePourLaSemaine } from "./semaine-vue.ts";
import type { SeanceVue } from "./semaine-vue.ts";
import type { DonneesProfil, EvenementStocke } from "./types.ts";

const MINUTES_PAR_JOUR = 24 * 60;
const MS_PAR_MINUTE = 60_000;

export const SECOURS_DUREE_MINUTES = CONFIG.replacement.secours.dureeMinutes;
export const SECOURS_BLOC_MINUTES = CONFIG.replacement.secours.blocMinutes;

export interface OptionDeReplacement {
  readonly jour: Jour;
  readonly jourIndex: number;
  readonly debutMinute: number;
  readonly finMinute: number;
  readonly moment: Moment;
  readonly cout: number;
  /** Vrai : une séance de secours de 30 minutes, pas la séance entière. */
  readonly secours: boolean;
}

export interface ResultatOptions {
  /** « propositions » : la séance entière. « secours » : seulement la séance de secours. */
  readonly genre: "propositions" | "secours" | "aucune";
  /** La meilleure d'abord, puis au plus deux autres (« Voir une autre option »). */
  readonly options: readonly OptionDeReplacement[];
}

/**
 * - `maintenant` : à partir de maintenant, par exemple quand un cours touche la séance.
 * - `des-demain` : à partir de demain, pour « Je n'ai plus le temps » ou « Je suis fatigué ».
 * - `aujourdhui-secours` : une séance de secours aujourd'hui, pour « Je suis fatigué ».
 */
export type Quand = "maintenant" | "des-demain" | "aujourdhui-secours";

const AUTRE_JOUR = "__autre-jour__";

/**
 * Les créneaux possibles pour replacer une séance. Les autres séances de la semaine restent où
 * elles sont (le placement les reçoit comme séances fixes) et la séance qu'on replace n'y est pas.
 */
export function optionsDeReplacement(
  donnees: DonneesProfil,
  lundi: Jour,
  maintenant: number,
  seance: Pick<SeanceVue, "id" | "sportId">,
  quand: Quand,
): ResultatOptions {
  const sansElle: DonneesProfil = { ...donnees, seances: donnees.seances.filter((s) => s.id !== seance.id) };
  const base = entreePourLaSemaine(sansElle, lundi, maintenant);
  const sport = base.sports.find((s) => s.id === seance.sportId);
  if (sport === undefined) return { genre: "aucune", options: [] };

  let entree = base;
  if (quand === "des-demain") {
    const demain = ajouterJours(aujourdhuiLocal(maintenant), 1);
    const debut = instantLocal(demain, 0) - CONFIG.delaiApresMaintenantMinutes * MS_PAR_MINUTE;
    entree = { ...base, maintenant: Math.max(maintenant, debut) };
  } else if (quand === "aujourdhui-secours") {
    const aujourdhui = differenceEnJours(lundi, aujourdhuiLocal(maintenant));
    if (aujourdhui < 0 || aujourdhui > 6) return { genre: "aucune", options: [] };
    // Les autres jours sont marqués « pris » pour que le placement ne regarde qu'aujourd'hui.
    const autresJours: SeanceFixe[] = Array.from({ length: 7 }, (_, i) => i)
      .filter((i) => i !== aujourdhui)
      .map((i) => ({ sportId: AUTRE_JOUR, jour: ajouterJours(lundi, i), debutMinute: 0, finMinute: 1 }));
    entree = {
      ...base,
      seancesFixes: [...(base.seancesFixes ?? []), ...autresJours],
      sports: base.sports.map((s) =>
        s.id === sport.id
          ? {
              ...s,
              dureeMinutes: SECOURS_DUREE_MINUTES,
              trajetEtDoucheMinutes: SECOURS_BLOC_MINUTES - SECOURS_DUREE_MINUTES,
              momentsPreferes: [],
              momentsInterdits: [],
            }
          : s,
      ),
    };
  }

  const resultat = replacerSeance(entree, sport.id);
  if (resultat.type === "aucune") return { genre: "aucune", options: [] };
  const secours = quand === "aujourdhui-secours" || resultat.type === "secours";
  return {
    genre: secours ? "secours" : "propositions",
    options: resultat.options.map((o) => ({ ...o, secours })),
  };
}

export interface DeplacementDeCours {
  readonly jourOrigine: Jour;
  readonly jourCible: Jour;
  readonly debutMinute: number;
  readonly finMinute: number;
}

/**
 * Un cours a bougé, pour cette semaine seulement. Un cours qui se répète garde sa place les autres
 * semaines : ce jour-là devient une exception, et un événement unique prend la nouvelle place.
 * Un événement unique est simplement modifié.
 */
export function deplacerCoursCetteSemaine(
  donnees: DonneesProfil,
  evenementId: string,
  d: DeplacementDeCours,
  nouvelId: () => string,
): DonneesProfil {
  const e = donnees.evenements.find((x) => x.id === evenementId);
  const valide = d.debutMinute >= 0 && d.finMinute <= MINUTES_PAR_JOUR && d.finMinute > d.debutMinute;
  if (e === undefined || !valide) return donnees;

  const nouvelle = { debutMinute: d.debutMinute, finMinute: d.finMinute, date: d.jourCible, jourIndex: jourDeSemaine(d.jourCible) };
  if (e.repetition === "aucune") {
    return { ...donnees, evenements: donnees.evenements.map((x) => (x.id === evenementId ? { ...x, ...nouvelle } : x)) };
  }
  const unique: EvenementStocke = {
    ...e,
    ...nouvelle,
    id: nouvelId(),
    repetition: "aucune",
    depuis: null,
    jusquau: null,
    exceptions: [],
    source: "saisie",
    idOrigine: null,
  };
  return {
    ...donnees,
    evenements: [...donnees.evenements.map((x) => (x.id === evenementId ? { ...x, exceptions: [...x.exceptions, d.jourOrigine] } : x)), unique],
  };
}
