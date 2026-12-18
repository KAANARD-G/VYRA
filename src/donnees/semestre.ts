/**
 * La vue du semestre : la place libre semaine après semaine, les semaines serrées, les examens,
 * le mode examens (semaines allégées) et le bilan du dimanche.
 *
 * Tout est pur : la date actuelle est un paramètre. Rien ne bouge sans la personne : le mode
 * examens est proposé, jamais activé seul (brief 5.7).
 *
 * Choix du code (voir docs/DECISIONS.md) :
 *  - la place d'une semaine ne tient pas compte des séances déjà acceptées (le besoin les compte) ;
 *  - une semaine sans événement n'a pas de valeur, une semaine de vacances non plus : la trace s'arrête ;
 *  - le besoin de référence est celui du rythme normal, même pour une semaine allégée.
 */

import { ajouterJours, blocDuSport, CONFIG, differenceEnJours, instantLocal, placeDeLaSemaine, proposerModeExamens, REGLAGES_PAR_DEFAUT } from "../placement/index.ts";
import type { EtatPlace, Jour } from "../placement/index.ts";
import { allegementDe, allegerSemaines, seancesParSemaineNormal, sportsActifs } from "./allegements.ts";
import { developperEvenements, evenementsDeLaSemaine, lundiDe } from "./evenements.ts";
import { aujourdhuiLocal, semaineEntiereEnVacances } from "./semaine-vue.ts";
import type { DonneesProfil, EvenementStocke } from "./types.ts";

/** Combien de semaines au plus on regarde en avant, la semaine en cours comprise. */
export const SEMAINES_MAX = 20;

export interface ExamenVue {
  readonly id: string;
  readonly titre: string;
  readonly jour: Jour;
  readonly debutMinute: number;
  readonly finMinute: number;
}

export interface SemaineDuSemestre {
  readonly lundi: Jour;
  /** Le numéro de la semaine dans l'année (norme ISO), par exemple « 12 ». */
  readonly numero: string;
  /** Faux s'il n'y a aucun événement cette semaine-là : la place n'est pas connue. */
  readonly connue: boolean;
  readonly vacances: boolean;
  /** `null` si la semaine est inconnue ou en vacances. */
  readonly placeMinutes: number | null;
  readonly besoinMinutes: number;
  readonly etat: EtatPlace | null;
  readonly nombreExamens: number;
  /** Ça ne rentre pas ou c'est juste : la semaine est dans la liste des semaines serrées. */
  readonly serree: boolean;
  /** Le mode examens est proposé : deux examens ou plus, ou « ça ne rentre pas ». */
  readonly modeExamensPropose: boolean;
  /** Le nombre de séances gardées, si la semaine est allégée. */
  readonly allegee: number | null;
  /** La semaine qui suit une semaine allégée : on reprend en douceur. */
  readonly retourEnDouceur: boolean;
}

export type EtatSemestre = "sans-horaire" | "sans-sport" | "aucune-semaine-serree" | "des-semaines-serrees";

export interface VueSemestre {
  readonly etat: EtatSemestre;
  readonly semaines: readonly SemaineDuSemestre[];
  /** Index de la semaine en cours dans `semaines` (toujours 0 : on regarde en avant). */
  readonly indexCourant: number;
  readonly besoinMinutes: number;
  readonly examens: readonly ExamenVue[];
  /** Les semaines où le mode examens est proposé et pas encore choisi. */
  readonly aAlleger: readonly Jour[];
  /** Le nombre de séances par semaine au rythme normal. */
  readonly seancesParSemaine: number;
}

// ---------- Calendrier ----------

/** Le numéro de la semaine ISO d'un lundi : la semaine qui contient le premier jeudi de l'année. */
export function numeroDeSemaine(lundi: Jour): string {
  const [annee, mois, jour] = lundi.split("-").map(Number) as [number, number, number];
  const jeudi = new Date(Date.UTC(annee, mois - 1, jour + 3));
  const debutAnnee = Date.UTC(jeudi.getUTCFullYear(), 0, 1);
  const jourDeLAnnee = Math.floor((jeudi.getTime() - debutAnnee) / 86_400_000);
  return String(Math.floor(jourDeLAnnee / 7) + 1);
}

// ---------- La vue ----------

function dernierJourConnu(evenements: readonly EvenementStocke[], premier: Jour): Jour {
  const limite = ajouterJours(premier, 7 * (SEMAINES_MAX - 1));
  let fin = premier;
  for (const e of evenements) {
    const jour = e.repetition === "hebdomadaire" ? (e.jusquau ?? limite) : (e.date ?? premier);
    if (jour > fin) fin = jour;
  }
  return fin > limite ? limite : fin;
}

function examensDe(evenements: readonly EvenementStocke[], lundi: Jour): ExamenVue[] {
  return evenementsDeLaSemaine(evenements, lundi)
    .filter(({ evenement }) => evenement.type === "examen")
    .map(({ evenement, jourIndex }) => ({
      id: `${evenement.id}@${ajouterJours(lundi, jourIndex)}`,
      titre: evenement.titre,
      jour: ajouterJours(lundi, jourIndex),
      debutMinute: evenement.debutMinute,
      finMinute: evenement.finMinute,
    }));
}

