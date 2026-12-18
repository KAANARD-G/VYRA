/**
 * Banc d'essai de la synchronisation : des appareils simulés qui parlent au vrai serveur (en mémoire), avec
 * des pannes de réseau à la demande et un journal de tout ce qui passe sur le réseau. Réservé aux tests.
 */

import { creerDepot } from "../donnees/depot.ts";
import { creerMagasin, type Magasin } from "../donnees/magasin.ts";
import type { EvenementStocke } from "../donnees/types.ts";
import { stockageEnMemoire, type Stockage } from "../plateforme/stockage.ts";
import { coffreEnMemoire } from "../serveur-synchro/coffre.ts";
import { traiter } from "../serveur-synchro/gestionnaire.ts";
import { creerMoteur } from "./moteur.ts";
import { lirePersiste, type Persiste } from "./etat-local.ts";
import type { Synchro } from "./synchro.ts";
import { SANS_RESEAU, type ReponseReseau, type Transport } from "./transport.ts";

export interface TraceAppel {
  readonly appareil: string;
  readonly methode: string;
  readonly chemin: string;
  readonly entetes: Readonly<Record<string, string>>;
  readonly corps: string;
  readonly statut: number;
  readonly reponse: string;
}

export interface Reseau {
  /** Plus de réseau du tout. */
  coupe: boolean;
  /** La requête n'arrive pas au serveur. */
  couper: ((methode: string, chemin: string) => boolean) | null;
  /** La requête arrive et s'exécute, mais la réponse se perd. */
  perdre: ((methode: string, chemin: string) => boolean) | null;
  /** Un serveur malhonnête qui change ce qu'il répond. */
  reecrire: ((methode: string, chemin: string, reponse: ReponseReseau) => ReponseReseau) | null;
}

export interface Banc {
  readonly coffre: ReturnType<typeof coffreEnMemoire>;
  /** L'heure vraie, en millisecondes : celle du serveur. */
  readonly horloge: { t: number };
  readonly trace: TraceAppel[];
}

export interface Appareil {
  readonly nom: string;
  readonly moteur: Synchro;
  readonly magasin: Magasin;
  readonly stockage: Stockage;
  readonly reseau: Reseau;
  /** L'avance de l'horloge de cet appareil, modifiable : « la personne a remis l'heure ». */
  readonly decalage: { ms: number };
}

export const DEBUT = Date.UTC(2027, 2, 15, 8, 0);
export const CLE_ETAT = "essai:synchro";

export function creerBanc(): Banc {
  return { coffre: coffreEnMemoire(), horloge: { t: DEBUT }, trace: [] };
}

export interface OptionsAppareil {
  /** Avance (ou retard) de l'horloge de l'appareil sur l'heure vraie. */
  readonly decalageMs?: number;
  readonly disponible?: boolean;
}

