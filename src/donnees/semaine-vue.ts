/**
 * Ce que l'écran Semaine montre, et les actions de la personne sur ses séances.
 *
 * Les propositions ne sont jamais enregistrées : elles se recalculent à chaque affichage, depuis
 * l'horaire et les séances déjà acceptées. Une séance n'entre dans le profil que quand la personne
 * l'accepte (l’application propose, la personne décide). Toutes les fonctions sont pures : la date
 * actuelle est un paramètre.
 */

import {
  ajouterJours,
  blocDuSport,
  choisirSemaine,
  differenceEnJours,
  REGLAGES_PAR_DEFAUT,
  verifierCreneau,
  versHeureLocale,
} from "../placement/index.ts";
import type { EntreeSemaine, Jour, MotifImpossible, RaisonSansPlace, SeanceFixe, Sport } from "../placement/index.ts";
import { allegementDe, seancesVisees, sportsPourLaSemaine } from "./allegements.ts";
import { developperEvenements, evenementsDeLaSemaine, lundiDe } from "./evenements.ts";
import type { DonneesProfil, EtatSeance, EvenementStocke, SeanceStockee } from "./types.ts";

const MINUTES_PAR_JOUR = 24 * 60;
const JOURS_AVANT_PEREMPTION = 14;
const MS_PAR_JOUR = MINUTES_PAR_JOUR * 60_000;

/** Le jour d'aujourd'hui à Lausanne. */
export function aujourdhuiLocal(maintenant: number): Jour {
  return versHeureLocale(maintenant).jour;
}

export type EtatSemaine =
  | "sans-horaire"
  | "sans-sport"
  | "vacances"
  | "passee"
  | "imprevu"
  | "sans-place"
  | "examens"
  | "proposition"
  | "tout-rentre";

export type NoteSemaine = "examens" | "allegee" | "reprise" | "horaire-perime" | "hors-ligne";

export interface SeanceVue {
  /** L'identifiant enregistré, ou « proposition:sport:numéro » tant qu'elle n'est pas acceptée. */
  readonly id: string;
  readonly sportId: string;
  readonly sportNom: string;
  readonly jour: Jour;
  readonly jourIndex: number;
  readonly debutMinute: number;
  readonly finMinute: number;
  readonly etat: EtatSeance;
  readonly deplaceDepuis: { readonly jour: Jour; readonly debutMinute: number } | null;
  /** Séance de secours : 20 minutes, sans matériel. */
  readonly secours: boolean;
  /** Un cours, un examen ou un autre événement touche le bloc de cette séance. */
  readonly enConflit: boolean;
}

export interface SansPlaceVue {
  readonly sportId: string;
  readonly sportNom: string;
  readonly raison: RaisonSansPlace;
}

export interface EvenementVue {
  readonly id: string;
  readonly titre: string;
  readonly type: EvenementStocke["type"];
  readonly jourIndex: number;
  readonly debutMinute: number;
  readonly finMinute: number;
}

export interface VueSemaine {
  readonly lundi: Jour;
  readonly etat: EtatSemaine;
  readonly notes: readonly NoteSemaine[];
  /** Les séances de la semaine, enregistrées ou proposées, par jour puis par heure. */
  readonly seances: readonly SeanceVue[];
  readonly sansPlace: readonly SansPlaceVue[];
  readonly evenements: readonly EvenementVue[];
  readonly nombreExamens: number;
  /** Le nombre de séances visées cette semaine (moins que d'habitude si elle est allégée). */
  readonly seancesVisees: number;
  readonly nombreProposees: number;
  readonly nombreFaites: number;
}

export const PREFIXE_PROPOSITION = "proposition:";
export const estProposition = (id: string): boolean => id.startsWith(PREFIXE_PROPOSITION);

export function semaineEntiereEnVacances(donnees: DonneesProfil, lundi: Jour): boolean {
  const dimanche = ajouterJours(lundi, 6);
  return donnees.vacances.some((v) => v.debut <= lundi && v.fin >= dimanche);
}

/** Un horaire est « périmé » s'il a été mis à jour par lien il y a plus de 14 jours. */
export function horairePerime(donnees: DonneesProfil, maintenant: number): boolean {
  const maj = donnees.horaireMisAJourLe;
  return maj !== null && maintenant - maj > JOURS_AVANT_PEREMPTION * MS_PAR_JOUR;
}

