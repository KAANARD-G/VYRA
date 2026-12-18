/**
 * Types du placement. Ce dossier est du TypeScript pur : pas de React, pas de réseau,
 * pas d'horloge cachée. La date actuelle est toujours un paramètre.
 */

export const MOMENTS = ["matin", "midi", "apres-midi", "soir"] as const;
export type Moment = (typeof MOMENTS)[number];

/** Un jour du calendrier local, écrit « AAAA-MM-JJ ». */
export type Jour = string;

export type TypeEvenement = "cours" | "examen" | "travail" | "perso";

/**
 * Un événement, avec son début et sa fin en instants UTC (millisecondes depuis 1970).
 * Les répétitions sont déjà développées : le placement ne reçoit que des événements concrets.
 */
export interface Evenement {
  readonly id: string;
  readonly type: TypeEvenement;
  readonly debut: number;
  readonly fin: number;
}

export interface Sport {
  readonly id: string;
  readonly nom: string;
  /** Durée du sport seul, sans le trajet ni la douche. */
  readonly dureeMinutes: number;
  /** Nombre de séances voulues par semaine. */
  readonly fois: number;
  /** Vide : aucune préférence, tous les moments conviennent. */
  readonly momentsPreferes: readonly Moment[];
  readonly momentsInterdits: readonly Moment[];
  /** Remplace le trajet et la douche des réglages, pour ce sport seulement. */
  readonly trajetEtDoucheMinutes?: number;
}

/** Une séance que la personne a acceptée, faite ou passée : le calcul ne la déplace jamais. */
export interface SeanceFixe {
  readonly sportId: string;
  readonly jour: Jour;
  readonly debutMinute: number;
  readonly finMinute: number;
}

/** Une fenêtre de la journée, en minutes depuis minuit. */
export interface Fenetre {
  readonly debut: number;
  readonly fin: number;
}

export interface PauseDeMidi {
  readonly debut: number;
  readonly fin: number;
  /** Minutes libres à garder, au total, dans la période. */
  readonly libreMinutes: number;
}

/** Les réglages que la personne peut changer. */
export interface Reglages {
  readonly trajetEtDoucheMinutes: number;
  readonly fenetreSemaine: Fenetre;
  readonly fenetreWeekEnd: Fenetre;
  readonly pauseDeMidi: PauseDeMidi;
  readonly revisionParExamenMinutes: number;
}

export interface EntreeSemaine {
  /** Instant présent, en UTC. Les séances commencent au moins 30 minutes plus tard. */
  readonly maintenant: number;
  /** Le lundi de la semaine. */
  readonly lundi: Jour;
  readonly evenements: readonly Evenement[];
  /** Dans l'ordre de priorité : le premier est gardé en dernier. */
  readonly sports: readonly Sport[];
  readonly seancesFixes?: readonly SeanceFixe[];
  /** Jours fériés : on y place du sport avec la fenêtre du week-end. */
  readonly joursFeries?: readonly Jour[];
  readonly reglages?: Partial<Reglages>;
}

export interface SeancePlacee {
  readonly sportId: string;
  /** 1 pour la première séance de ce sport, 2 pour la deuxième, etc. */
  readonly numero: number;
  readonly jour: Jour;
  /** 0 pour lundi, 6 pour dimanche. */
  readonly jourIndex: number;
  readonly debutMinute: number;
  /** Fin du bloc : sport, trajet et douche compris. */
  readonly finMinute: number;
  readonly moment: Moment;
  /** Coût du créneau seul, sans les paires de jours. */
  readonly cout: number;
}

export type RaisonSansPlace =
  /** Aucun créneau possible, quel que soit le jour. */
  | "aucun-creneau"
  /** Chaque séance a une place, mais il manque des jours libres pour toutes. */
  | "pas-assez-de-jours";

export interface SeanceSansPlace {
  readonly sportId: string;
  readonly numero: number;
  readonly raison: RaisonSansPlace;
}

export interface ResultatSemaine {
  readonly seances: readonly SeancePlacee[];
  /** Les séances qui n'ont pas trouvé de place. Toujours à montrer à la personne. */
  readonly sansPlace: readonly SeanceSansPlace[];
  /** Coût total des séances placées, paires de jours comprises. */
  readonly cout: number;
}

export type EtatPlace = "ample" | "juste" | "insuffisant";

export type ResultatPlace =
  | { readonly connu: false }
  | {
      readonly connu: true;
      readonly placeMinutes: number;
      readonly besoinMinutes: number;
      readonly revisionsMinutes: number;
      readonly etat: EtatPlace;
      /** Place trouvée pour chaque jour, du lundi au dimanche, avant les révisions. */
      readonly parJour: readonly number[];
    };

export interface Placement {
  readonly jour: Jour;
  readonly jourIndex: number;
  readonly debutMinute: number;
  readonly finMinute: number;
  readonly moment: Moment;
  /** Coût du créneau plus le changement du coût des paires de jours. */
  readonly cout: number;
}

export type ResultatReplacement =
  | { readonly type: "propositions"; readonly options: readonly Placement[] }
  | { readonly type: "secours"; readonly options: readonly Placement[] }
  | { readonly type: "aucune" };
