/**
 * Le moteur de synchronisation d'un appareil (docs/SYNCHRO.md) : un tour lit les copies des autres appareils,
 * fusionne élément par élément, met le profil à jour, puis écrit la copie de cet appareil. Il ne touche ni au
 * navigateur ni au réseau directement : tout passe par `Transport`, `Stockage` et `Magasin`.
 *
 * Un tour ne lève jamais d'erreur : il note la raison de l'échec, que l'écran affiche, et le suivant reprend.
 */

import type { Magasin } from "../donnees/magasin.ts";
import type { Stockage } from "../plateforme/stockage.ts";
import { creerAppairage } from "./appairage.ts";
import { concatener, depuisBase64, jsonCanonique, versBase64, versOctets, type Octets } from "./codage.ts";
import { SYNCHRO } from "./config.ts";
import { chiffrerCopie, dechiffrerCopie } from "./copie.ts";
import {
  chiffrer,
  cleDEchange,
  dechiffrer,
  deriverCles,
  empreinteDuJeton,
  nouvellePaire,
  nouveauSecret,
  octetsAleatoires,
  paireDepuisJwk,
  type ClesDuCompte,
} from "./crypto.ts";
import { changementsLocaux, enCarte, enTableau, fusionner, integrer, type Element } from "./elements.ts";
import { lirePersiste, type AppareilConnu, type Persiste } from "./etat-local.ts";
import { ecrireCodeDeSecours } from "./secours.ts";
import type { AppareilRelie, EtatSynchro, RaisonDeLiaison, RaisonErreur, Synchro } from "./synchro.ts";
import { SANS_RESEAU, type OptionsAppel, type ReponseReseau, type Transport } from "./transport.ts";

export interface DepsMoteur {
  readonly transport: Transport;
  readonly stockage: Stockage;
  readonly magasin: Magasin;
  readonly maintenant: () => number;
  /** Le nom que verront les autres appareils, par exemple « iPhone » ou « Ordinateur ». */
  readonly nomAppareil: string;
  /** Début de la clé de stockage ; le profil s'y ajoute. */
  readonly cle: string;
  /** Faux quand la fonction est coupée par la configuration. */
  readonly disponible?: boolean;
  readonly ordinateurPartage?: boolean;
  /** Un seul tour à la fois, même avec plusieurs onglets ouverts (`navigator.locks` dans le navigateur). */
  readonly verrou?: <T>(travail: () => Promise<T>) => Promise<T>;
}

const BASE = "/api/synchro";
const NOM_MAX = 60;

const objet = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** Ce que dit un statut du serveur : `null` si tout va bien, sinon la raison à montrer. */
function raisonDe(r: ReponseReseau): RaisonErreur | null {
  const s = r.statut;
  if (s >= 200 && s < 300) return null;
  if (s === 503) return "desactive";
  if (s === 0 || s === 429 || s >= 500) return "reseau";
  if (s === 413) return "trop-gros";
  // Un 404 sans la réponse du serveur (page absente, fonction non publiée) n'est pas « supprimé ».
  if (s === 404) return r.corps?.erreur === "introuvable" ? "supprime" : "reseau";
  return "refuse";
}

function lireListe(corps: ReponseReseau["corps"]): { readonly id: string; readonly version: string }[] | null {
  const liste = corps?.appareils;
  if (!Array.isArray(liste)) return null;
  const sortie: { id: string; version: string }[] = [];
  for (const brut of liste as unknown[]) {
    const o = objet(brut);
    if (typeof o?.id !== "string" || typeof o.version !== "string") return null;
    sortie.push({ id: o.id, version: o.version });
  }
  return sortie;
}

const idAleatoire = (): string => versBase64(octetsAleatoires(12));

/** Enveloppe pour un appareil qui reste : l'identifiant de l'expéditeur, puis le secret chiffré pour lui. */
const contexteRotation = (ancien: string, expediteur: string, destinataire: string): Octets =>
  versOctets(`vyra/v1/rotation|${ancien}|${expediteur}|${destinataire}`);

