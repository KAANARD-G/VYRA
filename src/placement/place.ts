/**
 * Section 5.5 : la place pour le sport, utilisée par la vue Semestre.
 *
 * Choix du code, à confirmer à l'étape 8 : les séances déjà placées ne retirent pas de place
 * (le besoin les compte déjà). Un sport sans moment préféré accepte tous les moments.
 */

import { CONFIG } from "./config.ts";
import { construireContexte, fenetreDuJour } from "./contexte.ts";
import { blocDuSport, momentDe, motifImpossible } from "./creneaux.ts";
import type { EntreeSemaine, EtatPlace, Moment, ResultatPlace } from "./types.ts";

export interface EntreePlace extends EntreeSemaine {
  /** Faux si l'horaire de cette semaine n'est pas connu : la place n'a alors pas de valeur. */
  readonly horaireConnu?: boolean;
}

export function etatDeLaPlace(placeMinutes: number, besoinMinutes: number): EtatPlace {
  if (placeMinutes > besoinMinutes + CONFIG.place.ecartEtatMinutes) return "ample";
  if (placeMinutes < besoinMinutes - CONFIG.place.ecartEtatMinutes) return "insuffisant";
  return "juste";
}

export function placeDeLaSemaine(entree: EntreePlace): ResultatPlace {
  if (entree.horaireConnu === false) return { connu: false };

  const contexte = construireContexte(entree);
  const sports = entree.sports.filter((sport) => sport.fois > 0);
  const blocs = sports.map((sport) => blocDuSport(sport, contexte.reglages.trajetEtDoucheMinutes));
  const plafond = Math.max(0, ...blocs);
  const minimum = blocs.length > 0 ? Math.min(...blocs) : 0;
  const besoinMinutes = sports.reduce((somme, sport, i) => somme + sport.fois * (blocs[i] ?? 0), 0);

  const momentsPreferes = new Set<Moment>();
  const sansPreference = sports.some((sport) => sport.momentsPreferes.length === 0);
  for (const sport of sports) {
    for (const moment of sport.momentsPreferes) momentsPreferes.add(moment);
  }

  const parJour = contexte.jours.map((_, jourIndex) => {
    if (plafond === 0) return 0;
    const fenetre = fenetreDuJour(contexte, jourIndex);
    let meilleure = 0;
    for (let debut = fenetre.debut; debut + minimum <= fenetre.fin; debut += CONFIG.place.pasDeDebutMinutes) {
      if (!sansPreference && !momentsPreferes.has(momentDe(debut))) continue;
      // La longueur la plus grande qui passe, par pas de 5 minutes, coupée au plafond.
      for (let longueur = plafond; longueur >= minimum && longueur > meilleure; longueur -= CONFIG.place.pasDeLongueurMinutes) {
        if (motifImpossible(contexte, jourIndex, debut, longueur, []) === null) {
          meilleure = longueur;
          break;
        }
      }
    }
    return meilleure >= minimum ? meilleure : 0;
  });

  const revisionsMinutes = contexte.reglages.revisionParExamenMinutes * contexte.nombreExamens;
  const placeMinutes = Math.max(0, parJour.reduce((somme, jour) => somme + jour, 0) - revisionsMinutes);
  return { connu: true, placeMinutes, besoinMinutes, revisionsMinutes, etat: etatDeLaPlace(placeMinutes, besoinMinutes), parJour };
}
