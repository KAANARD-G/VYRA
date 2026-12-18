/**
 * Le profil découpé en éléments, et la fusion élément par élément (docs/SYNCHRO.md, « Fusion »).
 *
 * Un élément = une clé stable (`seance:<id>`), une valeur en JSON canonique (ou `null` : supprimé),
 * un horodatage et l'appareil qui l'a écrit. La plus récente gagne ; à égalité, l'appareil dont
 * l'identifiant est le plus grand. La fusion est commutative et idempotente : l'ordre dans lequel on
 * lit les copies ne change rien. Tout ce fichier est du calcul pur.
 */

import { SYNCHRO } from "./config.ts";
import { jsonCanonique } from "./codage.ts";
import { frapper, limiterAvance, observer, type Horloge } from "./horloge.ts";
import type { DonneesProfil } from "../donnees/types.ts";
import { verifierDonnees } from "../donnees/valider.ts";

export interface Element {
  readonly cle: string;
  /** JSON canonique, ou `null` pour une suppression (une pierre tombale). */
  readonly valeur: string | null;
  readonly t: number;
  readonly appareil: string;
}

export type Elements = ReadonlyMap<string, Element>;

/** Les valeurs qu'un appareil neuf a avant d'avoir rien saisi : il ne doit pas écraser les réglages des autres. */
const PAR_DEFAUT: ReadonlyMap<string, string> = new Map([
  ["prenom", "null"],
  ["reglages", "{}"],
  ["vacances", "[]"],
  ["ordreSports", "[]"],
]);

/** Le profil, aplati : clé de l'élément vers sa valeur en JSON canonique. Le thème et les dates locales n'en font pas partie. */
export function aplatir(donnees: DonneesProfil): ReadonlyMap<string, string> {
  const m = new Map<string, string>();
  m.set("prenom", jsonCanonique(donnees.prenom));
  m.set("reglages", jsonCanonique(donnees.reglages));
  m.set("vacances", jsonCanonique(donnees.vacances));
  m.set("ordreSports", jsonCanonique(donnees.sports.map((s) => s.id)));
  for (const e of donnees.evenements) m.set(`evenement:${e.id}`, jsonCanonique(e));
  for (const s of donnees.sports) m.set(`sport:${s.id}`, jsonCanonique(s));
  for (const s of donnees.seances) m.set(`seance:${s.id}`, jsonCanonique(s));
  for (const a of donnees.allegements ?? []) m.set(`allegement:${a.lundi}`, jsonCanonique(a));
  if (donnees.bilanVuLe !== undefined) m.set("bilan", jsonCanonique(donnees.bilanVuLe));
  return m;
}

/**
 * Ce que la personne a changé ici depuis la dernière fois : un élément neuf par différence, une pierre
 * tombale pour ce qui a disparu.
 */
export function changementsLocaux(
  donnees: DonneesProfil,
  connus: Elements,
  appareil: string,
  horloge: Horloge,
  maintenant: number,
): { readonly elements: readonly Element[]; readonly horloge: Horloge } {
  const sortie: Element[] = [];
  let h = horloge;
  const frappe = (): number => {
    const r = frapper(h, maintenant);
    h = r.horloge;
    return r.t;
  };
  const plat = aplatir(donnees);
  // Ordre stable : deux appels avec les mêmes entrées donnent les mêmes horodatages.
  for (const cle of [...plat.keys()].sort()) {
    const texte = plat.get(cle);
    if (texte === undefined) continue;
    const connu = connus.get(cle);
    if (connu === undefined && PAR_DEFAUT.get(cle) === texte) continue;
    if (connu?.valeur === texte) continue;
    sortie.push({ cle, valeur: texte, t: frappe(), appareil });
  }
  for (const [cle, connu] of [...connus].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (connu.valeur !== null && !plat.has(cle)) sortie.push({ cle, valeur: null, t: frappe(), appareil });
  }
  return { elements: sortie, horloge: h };
}

/** Vrai si `a` l'emporte sur `b`. Total et déterministe : jamais d'ex æquo. */
export function gagne(a: Element, b: Element): boolean {
  if (a.t !== b.t) return a.t > b.t;
  if (a.appareil !== b.appareil) return a.appareil > b.appareil;
  return (a.valeur ?? "") >= (b.valeur ?? "");
}

/**
 * Fusionne ce qu'on sait avec les copies lues. Un horodatage trop avancé est ramené à la limite avant
 * d'être comparé, et une suppression vieille de plus de 180 jours est oubliée.
 */
export function fusionner(base: Elements, copies: readonly (readonly Element[])[], maintenant: number): Elements {
  const sortie = new Map<string, Element>();
  const ajouter = (brut: Element): void => {
    const e: Element = { ...brut, t: limiterAvance(brut.t, maintenant) };
    const actuel = sortie.get(e.cle);
    if (actuel === undefined || gagne(e, actuel)) sortie.set(e.cle, e);
  };
  for (const e of base.values()) ajouter(e);
  for (const copie of copies) for (const e of copie) ajouter(e);
  const limite = maintenant - SYNCHRO.dureeTombeMs;
  for (const [cle, e] of sortie) if (e.valeur === null && e.t < limite) sortie.delete(cle);
  return sortie;
}