export function creerMoteur(deps: DepsMoteur): Synchro {
  const { transport, stockage, magasin } = deps;
  const verrou = deps.verrou ?? (<T>(travail: () => Promise<T>): Promise<T> => travail());
  const rappels = new Set<() => void>();
  let enCours = false;
  let erreur: RaisonErreur | null = null;

  const appel = (methode: string, segments: readonly string[], options?: OptionsAppel): Promise<ReponseReseau> =>
    transport.appeler(methode, `${BASE}/${segments.join("/")}`, options).catch(() => SANS_RESEAU);

  // ---------- ce qui est rangé ----------

  const cleStockage = (profilId: string): string => `${deps.cle}:${profilId}`;
  const lire = (): Persiste | null => lirePersiste(stockage.lire(cleStockage(magasin.etat().profilId)));
  const ecrire = (p: Persiste): boolean => {
    const ok = stockage.ecrire(cleStockage(magasin.etat().profilId), JSON.stringify(p));
    notifier();
    return ok;
  };
  const effacer = (): void => {
    stockage.supprimer(cleStockage(magasin.etat().profilId));
    erreur = null;
    notifier();
  };

  // ---------- l'état montré à l'écran ----------

  function calculer(): EtatSynchro {
    if (deps.disponible === false) return { statut: "non-disponible" };
    const p = lire();
    if (p === null) return { statut: "non-relie" };
    if (p.retire) return { statut: "retire" };
    const autres: AppareilRelie[] = Object.entries(p.appareils).map(([id, a]) => ({
      id,
      nom: a.nom,
      ajouteLe: a.ajouteLe,
      cetAppareil: false,
      nouveau: a.nouveau,
    }));
    const moi: AppareilRelie = { id: p.idAppareil, nom: p.nom, ajouteLe: p.ajouteLe, cetAppareil: true, nouveau: false };
    return {
      statut: "relie",
      appareils: [moi, ...autres].sort((a, b) => a.ajouteLe - b.ajouteLe || (a.id < b.id ? -1 : 1)),
      derniereMiseAJour: p.derniereMiseAJour,
      enCours,
      erreur,
      ordinateurPartage: deps.ordinateurPartage === true,
    };
  }

  let instantane: EtatSynchro = calculer();
  function notifier(): void {
    instantane = calculer();
    for (const rappel of rappels) rappel();
  }

  /**
   * Une modification reçoit son horodatage au moment où la personne la fait, pas au moment de la synchronisation :
   * sans cela, un appareil resté hors ligne des heures perdrait contre un autre qui s'est mis à jour avant lui.
   * Calcul local, sans réseau ; la copie en ligne est réécrite au prochain tour.
   */
  let integration = false;
  function noterChangements(): void {
    if (integration || deps.disponible === false) return;
    const p = lire();
    if (p === null || p.retire) return;
    const maintenant = deps.maintenant();
    const connus = enCarte(p.elements);
    const locaux = changementsLocaux(magasin.etat().donnees, connus, p.idAppareil, { dernier: p.horloge }, maintenant);
    if (locaux.elements.length === 0) return;
    const fusion = fusionner(connus, [locaux.elements], maintenant);
    stockage.ecrire(
      cleStockage(magasin.etat().profilId),
      JSON.stringify({ ...p, elements: enTableau(fusion), horloge: locaux.horloge.dernier, copieAJour: false }),
    );
  }

  /** Un profil supprimé emporte avec lui son secret : rien ne reste rangé pour un profil qui n'existe plus. */
  let profilsVus = magasin.etat().profils;
  function oublierProfilsSupprimes(): void {
    const profils = magasin.etat().profils;
    if (profils === profilsVus) return;
    profilsVus = profils;
    const vivantes = new Set(profils.map((x) => cleStockage(x.id)));
    for (const cle of stockage.cles(`${deps.cle}:`)) if (!vivantes.has(cle)) stockage.supprimer(cle);
  }

  let profilVu = magasin.etat().profilId;
  magasin.abonner(() => {
    const id = magasin.etat().profilId;
    if (id !== profilVu) {
      profilVu = id;
      erreur = null;
      notifier();
    }
    oublierProfilsSupprimes();
    noterChangements();
  });

  // ---------- une seule chose à la fois ----------

  let file: Promise<unknown> = Promise.resolve();
  function enFile<T>(travail: () => Promise<T>): Promise<T> {
    const suite = file.then(
      () => verrou(travail),
      () => verrou(travail),
    );
    file = suite.catch(() => undefined);
    return suite;
  }

  // ---------- un tour ----------

  async function ecrireMaCopie(p: Persiste, cles: ClesDuCompte, elements: readonly Element[]): Promise<RaisonErreur | null> {
    const chiffre = await chiffrerCopie(cles.cleChiffrement, cles.idCompte, {
      version: SYNCHRO.versionCopie,
      fiche: { id: p.idAppareil, nom: p.nom, ajouteLe: p.ajouteLe, clePublique: p.clePublique },
      elements,
    });
    if (chiffre === null) return "trop-gros";
    const r = await appel("PUT", ["compte", cles.idCompte, "appareils", p.idAppareil], {
      jeton: cles.jeton,
      corps: { donnees: versBase64(chiffre) },
    });
    return raisonDe(r);
  }

  /** Supprime les comptes gelés dont tous les appareils sont passés au nouveau secret. */
  async function nettoyerAnciens(jeton: string): Promise<void> {
    const p = lire();
    if (p === null || p.anciens.length === 0) return;
    const restants: string[] = [];
    for (const ancien of p.anciens) {
      const liste = await appel("GET", ["compte", ancien, "enveloppes"], { jeton });
      if (liste.statut === 0 || liste.statut >= 500) {
        restants.push(ancien);
        continue;
      }
      // Compte déjà disparu ou refusé : rien de plus à faire.
      if (liste.statut !== 200) continue;
      const enAttente = liste.corps?.enveloppes;
      if (Array.isArray(enAttente) && enAttente.length > 0) {
        restants.push(ancien);
        continue;
      }
      const suppression = await appel("DELETE", ["compte", ancien], { jeton });
      if (suppression.statut === 0 || suppression.statut >= 500) restants.push(ancien);
    }
    const actuel = lire();
    if (actuel !== null && restants.length !== actuel.anciens.length) ecrire({ ...actuel, anciens: restants });
  }

  /** Un autre appareil a changé le secret : on lit l'enveloppe qui nous est destinée, ou on constate qu'on a été retiré. */
  async function suivreRotation(p: Persiste, ancien: ClesDuCompte, profondeur: number): Promise<RaisonErreur | null> {
    const r = await appel("GET", ["compte", ancien.idCompte, "enveloppes", p.idAppareil], { jeton: ancien.jeton });
    if (r.statut === 404 && r.corps?.erreur === "introuvable") {
      // Les enveloppes sont écrites avant le gel : sans enveloppe, cet appareil n'a pas été gardé.
      ecrire({ ...p, retire: true });
      return null;
    }
    const raison = raisonDe(r);
    if (raison !== null) return raison;
    const brut = depuisBase64(typeof r.corps?.donnees === "string" ? r.corps.donnees : "");
    const longueur = brut?.[0];
    if (brut === null || longueur === undefined || brut.length < 1 + longueur) return "illisible";
    const expediteur = new TextDecoder().decode(brut.subarray(1, 1 + longueur));
    const connu = p.appareils[expediteur];
    const publique = connu === undefined ? null : depuisBase64(connu.clePublique);
    const paire = await paireDepuisJwk(p.jwk);
    // Une enveloppe d'un appareil que l'on ne connaît pas n'est pas crue.
    if (publique === null || paire === null) return "refuse";
    const cle = await cleDEchange(paire.privee, publique, `${ancien.idCompte}|${p.idAppareil}`);
    const secret = await dechiffrer(cle, brut.subarray(1 + longueur), contexteRotation(ancien.idCompte, expediteur, p.idAppareil));
    if (secret?.length !== SYNCHRO.octetsSecret) return "illisible";

    const neuf = await deriverCles(secret);
    ecrire({ ...p, secret: versBase64(secret), versions: {}, copieAJour: false });
    // Prévenir l'appareil qui a fait le changement que cette enveloppe a été lue, pour qu'il supprime l'ancien compte.
    await appel("DELETE", ["compte", ancien.idCompte, "enveloppes", p.idAppareil], { jeton: neuf.jeton });
    return profondeur === 0 ? tour(1) : "reseau";
  }

  async function tour(profondeur = 0): Promise<RaisonErreur | null> {
    const profilId = magasin.etat().profilId;
    const p = lire();
    if (p === null || p.retire || deps.disponible === false) return null;
    const secret = depuisBase64(p.secret);
    if (secret?.length !== SYNCHRO.octetsSecret) return "illisible";
    const cles = await deriverCles(secret);
    const maintenant = deps.maintenant();

    const liste = await appel("GET", ["compte", cles.idCompte, "appareils"], { jeton: cles.jeton });
    if (liste.statut === 423) return suivreRotation(p, cles, profondeur);
    const echec = raisonDe(liste);
    if (echec !== null) return echec;
    const presents = lireListe(liste.corps);
    if (presents === null) return "illisible";

    // Les copies des autres appareils qui ont changé depuis la dernière lecture.
    const copies: (readonly Element[])[] = [];
    const versions: Record<string, string> = {};
    const appareils: Record<string, AppareilConnu> = {};
    const premier = p.derniereMiseAJour === null;
    let illisible = false;
    for (const a of presents) {
      if (a.id === p.idAppareil) continue;
      const connu = p.appareils[a.id];
      const version = p.versions[a.id];
      if (connu !== undefined && version === a.version) {
        versions[a.id] = version;
        appareils[a.id] = connu;
        continue;
      }
      const r = await appel("GET", ["compte", cles.idCompte, "appareils", a.id], { jeton: cles.jeton });
      // Supprimée entre la liste et la lecture : le prochain tour verra la liste à jour.
      if (r.statut === 404) continue;
      const raison = raisonDe(r);
      if (raison !== null) return raison;
      const donnees = depuisBase64(typeof r.corps?.donnees === "string" ? r.corps.donnees : "");
      const copie = donnees === null ? null : await dechiffrerCopie(cles.cleChiffrement, cles.idCompte, a.id, donnees);
      if (copie === null) {
        illisible = true;
        continue;
      }
      copies.push(copie.elements);
      versions[a.id] = typeof r.corps?.version === "string" ? r.corps.version : a.version;
      appareils[a.id] = {
        nom: copie.fiche.nom,
        ajouteLe: copie.fiche.ajouteLe,
        clePublique: copie.fiche.clePublique,
        nouveau: connu?.nouveau ?? !premier,
      };
    }

    // Le profil le plus récent, lu juste avant la fusion : une modification faite pendant l'attente du réseau est gardée.
    if (magasin.etat().profilId !== profilId) return null;
    // Ce qui est rangé, relu juste avant de fusionner : les modifications notées pendant l'attente y sont déjà.
    const frais = lire();
    if (frais?.idAppareil !== p.idAppareil || frais.secret !== p.secret || frais.retire) return null;
    const donnees = magasin.etat().donnees;
    const resultat = integrer(
      { appareil: frais.idAppareil, elements: enCarte(frais.elements), horloge: { dernier: frais.horloge } },
      donnees,
      copies,
      deps.maintenant(),
    );
    if (!resultat.ok) return "illisible";
    if (jsonCanonique(resultat.donnees) !== jsonCanonique(donnees)) {
      integration = true;
      try {
        magasin.modifier(() => resultat.donnees);
      } finally {
        integration = false;
      }
    }

    const elements = enTableau(resultat.etat.elements);
    const aMaCopie = presents.some((a) => a.id === p.idAppareil);
    const aEcrire = resultat.aEcrire || !frais.copieAJour || !aMaCopie;
    // On range d'abord : si le réseau tombe pendant l'envoi, l'envoi reste à faire au prochain tour.
    const rangee: Persiste = {
      ...frais,
      elements,
      horloge: resultat.etat.horloge.dernier,
      versions,
      appareils,
      copieAJour: !aEcrire,
    };
    ecrire(rangee);

    if (aEcrire) {
      const raison = await ecrireMaCopie(rangee, cles, elements);
      if (raison !== null) return raison;
    }
    const apres = lire();
    if (apres?.idAppareil !== p.idAppareil || apres.secret !== rangee.secret) return null;
    ecrire({ ...apres, copieAJour: true, derniereMiseAJour: maintenant });
    await nettoyerAnciens(cles.jeton);
    return illisible ? "illisible" : null;
  }

  async function tourComplet(): Promise<void> {
    enCours = true;
    notifier();
    try {
      erreur = await tour();
    } catch {
      erreur = "reseau";
    }
    enCours = false;
    notifier();
  }

  let tourEnAttente: Promise<void> | null = null;
  function synchroniser(): Promise<void> {
    if (instantane.statut !== "relie") return Promise.resolve();
    // Un tour déjà demandé et pas encore commencé lira le profil le plus récent : inutile d'en demander un autre.
    if (tourEnAttente !== null) return tourEnAttente;
    const suite = enFile(async () => {
      tourEnAttente = null;
      await tourComplet();
    });
    tourEnAttente = suite;
    return suite;
  }

  // ---------- relier, retirer, arrêter ----------

  async function adopter(secret: Octets): Promise<boolean> {
    const paire = await nouvellePaire(true);
    if (paire.jwkPrive === undefined) return false;
    const p: Persiste = {
      version: 1,
      secret: versBase64(secret),
      idAppareil: idAleatoire(),
      nom: deps.nomAppareil.slice(0, NOM_MAX) || "Appareil",
      ajouteLe: Math.trunc(deps.maintenant()),
      jwk: paire.jwkPrive,
      clePublique: versBase64(paire.publique),
      elements: [],
      horloge: 0,
      derniereMiseAJour: null,
      copieAJour: false,
      versions: {},
      appareils: {},
      anciens: [],
      retire: false,
    };
    erreur = null;
    return ecrire(p);
  }

  async function assurerLie(): Promise<"ok" | RaisonDeLiaison> {
    const p = lire();
    if (p !== null) return p.retire ? "retire" : "ok";
    const secret = nouveauSecret();
    const cles = await deriverCles(secret);
    const r = await appel("PUT", ["compte", cles.idCompte], { jeton: cles.jeton });
    if (r.statut !== 201) return r.statut === 503 ? "desactive" : r.statut === 0 || r.statut >= 500 ? "reseau" : "refuse";
    if (!(await adopter(secret))) return "refuse";
    await synchroniser();
    return "ok";
  }

  const appairage = creerAppairage({
    appel,
    maintenant: deps.maintenant,
    disponible: () => deps.disponible !== false,
    assurerLie,
    secret: () => {
      const p = lire();
      return p === null ? null : depuisBase64(p.secret);
    },
    etatDeLiaison: () => {
      const p = lire();
      return p === null ? "non" : p.retire ? "retire" : "oui";
    },
    adopter,
    synchroniser,
  });

  /** Nouveau secret, nouveau compte : l'appareil retiré ne peut plus ni lire ni écrire, et il apprend qu'il a été retiré. */
  async function rotation(cible: string): Promise<boolean> {
    const echec = await tour();
    if (echec !== null) {
      erreur = echec;
      return false;
    }
    const p = lire();
    if (p === null || p.retire || cible === p.idAppareil || !(cible in p.appareils)) return false;
    const ancienSecret = depuisBase64(p.secret);
    const paire = await paireDepuisJwk(p.jwk);
    if (ancienSecret === null || paire === null) return false;
    const ancien = await deriverCles(ancienSecret);
    const nouveauS = nouveauSecret();
    const neuf = await deriverCles(nouveauS);

    const cree = await appel("PUT", ["compte", neuf.idCompte], { jeton: neuf.jeton });
    if (cree.statut !== 201) {
      erreur = raisonDe(cree) ?? "refuse";
      return false;
    }
    const abandonner = async (raison: RaisonErreur): Promise<boolean> => {
      erreur = raison;
      await appel("DELETE", ["compte", neuf.idCompte], { jeton: neuf.jeton });
      return false;
    };
    const ecriture = await ecrireMaCopie(p, neuf, p.elements);
    if (ecriture !== null) return abandonner(ecriture);

    const restants = Object.entries(p.appareils).filter(([id]) => id !== cible);
    const enveloppes: Record<string, string> = {};
    for (const [id, a] of restants) {
      const publique = depuisBase64(a.clePublique);
      if (publique === null) return abandonner("illisible");
      const cle = await cleDEchange(paire.privee, publique, `${ancien.idCompte}|${id}`);
      const chiffre = await chiffrer(cle, nouveauS, contexteRotation(ancien.idCompte, p.idAppareil, id));
      const expediteur = versOctets(p.idAppareil);
      enveloppes[id] = versBase64(concatener(new Uint8Array([expediteur.length]), expediteur, chiffre));
    }
    const gel = await appel("POST", ["compte", ancien.idCompte, "geler"], {
      jeton: ancien.jeton,
      corps: { successeur: await empreinteDuJeton(neuf.jeton), enveloppes },
    });
    if (gel.statut !== 200) return abandonner(raisonDe(gel) ?? "refuse");

    ecrire({
      ...p,
      secret: versBase64(nouveauS),
      versions: {},
      copieAJour: true,
      appareils: Object.fromEntries(restants),
      anciens: [...p.anciens, ancien.idCompte],
    });
    erreur = null;
    await nettoyerAnciens(neuf.jeton);
    return true;
  }

  async function retirer(idAppareil: string): Promise<boolean> {
    return enFile(async () => {
      enCours = true;
      notifier();
      let ok = false;
      try {
        ok = await rotation(idAppareil);
      } catch {
        erreur = "reseau";
      }
      enCours = false;
      notifier();
      return ok;
    });
  }

  async function arreter(): Promise<void> {
    await enFile(async () => {
      const p = lire();
      if (p === null) return;
      const secret = depuisBase64(p.secret);
      if (!p.retire && secret !== null) {
        const cles = await deriverCles(secret);
        // Sa propre copie seulement : les autres appareils gardent leurs données et la leur.
        await appel("DELETE", ["compte", cles.idCompte, "appareils", p.idAppareil], { jeton: cles.jeton });
      }
      effacer();
    });
  }

  async function supprimerLaCopie(): Promise<boolean> {
    return enFile(async () => {
      const p = lire();
      if (p === null) return true;
      const secret = depuisBase64(p.secret);
      if (p.retire || secret === null) {
        effacer();
        return true;
      }
      const cles = await deriverCles(secret);
      const r = await appel("DELETE", ["compte", cles.idCompte], { jeton: cles.jeton });
      // Déjà supprimée : le résultat voulu est atteint.
      const fait = r.statut === 200 || (r.statut === 404 && r.corps?.erreur === "introuvable");
      if (!fait) {
        erreur = raisonDe(r) ?? "refuse";
        notifier();
        return false;
      }
      for (const ancien of p.anciens) await appel("DELETE", ["compte", ancien], { jeton: cles.jeton });
      effacer();
      return true;
    });
  }

  async function codeDeSecours(): Promise<string | null> {
    const p = lire();
    const secret = p === null || p.retire ? null : depuisBase64(p.secret);
    return secret === null ? null : ecrireCodeDeSecours(secret);
  }

  function marquerVus(): void {
    const p = lire();
    if (p === null || !Object.values(p.appareils).some((a) => a.nouveau)) return;
    ecrire({ ...p, appareils: Object.fromEntries(Object.entries(p.appareils).map(([id, a]) => [id, { ...a, nouveau: false }])) });
  }

  return {
    etat: () => instantane,
    abonner: (rappel) => {
      rappels.add(rappel);
      return () => {
        rappels.delete(rappel);
      };
    },
    synchroniser,
    demarrerLiaison: appairage.demarrerLiaison,
    rejoindre: appairage.rejoindre,
    codeDeSecours,
    restaurerDepuisSecours: appairage.restaurerDepuisSecours,
    retirer,
    marquerVus,
    arreter,
    supprimerLaCopie,
  };
}
