/**
 * Le ménage quotidien de « Relier mes appareils » : comptes laissés de côté depuis 12 mois, comptes gelés depuis
 * 30 jours, liaisons expirées. Netlify ne lance les fonctions planifiées que sur la version publiée (production).
 */

import { getStore } from "@netlify/blobs";
import type { Config } from "@netlify/functions";

import { coffreBlobs } from "../../src/serveur-synchro/coffre-blobs.ts";
import { nettoyer } from "../../src/serveur-synchro/nettoyage.ts";
import { SYNCHRO } from "../../src/synchro/config.ts";

export default async (): Promise<void> => {
  if (process.env.VYRA_SYNCHRO === "non") return;
  const store = getStore({ name: "synchro", consistency: "strong", region: SYNCHRO.regionBlobs });
  await nettoyer(coffreBlobs(store), Date.now());
};

export const config: Config = { schedule: "@daily" };
