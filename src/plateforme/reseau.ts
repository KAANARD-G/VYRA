/**
 * Le réseau, pour la synchronisation seulement : des appels vers `/api/synchro/` sur ce même site. Rien d'autre
 * ne sort de l'appareil. Aucun cookie, aucun référent, aucune mise en cache ; une erreur de réseau devient un
 * statut 0, jamais une exception.
 */

import { SANS_RESEAU, type OptionsAppel, type ReponseReseau, type Transport } from "../synchro/transport.ts";

const DELAI_MS = 15_000;

function objet(texte: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(texte);
    return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function transportFetch(delaiMs = DELAI_MS): Transport {
  return {
    async appeler(methode: string, chemin: string, options: OptionsAppel = {}): Promise<ReponseReseau> {
      const entetes: Record<string, string> = { ...options.entetes };
      if (options.jeton !== undefined) entetes.authorization = `Bearer ${options.jeton}`;
      let corps: string | undefined;
      if (options.corps !== undefined) {
        corps = JSON.stringify(options.corps);
        entetes["content-type"] = "application/json";
      }
      const arret = new AbortController();
      const minuteur = window.setTimeout(() => {
        arret.abort();
      }, delaiMs);
      try {
        const reponse = await fetch(chemin, {
          method: methode,
          headers: entetes,
          ...(corps === undefined ? {} : { body: corps }),
          credentials: "omit",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          redirect: "error",
          signal: arret.signal,
        });
        return { statut: reponse.status, corps: objet(await reponse.text()) };
      } catch {
        return SANS_RESEAU;
      } finally {
        window.clearTimeout(minuteur);
      }
    },
  };
}

/** Un seul tour à la fois, même si l'application est ouverte dans plusieurs onglets. */
export function verrouNavigateur(nom: string): <T>(travail: () => Promise<T>) => Promise<T> {
  return <T>(travail: () => Promise<T>): Promise<T> => {
    if (typeof navigator === "undefined" || !("locks" in navigator)) return travail();
    return navigator.locks.request(nom, travail);
  };
}
