/**
 * Ce que l'application enregistre sur l'appareil (brief, section 4.1).
 * Le format d'export est décrit dans docs/FORMAT.md : tout changement ici change le format,
 * il faut alors monter `VERSION_FORMAT` et écrire la migration dans `valider.ts`.
 */

import type { Jour, Reglages, Sport, TypeEvenement } from "../placement/index.ts";

export const VERSION_FORMAT = 1;

export type ChoixTheme = "systeme" | "sombre" | "clair";
export type SourceEvenement = "saisie" | "ics" | "exemple";

/**
 * Un événement tel que la personne l'a donné. Les heures sont en heure locale, en minutes depuis
 * minuit : un cours à 08:15 reste à 08:15 après le changement d'heure. Le placement reçoit des
 * événements concrets, développés par `developperEvenements`.
 */
export interface EvenementStocke {
  readonly id: string;
  readonly type: TypeEvenement;
  readonly titre: string;
  /** « hebdomadaire » : le même jour de chaque semaine. « aucune » : une seule fois, à `date`. */
  readonly repetition: "hebdomadaire" | "aucune";
  /** 0 pour lundi, 6 pour dimanche. Utilisé seulement si la répétition est hebdomadaire. */
  readonly jourIndex: number;
  /** Utilisé seulement pour un événement unique. */
  readonly date: Jour | null;
  readonly debutMinute: number;
  readonly finMinute: number;
  /** Premier et dernier jour d'une répétition, ou `null` pour « sans limite ». */
  readonly depuis: Jour | null;
  readonly jusquau: Jour | null;
  /** Jours où un événement répété n'a pas lieu. */
  readonly exceptions: readonly Jour[];
  readonly source: SourceEvenement;
  /** Identifiant dans le calendrier d'origine, pour comparer deux imports. */
  readonly idOrigine: string | null;
}

export type EtatSeance = "proposee" | "acceptee" | "faite" | "sautee";

export interface SeanceStockee {
  readonly id: string;
  readonly sportId: string;
  /** 1 pour la première séance de ce sport dans la semaine, 2 pour la deuxième… */
  readonly numero: number;
  readonly jour: Jour;
  readonly debutMinute: number;
  /** Fin du bloc, trajet et douche compris. */
  readonly finMinute: number;
  readonly etat: EtatSeance;
  /** D'où vient la séance si elle a été déplacée, sinon `null`. */
  readonly deplaceDepuis: { readonly jour: Jour; readonly debutMinute: number } | null;
  /** Vrai pour une séance de secours (20 minutes, sans matériel). Absent : séance normale. */
  readonly secours?: boolean;
}

export interface PeriodeVacances {
  readonly debut: Jour;
  readonly fin: Jour;
}

/** Une semaine allégée (mode examens) : le lundi de la semaine et le nombre de séances gardées, de 0 à 3. */
export interface Allegement {
  readonly lundi: Jour;
  readonly minimum: number;
}

export interface DonneesProfil {
  readonly version: number;
  readonly prenom: string | null;
  readonly theme: ChoixTheme;
  readonly evenements: readonly EvenementStocke[];
  readonly sports: readonly Sport[];
  readonly seances: readonly SeanceStockee[];
  readonly reglages: Partial<Reglages>;
  readonly vacances: readonly PeriodeVacances[];
  /** Dernière sauvegarde (export) en millisecondes, ou `null`. */
  readonly derniereSauvegarde: number | null;
  /** Dernière mise à jour de l'horaire par lien, ou `null`. */
  readonly horaireMisAJourLe: number | null;
  /** Semaines allégées par la personne (mode examens). Facultatif : absent, rien n'est allégé. */
  readonly allegements?: readonly Allegement[];
  /** Le dimanche dont la personne a déjà vu le bilan. Facultatif. */
  readonly bilanVuLe?: Jour;
}

export interface ProfilResume {
  readonly id: string;
  readonly prenom: string | null;
}

export function donneesVides(): DonneesProfil {
  return {
    version: VERSION_FORMAT,
    prenom: null,
    theme: "systeme",
    evenements: [],
    sports: [],
    seances: [],
    reglages: {},
    vacances: [],
    derniereSauvegarde: null,
    horaireMisAJourLe: null,
  };
}