function nomDuSport(sports: readonly Sport[], id: string): string {
  return sports.find((s) => s.id === id)?.nom ?? "Séance";
}

/** Les séances enregistrées pour cette semaine. */
export function seancesDeLaSemaine(seances: readonly SeanceStockee[], lundi: Jour): SeanceStockee[] {
  return seances.filter((s) => {
    const i = differenceEnJours(lundi, s.jour);
    return i >= 0 && i <= 6;
  });
}

function fixesDe(seances: readonly SeanceStockee[]): SeanceFixe[] {
  return seances.map((s) => ({ sportId: s.sportId, jour: s.jour, debutMinute: s.debutMinute, finMinute: s.finMinute }));
}

export function entreePourLaSemaine(donnees: DonneesProfil, lundi: Jour, maintenant: number): EntreeSemaine {
  return {
    maintenant,
    lundi,
    evenements: developperEvenements(donnees.evenements, lundi),
    sports: sportsPourLaSemaine(donnees, lundi),
    seancesFixes: fixesDe(seancesDeLaSemaine(donnees.seances, lundi)),
    reglages: donnees.reglages,
  };
}

function trier(seances: SeanceVue[]): SeanceVue[] {
  return seances.sort((a, b) => a.jourIndex - b.jourIndex || a.debutMinute - b.debutMinute || a.id.localeCompare(b.id));
}

export function vueDeLaSemaine(donnees: DonneesProfil, lundi: Jour, maintenant: number, enLigne = true): VueSemaine {
  const stockees = seancesDeLaSemaine(donnees.seances, lundi);
  const evenements = evenementsDeLaSemaine(donnees.evenements, lundi).map(({ evenement, jourIndex }) => ({
    id: evenement.id,
    titre: evenement.titre,
    type: evenement.type,
    jourIndex,
    debutMinute: evenement.debutMinute,
    finMinute: evenement.finMinute,
  }));
  const nombreExamens = evenements.filter((e) => e.type === "examen").length;
  const sportsActifs = donnees.sports.filter((s) => s.fois > 0);

  const dimanche = ajouterJours(lundi, 6);
  const passee = dimanche < aujourdhuiLocal(maintenant);
  const vacances = semaineEntiereEnVacances(donnees, lundi);
  const sansHoraire = donnees.evenements.length === 0;

  const seances: SeanceVue[] = stockees.map((s) => ({
    id: s.id,
    sportId: s.sportId,
    sportNom: nomDuSport(donnees.sports, s.sportId),
    jour: s.jour,
    jourIndex: differenceEnJours(lundi, s.jour),
    debutMinute: s.debutMinute,
    finMinute: s.finMinute,
    etat: s.etat,
    deplaceDepuis: s.deplaceDepuis,
    secours: s.secours === true,
    enConflit: false,
  }));

  let sansPlace: SansPlaceVue[] = [];
  if (!passee && !vacances && !sansHoraire && sportsActifs.length > 0) {
    const resultat = choisirSemaine(entreePourLaSemaine(donnees, lundi, maintenant));
    for (const p of resultat.seances) {
      seances.push({
        id: `${PREFIXE_PROPOSITION}${p.sportId}:${String(p.numero)}`,
        sportId: p.sportId,
        sportNom: nomDuSport(donnees.sports, p.sportId),
        jour: p.jour,
        jourIndex: p.jourIndex,
        debutMinute: p.debutMinute,
        finMinute: p.finMinute,
        etat: "proposee",
        deplaceDepuis: null,
        secours: false,
        enConflit: false,
      });
    }
    sansPlace = resultat.sansPlace.map((s) => ({ sportId: s.sportId, sportNom: nomDuSport(donnees.sports, s.sportId), raison: s.raison }));
  }

  // Un événement qui touche le bloc d'une séance encore à faire : un imprévu à replacer.
  const toucheUnEvenement = (s: SeanceVue): boolean =>
    s.etat !== "faite" && s.etat !== "sautee" && evenements.some((e) => e.jourIndex === s.jourIndex && e.debutMinute < s.finMinute && s.debutMinute < e.finMinute);
  const avecConflits = seances.map((s) => (toucheUnEvenement(s) ? { ...s, enConflit: true } : s));
  seances.splice(0, seances.length, ...avecConflits);

  const nombreProposees = seances.filter((s) => s.etat === "proposee").length;
  const nombreFaites = seances.filter((s) => s.etat === "faite").length;

  let etat: EtatSemaine;
  if (sansHoraire) etat = "sans-horaire";
  else if (sportsActifs.length === 0 && stockees.length === 0) etat = "sans-sport";
  else if (vacances) etat = "vacances";
  else if (passee) etat = "passee";
  else if (seances.some((s) => s.enConflit)) etat = "imprevu";
  else if (sansPlace.length > 0) etat = "sans-place";
  else if (nombreExamens > 0) etat = "examens";
  else if (nombreProposees > 0) etat = "proposition";
  else etat = "tout-rentre";

  const notes: NoteSemaine[] = [];
  if (nombreExamens > 0 && etat !== "examens") notes.push("examens");
  if (allegementDe(donnees, lundi) !== undefined) notes.push("allegee");
  else if (allegementDe(donnees, ajouterJours(lundi, -7)) !== undefined) notes.push("reprise");
  if (horairePerime(donnees, maintenant)) notes.push("horaire-perime");
  if (!enLigne) notes.push("hors-ligne");

  return {
    lundi,
    etat,
    notes,
    seances: trier(seances),
    sansPlace,
    evenements,
    nombreExamens,
    seancesVisees: seancesVisees(donnees, lundi),
    nombreProposees,
    nombreFaites,
  };
}