export function egaux(a: Elements, b: Elements): boolean {
  if (a.size !== b.size) return false;
  for (const [cle, e] of a) {
    const f = b.get(cle);
    if (f?.valeur !== e.valeur || f.t !== e.t || f.appareil !== e.appareil) return false;
  }
  return true;
}

export const enTableau = (elements: Elements): Element[] => [...elements.values()].sort((a, b) => (a.cle < b.cle ? -1 : 1));

export const enCarte = (liste: readonly Element[]): Elements => new Map(liste.map((e) => [e.cle, e]));

class ElementIllisible extends Error {}

function lire(texte: string): unknown {
  try {
    return JSON.parse(texte);
  } catch {
    throw new ElementIllisible("élément illisible");
  }
}

/**
 * Remet les éléments dans le profil. Les listes gardent l'ordre local, puis les nouveautés par clé ; les sports suivent
 * l'ordre de priorité partagé. Tout le profil passe par la vérification de l'import : un élément abîmé le fait refuser
 * en bloc (la fonction lève une erreur), et l'appelant garde alors ses données.
 */
export function appliquer(donnees: DonneesProfil, elements: Elements): DonneesProfil {
  const vivants = new Map<string, string>();
  for (const e of elements.values()) if (e.valeur !== null) vivants.set(e.cle, e.valeur);

  const liste = (prefixe: string, locaux: readonly { readonly id: string }[]): unknown[] => {
    const cles = [...vivants.keys()].filter((c) => c.startsWith(prefixe));
    const dejaLa = locaux.map((x) => `${prefixe}${x.id}`).filter((c) => vivants.has(c));
    const nouveaux = cles.filter((c) => !dejaLa.includes(c)).sort();
    return [...dejaLa, ...nouveaux].map((c) => lire(vivants.get(c) ?? "null"));
  };

  const sportsDansLOrdre = (): unknown[] => {
    const sports = liste("sport:", donnees.sports) as { readonly id: string }[];
    const ordreBrut = vivants.get("ordreSports");
    const ordre = ordreBrut === undefined ? [] : lire(ordreBrut);
    const rang = new Map<string, number>(Array.isArray(ordre) ? (ordre as unknown[]).map((id, i) => [String(id), i]) : []);
    return [...sports].sort((a, b) => (rang.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rang.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  };

  const allegements = liste("allegement:", []);
  const candidat: Record<string, unknown> = {
    ...donnees,
    evenements: liste("evenement:", donnees.evenements),
    sports: sportsDansLOrdre(),
    seances: liste("seance:", donnees.seances),
    allegements,
  };
  // allegement:<lundi> n'a pas d'`id` : on trie par clé, ce que `liste` fait déjà pour les nouveautés.
  if (allegements.length === 0) delete candidat.allegements;
  const unique = (cle: string, champ: string): void => {
    const v = vivants.get(cle);
    if (v !== undefined) candidat[champ] = lire(v);
  };
  unique("prenom", "prenom");
  unique("reglages", "reglages");
  unique("vacances", "vacances");
  const bilan = vivants.get("bilan");
  if (bilan === undefined) delete candidat.bilanVuLe;
  else candidat.bilanVuLe = lire(bilan);
  return verifierDonnees(candidat);
}

/** Ce qu'un appareil sait de la synchronisation : qui il est, ce qu'il connaît, et son horloge. */
export interface EtatLocal {
  readonly appareil: string;
  readonly elements: Elements;
  readonly horloge: Horloge;
}

export type Integration =
  | {
      readonly ok: true;
      readonly etat: EtatLocal;
      /** Le profil à garder : le profil lu, avec les changements des autres appareils. */
      readonly donnees: DonneesProfil;
      /** Vrai si la copie de cet appareil doit être réécrite en ligne. */
      readonly aEcrire: boolean;
    }
  | { readonly ok: false };

/**
 * Un tour de synchronisation, du côté de l'appareil : ce que la personne a changé ici, ce que les autres appareils
 * ont écrit, la fusion, puis le profil qui en résulte. Calcul pur, appelé d'un seul coup sur le profil le plus
 * récent : une modification faite pendant l'attente du réseau n'est jamais perdue.
 * Si une copie contient un élément que l'application refuse, rien ne change (`ok: false`).
 */
export function integrer(
  etat: EtatLocal,
  donnees: DonneesProfil,
  copies: readonly (readonly Element[])[],
  maintenant: number,
): Integration {
  const locaux = changementsLocaux(donnees, etat.elements, etat.appareil, etat.horloge, maintenant);
  let horloge = locaux.horloge;
  for (const copie of copies) for (const e of copie) horloge = observer(horloge, e.t, maintenant);
  const fusion = fusionner(etat.elements, [locaux.elements, ...copies], maintenant);
  try {
    const resultat = appliquer(donnees, fusion);
    return {
      ok: true,
      etat: { appareil: etat.appareil, elements: fusion, horloge: { dernier: limiterAvance(horloge.dernier, maintenant) } },
      donnees: resultat,
      aEcrire: !egaux(fusion, etat.elements),
    };
  } catch {
    return { ok: false };
  }
}