export function creerAppareil(banc: Banc, nom: string, options: OptionsAppareil = {}): Appareil {
  const stockage = stockageEnMemoire();
  let compteur = 0;
  const magasin = creerMagasin(creerDepot(stockage, () => `${nom}-${String(++compteur)}`));
  const reseau: Reseau = { coupe: false, couper: null, perdre: null, reecrire: null };
  const decalage = { ms: options.decalageMs ?? 0 };
  const transport: Transport = {
    async appeler(methode, chemin, opts = {}) {
      if (reseau.coupe || reseau.couper?.(methode, chemin) === true) return SANS_RESEAU;
      const entetes: Record<string, string> = {};
      for (const [k, v] of Object.entries(opts.entetes ?? {})) entetes[k.toLowerCase()] = v;
      if (opts.jeton !== undefined) entetes.authorization = `Bearer ${opts.jeton}`;
      const corps = opts.corps === undefined ? "" : JSON.stringify(opts.corps);
      const segments = chemin.replace(/^\/api\/synchro\//, "").split("/").filter((s) => s !== "");
      const rep = await traiter({ methode, segments, entete: (n) => entetes[n.toLowerCase()] ?? null, corps }, banc.coffre, banc.horloge.t);
      banc.trace.push({ appareil: nom, methode, chemin, entetes, corps, statut: rep.statut, reponse: JSON.stringify(rep.corps) });
      if (reseau.perdre?.(methode, chemin) === true) return SANS_RESEAU;
      const reponse: ReponseReseau = { statut: rep.statut, corps: rep.corps };
      return reseau.reecrire === null ? reponse : reseau.reecrire(methode, chemin, reponse);
    },
  };
  const moteur = creerMoteur({
    transport,
    stockage,
    magasin,
    maintenant: () => banc.horloge.t + decalage.ms,
    nomAppareil: nom,
    cle: CLE_ETAT,
    ...(options.disponible === undefined ? {} : { disponible: options.disponible }),
  });
  return { nom, moteur, magasin, stockage, reseau, decalage };
}

/** Ce que l'appareil a rangé de la synchronisation (pour regarder ce que contient le stockage, jamais pour l'écran). */
export const persiste = (a: Appareil): Persiste | null =>
  lirePersiste(a.stockage.lire(`${CLE_ETAT}:${a.magasin.etat().profilId}`));

export function cours(id: string, titre: string, jourIndex = 0): EvenementStocke {
  return {
    id,
    type: "cours",
    titre,
    repetition: "hebdomadaire",
    jourIndex,
    date: null,
    debutMinute: 8 * 60,
    finMinute: 10 * 60,
    depuis: null,
    jusquau: null,
    exceptions: [],
    source: "saisie",
    idOrigine: null,
  };
}

export const ajouter = (a: Appareil, e: EvenementStocke): void => {
  a.magasin.modifier((d) => ({ ...d, evenements: [...d.evenements, e] }));
};
export const supprimer = (a: Appareil, id: string): void => {
  a.magasin.modifier((d) => ({ ...d, evenements: d.evenements.filter((e) => e.id !== id) }));
};
export const renommer = (a: Appareil, id: string, titre: string): void => {
  a.magasin.modifier((d) => ({ ...d, evenements: d.evenements.map((e) => (e.id === id ? { ...e, titre } : e)) }));
};
export const titreDe = (a: Appareil, id: string): string | undefined => a.magasin.etat().donnees.evenements.find((e) => e.id === id)?.titre;
export const titres = (a: Appareil): string[] => a.magasin.etat().donnees.evenements.map((e) => `${e.id}:${e.titre}`).sort();

/** Fait le chemin complet d'une liaison, comme le feraient deux personnes : code, vérification, « Relier ». */
export async function relier(existant: Appareil, nouveau: Appareil): Promise<void> {
  const affichee = await existant.moteur.demarrerLiaison();
  if (!affichee.ok) throw new Error(`liaison impossible : ${affichee.raison}`);
  const rejointe = await nouveau.moteur.rejoindre(affichee.liaison.code);
  if (!rejointe.ok) throw new Error(`jonction impossible : ${rejointe.raison}`);
  for (let tour = 0; tour < 8; tour++) {
    const n = await rejointe.liaison.interroger();
    const e = await affichee.liaison.interroger();
    if ((n.phase !== "attente" && n.phase !== "verification") || (e.phase !== "attente" && e.phase !== "verification")) {
      throw new Error(`liaison interrompue : ${n.phase} / ${e.phase}`);
    }
    if (n.phase === "verification" && e.phase === "verification") {
      if (n.code !== e.code) throw new Error("les deux codes de vérification sont différents");
      if (!(await affichee.liaison.accepter())) throw new Error("acceptation refusée");
      const fin = await rejointe.liaison.interroger();
      if (fin.phase !== "terminee") throw new Error(`fin inattendue : ${fin.phase}`);
      return;
    }
  }
  throw new Error("la liaison n'a pas abouti");
}
