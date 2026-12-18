/**
 * Le ménage quotidien : un compte sans activité depuis 12 mois est supprimé, comme un compte gelé depuis plus
 * de 30 jours, une liaison expirée, et ce qu'un compte supprimé à moitié a laissé. Cette règle est annoncée
 * à la personne (page Confidentialité et écran Profil).
 */

import { SYNCHRO } from "../synchro/config.ts";
import type { Coffre } from "./coffre.ts";

export interface BilanNettoyage {
  readonly comptes: number;
  readonly liaisons: number;
}

interface FicheCompte {
  readonly activite?: unknown;
  readonly gele?: { readonly le?: unknown };
}

export async function nettoyer(coffre: Coffre, maintenant: number): Promise<BilanNettoyage> {
  let comptes = 0;
  let liaisons = 0;

  const parCompte = new Map<string, string[]>();
  for (const { cle } of await coffre.lister("compte/")) {
    const id = cle.split("/")[1];
    if (id === undefined) continue;
    parCompte.set(id, [...(parCompte.get(id) ?? []), cle]);
  }
  for (const [id, cles] of parCompte) {
    const entree = await coffre.lire(`compte/${id}/meta`);
    let perime = entree === null;
    if (entree !== null) {
      try {
        const fiche = JSON.parse(entree.texte) as FicheCompte;
        const activite = typeof fiche.activite === "number" ? fiche.activite : 0;
        const geleLe = typeof fiche.gele?.le === "number" ? fiche.gele.le : null;
        perime = maintenant - activite > SYNCHRO.inactiviteMaxMs || (geleLe !== null && maintenant - geleLe > SYNCHRO.gelMaxMs);
      } catch {
        perime = true;
      }
    }
    if (!perime) continue;
    for (const cle of cles) if (!cle.endsWith("/meta")) await coffre.supprimer(cle);
    await coffre.supprimer(`compte/${id}/meta`);
    comptes += 1;
  }

  for (const { cle } of await coffre.lister("liaison/")) {
    const entree = await coffre.lire(cle);
    let expiree = entree === null;
    if (entree !== null) {
      try {
        const expireLe = (JSON.parse(entree.texte) as { expireLe?: unknown }).expireLe;
        expiree = typeof expireLe !== "number" || expireLe < maintenant;
      } catch {
        expiree = true;
      }
    }
    if (!expiree) continue;
    await coffre.supprimer(cle);
    liaisons += 1;
  }
  return { comptes, liaisons };
}