// ---------- Actions de la personne ----------

function enregistree(s: SeanceVue, id: string, etat: EtatSeance): SeanceStockee {
  return {
    id,
    sportId: s.sportId,
    numero: Number(s.id.split(":").at(-1)) || 1,
    jour: s.jour,
    debutMinute: s.debutMinute,
    finMinute: s.finMinute,
    etat,
    deplaceDepuis: s.deplaceDepuis,
    ...(s.secours ? { secours: true } : {}),
  };
}

/** Accepte toutes les propositions de la semaine. */
export function accepterPropositions(donnees: DonneesProfil, vue: VueSemaine, nouvelId: () => string): DonneesProfil {
  const nouvelles = vue.seances.filter((s) => estProposition(s.id)).map((s) => enregistree(s, nouvelId(), "acceptee"));
  return nouvelles.length === 0 ? donnees : { ...donnees, seances: [...donnees.seances, ...nouvelles] };
}

/** Accepte une seule proposition. */
export function accepterUneProposition(donnees: DonneesProfil, vue: VueSemaine, id: string, nouvelId: () => string): DonneesProfil {
  const cible = vue.seances.find((s) => s.id === id && estProposition(s.id));
  return cible === undefined ? donnees : { ...donnees, seances: [...donnees.seances, enregistree(cible, nouvelId(), "acceptee")] };
}

/**
 * Change l'état d'une séance. Une proposition qu'on marque « faite » ou « sautée » est d'abord
 * enregistrée : la personne n'a pas besoin de l'accepter avant.
 */
export function marquerSeance(
  donnees: DonneesProfil,
  vue: VueSemaine,
  id: string,
  etat: EtatSeance,
  nouvelId: () => string,
): DonneesProfil {
  const cible = vue.seances.find((s) => s.id === id);
  if (cible === undefined) return donnees;
  if (estProposition(id)) return { ...donnees, seances: [...donnees.seances, enregistree(cible, nouvelId(), etat)] };
  return { ...donnees, seances: donnees.seances.map((s) => (s.id === id ? { ...s, etat } : s)) };
}

/** Enlève une séance enregistrée : elle redevient une proposition (ou disparaît si le sport n'en veut plus). */
export function remettreEnProposition(donnees: DonneesProfil, id: string): DonneesProfil {
  return { ...donnees, seances: donnees.seances.filter((s) => s.id !== id) };
}

export function dureeDuBlocDe(donnees: DonneesProfil, sportId: string): number {
  const sport = donnees.sports.find((s) => s.id === sportId);
  const trajet = donnees.reglages.trajetEtDoucheMinutes ?? REGLAGES_PAR_DEFAUT.trajetEtDoucheMinutes;
  return sport === undefined ? 0 : blocDuSport(sport, trajet);
}

