/**
 * Section 5.6 : replacer une séance.
 *
 * Les autres séances restent fixes : elles sont passées dans `seancesFixes`, sans celle
 * qu'on replace. On calcule le meilleur créneau de chaque jour restant de la semaine,
 * sans les jours qui ont déjà une séance. Coût = coût du créneau plus le changement du coût
 * des paires de jours.
 *
 * Séance de secours : 20 minutes, sans matériel, sans trajet, bloc de 30 minutes. Elle n'a pas
 * de moment préféré ni interdit.
 */

import { CONFIG, UNITE_DE_COUT } from "./config.ts";
import { construireContexte } from "./contexte.ts";
import type { Contexte } from "./contexte.ts";
import { blocDuSport, meilleurCreneau } from "./creneaux.ts";
import type { Creneau } from "./creneaux.ts";
import type { EntreeSemaine, Placement, ResultatReplacement, Sport } from "./types.ts";
import { element } from "./utilitaires.ts";

function classer(contexte: Contexte, sport: Sport, bloc: number): Placement[] {
  const paire = CONFIG.couts.paireDeJours * UNITE_DE_COUT;
  const candidats: { creneau: Creneau; cout: number }[] = [];
  for (let jourIndex = 0; jourIndex < 7; jourIndex++) {
    if (contexte.joursFixes.has(jourIndex)) continue;
    const creneau = meilleurCreneau(contexte, sport, bloc, jourIndex);
    if (creneau === null) continue;
    const paires = (contexte.joursFixes.has(jourIndex - 1) ? 1 : 0) + (contexte.joursFixes.has(jourIndex + 1) ? 1 : 0);
    candidats.push({ creneau, cout: creneau.cout + paires * paire });
  }
  candidats.sort((a, b) => a.cout - b.cout || a.creneau.jourIndex - b.creneau.jourIndex);
  return candidats.slice(0, 1 + CONFIG.replacement.alternatives).map(({ creneau, cout }) => ({
    jour: element(contexte.jours, creneau.jourIndex),
    jourIndex: creneau.jourIndex,
    debutMinute: creneau.debutMinute,
    finMinute: creneau.finMinute,
    moment: creneau.moment,
    cout: cout / UNITE_DE_COUT,
  }));
}

export function replacerSeance(entree: EntreeSemaine, sportId: string): ResultatReplacement {
  const sport = entree.sports.find((s) => s.id === sportId);
  if (sport === undefined) {
    throw new RangeError(`Sport inconnu : ${sportId}`);
  }
  const contexte = construireContexte(entree);

  const options = classer(contexte, sport, blocDuSport(sport, contexte.reglages.trajetEtDoucheMinutes));
  if (options.length > 0) return { type: "propositions", options };

  const secours: Sport = {
    id: sport.id,
    nom: sport.nom,
    dureeMinutes: CONFIG.replacement.secours.dureeMinutes,
    fois: 1,
    momentsPreferes: [],
    momentsInterdits: [],
    trajetEtDoucheMinutes: CONFIG.replacement.secours.blocMinutes - CONFIG.replacement.secours.dureeMinutes,
  };
  const optionsSecours = classer(contexte, secours, CONFIG.replacement.secours.blocMinutes);
  return optionsSecours.length > 0 ? { type: "secours", options: optionsSecours } : { type: "aucune" };
}