/** Le début d'une journée loin avant le lundi : aucune heure de la semaine n'est « déjà passée ». */
function avantLaSemaine(lundi: Jour): number {
  return instantLocal(ajouterJours(lundi, -1), 0);
}

export function vueDuSemestre(donnees: DonneesProfil, maintenant: number): VueSemestre {
  const actifs = sportsActifs(donnees);
  const seancesParSemaine = seancesParSemaineNormal(donnees);
  const premier = lundiDe(aujourdhuiLocal(maintenant));
  const dernier = lundiDe(dernierJourConnu(donnees.evenements, premier));
  const nombre = Math.min(SEMAINES_MAX, differenceEnJours(premier, dernier) / 7 + 1);
  const trajet = donnees.reglages.trajetEtDoucheMinutes ?? REGLAGES_PAR_DEFAUT.trajetEtDoucheMinutes;
  const besoinDeBase = actifs.reduce((somme, sport) => somme + sport.fois * blocDuSport(sport, trajet), 0);

  const semaines: SemaineDuSemestre[] = [];
  const examens: ExamenVue[] = [];

  for (let i = 0; i < nombre; i += 1) {
    const lundi = ajouterJours(premier, 7 * i);
    const evenementsDeLaSemaineCourante = evenementsDeLaSemaine(donnees.evenements, lundi);
    const connue = evenementsDeLaSemaineCourante.length > 0;
    const vacances = semaineEntiereEnVacances(donnees, lundi);
    const examensDeLaSemaine = examensDe(donnees.evenements, lundi);
    examens.push(...examensDeLaSemaine);

    let placeMinutes: number | null = null;
    let etat: EtatPlace | null = null;
    if (connue && !vacances && actifs.length > 0) {
      const resultat = placeDeLaSemaine({
        maintenant: avantLaSemaine(lundi),
        lundi,
        evenements: developperEvenements(donnees.evenements, lundi),
        sports: actifs,
        seancesFixes: [],
        reglages: donnees.reglages,
        horaireConnu: true,
      });
      if (resultat.connu) {
        placeMinutes = resultat.placeMinutes;
        etat = resultat.etat;
      }
    }

    const allegement = allegementDe(donnees, lundi);
    const avant = allegementDe(donnees, ajouterJours(lundi, -7));
    semaines.push({
      lundi,
      numero: numeroDeSemaine(lundi),
      connue,
      vacances,
      placeMinutes,
      besoinMinutes: besoinDeBase,
      etat,
      nombreExamens: examensDeLaSemaine.length,
      serree: etat === "juste" || etat === "insuffisant",
      modeExamensPropose: connue && !vacances && proposerModeExamens(examensDeLaSemaine.length, etat),
      allegee: allegement === undefined ? null : allegement.minimum,
      retourEnDouceur: allegement === undefined && avant !== undefined,
    });
  }

  const aAlleger = semaines.filter((s) => s.modeExamensPropose && s.allegee === null).map((s) => s.lundi);
  const nAvecHoraire = donnees.evenements.length;
  const etat: EtatSemestre =
    nAvecHoraire === 0
      ? "sans-horaire"
      : actifs.length === 0
        ? "sans-sport"
        : semaines.some((s) => s.serree || s.modeExamensPropose)
          ? "des-semaines-serrees"
          : "aucune-semaine-serree";

  return { etat, semaines, indexCourant: 0, besoinMinutes: besoinDeBase, examens, aAlleger, seancesParSemaine };
}

// ---------- Bilan du dimanche ----------

export interface BilanDuDimanche {
  /** Le dimanche concerné. */
  readonly dimanche: Jour;
  readonly faites: number;
  /** Les séances prévues : faites, sautées, ou acceptées et pas encore faites. */
  readonly prevues: number;
}

/**
 * Le bilan se montre le dimanche, une fois, s'il y avait au moins une séance prévue cette
 * semaine. « 2 séances sur 3. On garde le même rythme ? » Sauter une séance n'est pas un échec.
 */
export function bilanDuDimanche(donnees: DonneesProfil, maintenant: number): BilanDuDimanche | null {
  const aujourdhui = aujourdhuiLocal(maintenant);
  const lundi = lundiDe(aujourdhui);
  const dimanche = ajouterJours(lundi, 6);
  if (aujourdhui !== dimanche || donnees.bilanVuLe === dimanche) return null;
  const seances = donnees.seances.filter((s) => {
    const i = differenceEnJours(lundi, s.jour);
    return i >= 0 && i <= 6;
  });
  const prevues = seances.length;
  if (prevues === 0) return null;
  return { dimanche, faites: seances.filter((s) => s.etat === "faite").length, prevues };
}

/**
 * Note que le bilan a été vu. Si la personne veut alléger, la semaine suivante garde une séance
 * de moins que cette semaine (de 0 à 3, et jamais plus que le rythme normal).
 */
export function noterLeBilan(donnees: DonneesProfil, bilan: BilanDuDimanche, alleger: boolean): DonneesProfil {
  const vu: DonneesProfil = { ...donnees, bilanVuLe: bilan.dimanche };
  if (!alleger) return vu;
  const minimum = Math.max(0, Math.min(CONFIG.modeExamens.minimumDeSeancesMax, bilan.prevues - 1, seancesParSemaineNormal(donnees)));
  return allegerSemaines(vu, [ajouterJours(bilan.dimanche, 1)], minimum);
}
