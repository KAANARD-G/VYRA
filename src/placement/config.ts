/**
 * Constantes du placement (brief, sections 5.1 à 5.7).
 *
 * Ce sont des choix de départ, à ajuster après les tests avec de vrais étudiants.
 * Ne les modifie pas sans l'accord de la personne. Si un test de contrôle échoue,
 * on corrige le code, jamais la valeur attendue.
 */

import type { Reglages } from "./types.ts";

const heure = (heures: number, minutes = 0): number => heures * 60 + minutes;

export const MINUTES_PAR_JOUR = 24 * 60;

/**
 * Les coûts sont calculés en soixantièmes d'unité : « +1 par heure, au prorata » donne
 * alors des nombres entiers et les égalités sont exactes.
 */
export const UNITE_DE_COUT = 60;

export const CONFIG = {
  /** Trajet et douche, réglable par sport. */
  trajetEtDoucheMinutes: 40,
  pasDeRechercheMinutes: 15,
  margeApresEvenementMinutes: 15,
  /** Un créneau commence au moins ce nombre de minutes après maintenant. */
  delaiApresMaintenantMinutes: 30,
  fenetreSemaine: { debut: heure(7), fin: heure(21, 30) },
  fenetreWeekEnd: { debut: heure(9), fin: heure(21, 30) },
  pauseDeMidi: { debut: heure(11, 30), fin: heure(14), libreMinutes: 20 },
  seancesParJourMax: 1,
  revisionParExamenMinutes: 180,

  /** Début de chaque moment. Le matin va de minuit jusqu'au début de midi. */
  debutDeMoment: { midi: heure(11), apresMidi: heure(14), soir: heure(17) },

  couts: {
    momentNonPrefere: 3,
    /** Au-delà de ce seuil de cours, examens et travail dans la journée, +1 par heure. */
    seuilDeChargeMinutes: heure(6),
    parHeureAuDessusDuSeuil: 1,
    examenLeMemeJour: 4,
    /** Examen le lendemain et bloc qui commence dès `debutDeMoment.soir`. */
    examenLeLendemainEnSoiree: 2,
    /** Bloc qui commence dès cette heure. */
    blocTardif: 1,
    debutBlocTardif: heure(19),
    paireDeJours: 2,
  },

  place: {
    pasDeDebutMinutes: 15,
    pasDeLongueurMinutes: 5,
    /** Écart autour du besoin pour passer de « de la place » à « c'est juste » et « ça ne rentre pas ». */
    ecartEtatMinutes: 30,
  },

  replacement: {
    /** Nombre de propositions derrière la meilleure (« Voir une autre option »). */
    alternatives: 2,
    secours: { dureeMinutes: 20, blocMinutes: 30 },
  },

  modeExamens: {
    /** Nombre d'examens dans la semaine à partir duquel le mode est proposé. */
    examensPourProposer: 2,
    minimumDeSeancesMax: 3,
    semainesDeRetour: 2,
  },
} as const;

export const REGLAGES_PAR_DEFAUT: Reglages = {
  trajetEtDoucheMinutes: CONFIG.trajetEtDoucheMinutes,
  fenetreSemaine: CONFIG.fenetreSemaine,
  fenetreWeekEnd: CONFIG.fenetreWeekEnd,
  pauseDeMidi: CONFIG.pauseDeMidi,
  revisionParExamenMinutes: CONFIG.revisionParExamenMinutes,
};
