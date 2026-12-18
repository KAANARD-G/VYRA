/**
 * « Relier mes appareils » : le serveur. Il ne reçoit que des copies chiffrées (docs/SYNCHRO.md).
 * Toute la logique est dans `src/serveur-synchro/`, testée sans Netlify ; ce fichier ne fait que brancher.
 */

import { getDeployStore, getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

import { coffreBlobs } from "../../src/serveur-synchro/coffre-blobs.ts";
import { repondre } from "../../src/serveur-synchro/http.ts";
import { SYNCHRO } from "../../src/synchro/config.ts";

const NOM = "synchro";

export default async (requete: Request, context: Context): Promise<Response> => {
  // Production : le magasin du site, à Francfort. Aperçus et branches : un magasin lié au déploiement,
  // séparé de la version publique et supprimé avec lui.
  const store =
    context.deploy.context === "production"
      ? getStore({ name: NOM, consistency: "strong", region: SYNCHRO.regionBlobs })
      : getDeployStore({ name: NOM, consistency: "strong" });
  const desactive = process.env.VYRA_SYNCHRO === "non";
  return repondre(requete, coffreBlobs(store), Date.now(), desactive);
};

export const config: Config = {
  path: "/api/synchro/*",
  rateLimit: { windowLimit: SYNCHRO.appelsParMinute, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
