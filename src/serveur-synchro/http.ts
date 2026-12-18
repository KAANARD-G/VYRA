/**
 * Passe de la requête web (`Request`) au format du gestionnaire et revient (`Response`). Aucun journal,
 * aucune donnée gardée : ce que le serveur reçoit n'est écrit nulle part ailleurs que dans le coffre.
 */

import type { Coffre } from "./coffre.ts";
import { traiter, type Reponse } from "./gestionnaire.ts";
import { SYNCHRO } from "../synchro/config.ts";

export const PREFIXE_ADRESSE = "/api/synchro/";

const ENTETES = {
  "content-type": "application/json",
  // Ni le navigateur ni un relais ne gardent de copie d'une réponse.
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

function enReponse(r: Reponse): Response {
  return new Response(r.corps === null ? null : JSON.stringify(r.corps), { status: r.statut, headers: ENTETES });
}

/** `desactive` : la variable de configuration qui coupe la fonction (un clone du projet sans serveur). */
export async function repondre(requete: Request, coffre: Coffre, maintenant: number, desactive: boolean): Promise<Response> {
  if (desactive) return enReponse({ statut: 503, corps: { erreur: "desactive" } });
  const url = new URL(requete.url);
  if (!url.pathname.startsWith(PREFIXE_ADRESSE)) return enReponse({ statut: 404, corps: { erreur: "introuvable" } });
  const segments = url.pathname
    .slice(PREFIXE_ADRESSE.length)
    .split("/")
    .filter((s) => s !== "");

  const declare = Number(requete.headers.get("content-length") ?? "0");
  if (Number.isFinite(declare) && declare > SYNCHRO.corpsMax) return enReponse({ statut: 413, corps: { erreur: "trop-gros" } });
  const corps = requete.method === "GET" || requete.method === "DELETE" ? "" : await requete.text();

  return enReponse(
    await traiter({ methode: requete.method, segments, entete: (nom) => requete.headers.get(nom), corps }, coffre, maintenant),
  );
}