export type ProblemeDeplacement = MotifImpossible | "autre-seance" | "apres-minuit";

export interface VerificationDeplacement {
  /** Vide : le créneau est possible. */
  readonly problemes: readonly ProblemeDeplacement[];
  readonly finMinute: number;
}

/**
 * Vérifie un déplacement à la main, avec les règles de la section 5.2, et signale une autre
 * séance le même jour. Un déplacement avec des problèmes reste permis : la personne décide.
 */
export function verifierDeplacement(
  donnees: DonneesProfil,
  lundi: Jour,
  maintenant: number,
  seance: Pick<SeanceVue, "id" | "sportId">,
  jour: Jour,
  debutMinute: number,
): VerificationDeplacement {
  const finMinute = debutMinute + dureeDuBlocDe(donnees, seance.sportId);
  const problemes: ProblemeDeplacement[] = [];
  if (finMinute > MINUTES_PAR_JOUR) problemes.push("apres-minuit");
  const entree = entreePourLaSemaine({ ...donnees, seances: donnees.seances.filter((s) => s.id !== seance.id) }, lundi, maintenant);
  if (donnees.sports.some((s) => s.id === seance.sportId)) {
    const v = verifierCreneau(entree, seance.sportId, jour, debutMinute);
    if (v.motif !== null) problemes.push(v.motif);
  }
  const autre = donnees.seances.some((s) => s.id !== seance.id && s.jour === jour && s.etat !== "sautee");
  if (autre) problemes.push("autre-seance");
  return { problemes, finMinute };
}

/** La séance sans son drapeau « secours » (le champ est facultatif : on l'omet, on ne le met pas à `undefined`). */
function sansSecours(s: SeanceStockee): SeanceStockee {
  if (s.secours === undefined) return s;
  const copie: { -readonly [K in keyof SeanceStockee]: SeanceStockee[K] } = { ...s };
  delete copie.secours;
  return copie;
}

/** Déplace une séance, enregistrée ou proposée, à un jour et une heure. Elle devient « acceptée ». */
export function deplacerSeance(
  donnees: DonneesProfil,
  vue: VueSemaine,
  id: string,
  jour: Jour,
  debutMinute: number,
  nouvelId: () => string,
  /** Pour une séance de secours : la fin du bloc de 30 minutes, et `secours`. */
  options: { readonly finMinute?: number; readonly secours?: boolean } = {},
): DonneesProfil {
  const cible = vue.seances.find((s) => s.id === id);
  if (cible === undefined) return donnees;
  const fin = options.finMinute ?? debutMinute + dureeDuBlocDe(donnees, cible.sportId);
  const secours = options.secours ?? cible.secours;
  const origine = cible.deplaceDepuis ?? { jour: cible.jour, debutMinute: cible.debutMinute };
  const deplacee: SeanceVue = { ...cible, jour, debutMinute, finMinute: fin, deplaceDepuis: origine, secours };
  if (estProposition(id)) return { ...donnees, seances: [...donnees.seances, enregistree(deplacee, nouvelId(), "acceptee")] };
  return {
    ...donnees,
    seances: donnees.seances.map((s) => {
      if (s.id !== id) return s;
      return {
        ...sansSecours(s),
        jour,
        debutMinute,
        finMinute: fin,
        deplaceDepuis: origine,
        etat: s.etat === "proposee" ? "acceptee" : s.etat,
        ...(secours ? { secours: true } : {}),
      };
    }),
  };
}

/** Remet une séance déplacée à sa place d'avant : jour et heure d'origine, bloc normal. */
export function remettreALOrigine(donnees: DonneesProfil, id: string): DonneesProfil {
  return {
    ...donnees,
    seances: donnees.seances.map((s) => {
      if (s.id !== id || s.deplaceDepuis === null) return s;
      const bloc = dureeDuBlocDe(donnees, s.sportId);
      return { ...sansSecours(s), jour: s.deplaceDepuis.jour, debutMinute: s.deplaceDepuis.debutMinute, finMinute: s.deplaceDepuis.debutMinute + bloc, deplaceDepuis: null };
    }),
  };
}

/** Le lundi de la semaine qui contient aujourd'hui. */
export function lundiDAujourdhui(maintenant: number): Jour {
  return lundiDe(aujourdhuiLocal(maintenant));
}
