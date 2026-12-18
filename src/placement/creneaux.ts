/**
 * Section 5.2 : un créneau est possible si ... Section 5.3 : son coût.
 */

import { CONFIG, MINUTES_PAR_JOUR, UNITE_DE_COUT } from "./config.ts";
import { fenetreDuJour } from "./contexte.ts";
import type { Contexte } from "./contexte.ts";
import type { Moment, Sport } from "./types.ts";

export type MotifImpossible = "hors-fenetre" | "passe" | "moment-interdit" | "chevauche" | "marge" | "pause-de-midi";

export function momentDe(minuteDuJour: number): Moment {
  const { midi, apresMidi, soir } = CONFIG.debutDeMoment;
  if (minuteDuJour < midi) return "matin";
  if (minuteDuJour < apresMidi) return "midi";
  if (minuteDuJour < soir) return "apres-midi";
  return "soir";
}

export function blocDuSport(sport: Sport, trajetParDefautMinutes: number): number {
  return sport.dureeMinutes + (sport.trajetEtDoucheMinutes ?? trajetParDefautMinutes);
}

/**
 * Premier motif pour lequel ce bloc est impossible, ou `null` s'il est possible.
 * `debutMinute` est la minute du jour, `longueur` la durée du bloc entier.
 */
export function motifImpossible(
  contexte: Contexte,
  jourIndex: number,
  debutMinute: number,
  longueur: number,
  momentsInterdits: readonly Moment[],
): MotifImpossible | null {
  const fenetre = fenetreDuJour(contexte, jourIndex);
  const finMinute = debutMinute + longueur;
  // 1. Le bloc entier tient dans la fenêtre du jour.
  if (debutMinute < fenetre.debut || finMinute > fenetre.fin) return "hors-fenetre";

  const base = jourIndex * MINUTES_PAR_JOUR;
  const debut = base + debutMinute;
  const fin = base + finMinute;
  // 6. Pas dans le passé, au moins 30 minutes après maintenant.
  if (debut < contexte.debutPossible) return "passe";
  // 5. Le moment n'est pas interdit pour ce sport.
  if (momentsInterdits.includes(momentDe(debutMinute))) return "moment-interdit";

  for (const evenement of contexte.occupe) {
    // 2. Aucun chevauchement.
    if (evenement.debut < fin && debut < evenement.fin) return "chevauche";
    // 3. Au moins 15 minutes après la fin d'un événement, rien avant le suivant.
    if (evenement.fin <= debut && debut < evenement.fin + CONFIG.margeApresEvenementMinutes) return "marge";
  }

  // 4. Si le bloc touche la pause de midi, il reste au moins 20 minutes libres dans la période.
  const pause = contexte.reglages.pauseDeMidi;
  const debutPause = base + pause.debut;
  const finPause = base + pause.fin;
  if (debut < finPause && fin > debutPause) {
    let pris = Math.min(fin, finPause) - Math.max(debut, debutPause);
    for (const evenement of contexte.occupe) {
      pris += Math.max(0, Math.min(evenement.fin, finPause) - Math.max(evenement.debut, debutPause));
    }
    if (finPause - debutPause - pris < pause.libreMinutes) return "pause-de-midi";
  }
  return null;
}

/** Coût du créneau seul (sans les paires de jours), en soixantièmes d'unité. */
export function coutDuCreneau(contexte: Contexte, sport: Sport, jourIndex: number, debutMinute: number): number {
  const { couts } = CONFIG;
  let cout = 0;
  const prefere = sport.momentsPreferes.length === 0 || sport.momentsPreferes.includes(momentDe(debutMinute));
  if (!prefere) cout += couts.momentNonPrefere * UNITE_DE_COUT;

  // « +1 par heure au-dessus de 6 h, au prorata » : une minute vaut 1 soixantième.
  const charge = contexte.chargeParJour[jourIndex] ?? 0;
  cout += Math.max(0, charge - couts.seuilDeChargeMinutes) * couts.parHeureAuDessusDuSeuil;

  if (contexte.examenParJour[jourIndex] === true) cout += couts.examenLeMemeJour * UNITE_DE_COUT;
  if (contexte.examenParJour[jourIndex + 1] === true && debutMinute >= CONFIG.debutDeMoment.soir) {
    cout += couts.examenLeLendemainEnSoiree * UNITE_DE_COUT;
  }
  if (debutMinute >= couts.debutBlocTardif) cout += couts.blocTardif * UNITE_DE_COUT;
  return cout;
}

export interface Creneau {
  readonly jourIndex: number;
  readonly debutMinute: number;
  readonly finMinute: number;
  readonly moment: Moment;
  /** Soixantièmes d'unité. */
  readonly cout: number;
}

/** Le créneau le moins cher du jour, le plus tôt à égalité. `null` si aucun n'est possible. */
export function meilleurCreneau(contexte: Contexte, sport: Sport, longueur: number, jourIndex: number): Creneau | null {
  const fenetre = fenetreDuJour(contexte, jourIndex);
  let meilleur: Creneau | null = null;
  for (let debut = fenetre.debut; debut + longueur <= fenetre.fin; debut += CONFIG.pasDeRechercheMinutes) {
    if (motifImpossible(contexte, jourIndex, debut, longueur, sport.momentsInterdits) !== null) continue;
    const cout = coutDuCreneau(contexte, sport, jourIndex, debut);
    if (meilleur === null || cout < meilleur.cout) {
      meilleur = { jourIndex, debutMinute: debut, finMinute: debut + longueur, moment: momentDe(debut), cout };
    }
  }
  return meilleur;
}
