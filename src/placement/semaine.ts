/**
 * Section 5.4 : choisir la semaine.
 *
 * Décision de la personne (2026-12-18) : une séance qui n'a aucune place possible est signalée
 * seule, les autres sont placées. La règle « retirer la dernière séance de la liste » ne sert que
 * quand chaque séance a une place mais qu'il manque des jours libres pour toutes.
 */

import { CONFIG, UNITE_DE_COUT } from "./config.ts";
import { construireContexte } from "./contexte.ts";
import type { Contexte } from "./contexte.ts";
import { blocDuSport, meilleurCreneau } from "./creneaux.ts";
import type { Creneau } from "./creneaux.ts";
import type { EntreeSemaine, ResultatSemaine, SeancePlacee, SeanceSansPlace, Sport } from "./types.ts";
import { element } from "./utilitaires.ts";

interface Demande {
  readonly sport: Sport;
  readonly numero: number;
  /** Le meilleur créneau de chaque jour de la semaine, ou `null`. */
  readonly options: readonly (Creneau | null)[];
}

/** Les séances à placer, dans l'ordre de priorité, chaque sport répété selon son nombre de fois. */
function listerDemandes(contexte: Contexte, sports: readonly Sport[]): Demande[] {
  const demandes: Demande[] = [];
  for (const sport of sports) {
    const dejaFixees = contexte.fixesParSport.get(sport.id) ?? 0;
    const bloc = blocDuSport(sport, contexte.reglages.trajetEtDoucheMinutes);
    const options = Array.from({ length: 7 }, (_, jourIndex) =>
      contexte.joursFixes.has(jourIndex) ? null : meilleurCreneau(contexte, sport, bloc, jourIndex),
    );
    for (let numero = dejaFixees + 1; numero <= sport.fois; numero++) {
      demandes.push({ sport, numero, options });
    }
  }
  return demandes;
}

/**
 * Teste toutes les combinaisons de jours différents et garde la moins chère.
 * Les jours sont essayés dans l'ordre : à coût égal, la première trouvée est la plus petite
 * séance par séance (jour, puis heure), comme le demande le brief.
 */
function meilleureAffectation(demandes: readonly Demande[], joursFixes: ReadonlySet<number>): Creneau[] | null {
  const pris = new Set<number>(joursFixes);
  const choix: Creneau[] = [];
  const meilleur: { cout: number; choix: Creneau[] | null } = { cout: Infinity, choix: null };
  const paire = CONFIG.couts.paireDeJours * UNITE_DE_COUT;

  const explorer = (profondeur: number, cout: number): void => {
    if (cout >= meilleur.cout) return;
    if (profondeur === demandes.length) {
      meilleur.cout = cout;
      meilleur.choix = [...choix];
      return;
    }
    const demande = element(demandes, profondeur);
    for (let jour = 0; jour < 7; jour++) {
      const option = demande.options[jour];
      if (option === null || option === undefined || pris.has(jour)) continue;
      const paires = (pris.has(jour - 1) ? 1 : 0) + (pris.has(jour + 1) ? 1 : 0);
      pris.add(jour);
      choix.push(option);
      explorer(profondeur + 1, cout + option.cout + paires * paire);
      choix.pop();
      pris.delete(jour);
    }
  };
  explorer(0, 0);
  return meilleur.choix;
}

export function choisirSemaine(entree: EntreeSemaine): ResultatSemaine {
  const contexte = construireContexte(entree);
  const toutes = listerDemandes(contexte, entree.sports);

  const sansPlace: SeanceSansPlace[] = [];
  let gardees = toutes.filter((demande) => {
    const possible = demande.options.some((option) => option !== null);
    if (!possible) {
      sansPlace.push({ sportId: demande.sport.id, numero: demande.numero, raison: "aucun-creneau" });
    }
    return possible;
  });

  // Si rien ne convient, on retire la dernière séance de la liste et on recommence.
  let choix = meilleureAffectation(gardees, contexte.joursFixes);
  while (choix === null && gardees.length > 0) {
    const retiree = element(gardees, gardees.length - 1);
    sansPlace.push({ sportId: retiree.sport.id, numero: retiree.numero, raison: "pas-assez-de-jours" });
    gardees = gardees.slice(0, -1);
    choix = meilleureAffectation(gardees, contexte.joursFixes);
  }

  const creneaux = choix ?? [];
  const seances: SeancePlacee[] = gardees.map((demande, i) => {
    const creneau = element(creneaux, i);
    return {
      sportId: demande.sport.id,
      numero: demande.numero,
      jour: element(contexte.jours, creneau.jourIndex),
      jourIndex: creneau.jourIndex,
      debutMinute: creneau.debutMinute,
      finMinute: creneau.finMinute,
      moment: creneau.moment,
      cout: creneau.cout / UNITE_DE_COUT,
    };
  });

  // Coût total : créneaux plus paires de jours (avec les séances fixes de la semaine).
  const jours = new Set<number>(contexte.joursFixes);
  let total = 0;
  for (const creneau of creneaux) {
    total += creneau.cout;
    total += ((jours.has(creneau.jourIndex - 1) ? 1 : 0) + (jours.has(creneau.jourIndex + 1) ? 1 : 0)) * CONFIG.couts.paireDeJours * UNITE_DE_COUT;
    jours.add(creneau.jourIndex);
  }

  // Les séances sans place sont rendues dans l'ordre de priorité de la liste.
  const ordre = new Map(toutes.map((demande, i) => [`${demande.sport.id}#${demande.numero}`, i] as const));
  sansPlace.sort((a, b) => (ordre.get(`${a.sportId}#${a.numero}`) ?? 0) - (ordre.get(`${b.sportId}#${b.numero}`) ?? 0));

  return { seances, sansPlace, cout: total / UNITE_DE_COUT };
}
