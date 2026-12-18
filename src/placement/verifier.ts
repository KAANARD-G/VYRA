import { construireContexte } from "./contexte.ts";
import { blocDuSport, motifImpossible } from "./creneaux.ts";
import type { MotifImpossible } from "./creneaux.ts";
import { differenceEnJours } from "./temps.ts";
import type { EntreeSemaine, Jour } from "./types.ts";

export interface VerificationCreneau {
  readonly possible: boolean;
  /** Le premier motif qui rend le créneau impossible. */
  readonly motif: MotifImpossible | null;
}

/** Ce créneau est-il possible pour ce sport (section 5.2) ? `debutMinute` est la minute du jour. */
export function verifierCreneau(entree: EntreeSemaine, sportId: string, jour: Jour, debutMinute: number): VerificationCreneau {
  const sport = entree.sports.find((s) => s.id === sportId);
  if (sport === undefined) {
    throw new RangeError(`Sport inconnu : ${sportId}`);
  }
  const contexte = construireContexte(entree);
  const jourIndex = differenceEnJours(entree.lundi, jour);
  if (jourIndex < 0 || jourIndex > 6) {
    throw new RangeError(`Ce jour n'est pas dans la semaine du ${entree.lundi} : ${jour}`);
  }
  const bloc = blocDuSport(sport, contexte.reglages.trajetEtDoucheMinutes);
  const motif = motifImpossible(contexte, jourIndex, debutMinute, bloc, sport.momentsInterdits);
  return { possible: motif === null, motif };
}
