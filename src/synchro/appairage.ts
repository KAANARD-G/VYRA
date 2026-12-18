/**
 * Relier un appareil, des deux côtés (docs/SYNCHRO.md, « Liaison »).
 *
 * L'appareil déjà relié (E) affiche un code à usage unique. Le nouvel appareil (N) s'engage sur sa clé avant
 * de voir celle de E, puis les deux calculent le même code à 6 chiffres. E ne transmet le secret, chiffré
 * pour N seulement, qu'une fois que la personne a dit « Relier ». Ni le code affiché ni le serveur ne
 * contiennent jamais le secret.
 */

import { concatener, depuisBase64, octetsEgaux, versBase64, versOctets, type Octets } from "./codage.ts";
import { ecrireCodeLiaison, lireCodeLiaison, nouveauCodeLiaison } from "./code-liaison.ts";
import { SYNCHRO } from "./config.ts";
import {
  chiffrer,
  cleDEchange,
  clePubliqueValide,
  codeDeVerification,
  dechiffrer,
  deriverCles,
  empreinteDuJeton,
  engagement,
  nouvellePaire,
  octetsAleatoires,
} from "./crypto.ts";
import { lireCodeDeSecours } from "./secours.ts";
import type { OptionsAppel, ReponseReseau } from "./transport.ts";
import type {
  LiaisonAffichee,
  LiaisonRejointe,
  RaisonDeLiaison,
  ResultatLiaisonAffichee,
  ResultatRejoindre,
  ResultatSecours,
  VueLiaison,
} from "./synchro.ts";

const TAILLE_NONCE = 16;

export interface ContexteAppairage {
  readonly appel: (methode: string, segments: readonly string[], options?: OptionsAppel) => Promise<ReponseReseau>;
  readonly maintenant: () => number;
  readonly disponible: () => boolean;
  /** Relie cet appareil s'il ne l'est pas (crée la copie en ligne). */
  readonly assurerLie: () => Promise<"ok" | RaisonDeLiaison>;
  readonly secret: () => Octets | null;
  readonly etatDeLiaison: () => "non" | "oui" | "retire";
  /** Range le secret et l'identité de l'appareil. Renvoie faux si le stockage refuse. */
  readonly adopter: (secret: Octets) => Promise<boolean>;
  readonly synchroniser: () => Promise<void>;
}

const contexteLiaison = (idLiaison: string): Octets => versOctets(`vyra/v1/liaison|${idLiaison}`);

const chaine = (v: unknown): string | null => (typeof v === "string" ? v : null);

/** Ce que veut dire une réponse d'erreur pour la personne qui regarde l'écran. */
function phaseDErreur(r: ReponseReseau): VueLiaison | null {
  if (r.statut >= 200 && r.statut < 300) return null;
  if (r.statut === 410) return { phase: r.corps?.erreur === "detruite" ? "detruite" : "expiree" };
  if (r.statut === 404) return { phase: "expiree" };
  if (r.statut === 403) return { phase: "alerte" };
  return { phase: "reseau" };
}

function raisonDeRejoindre(r: ReponseReseau): RaisonDeLiaison {
  if (r.statut === 0 || r.statut === 429 || r.statut >= 500) return r.statut === 503 ? "desactive" : "reseau";
  if (r.statut === 409) return "deja-utilise";
  if (r.statut === 410 || r.statut === 404) return "expiree";
  return "refuse";
}

export function creerAppairage(ctx: ContexteAppairage): {
  readonly demarrerLiaison: () => Promise<ResultatLiaisonAffichee>;
  readonly rejoindre: (texte: string) => Promise<ResultatRejoindre>;
  readonly restaurerDepuisSecours: (texte: string) => Promise<ResultatSecours>;
} {
  // ---------- côté appareil déjà relié ----------

  async function demarrerLiaison(): Promise<ResultatLiaisonAffichee> {
    if (!ctx.disponible()) return { ok: false, raison: "desactive" };
    const lie = await ctx.assurerLie();
    if (lie !== "ok") return { ok: false, raison: lie };
    const secret = ctx.secret();
    if (secret === null) return { ok: false, raison: "reseau" };

    const code = nouveauCodeLiaison();
    const proprietaire = versBase64(octetsAleatoires(32));
    const cree = await ctx.appel("POST", ["liaison"], {
      corps: {
        idLiaison: code.idLiaison,
        empreinteJeton: await empreinteDuJeton(code.jetonLiaison),
        empreinteProprietaire: await empreinteDuJeton(proprietaire),
      },
    });
    if (cree.statut !== 201) return { ok: false, raison: cree.statut === 503 ? "desactive" : "reseau" };

    const entetes = { "x-liaison-proprietaire": proprietaire };
    const paire = await nouvellePaire();
    let cleEEnvoyee = false;
    let verifie: { readonly code: string; readonly cleN: Octets } | null = null;

    const interroger = async (): Promise<VueLiaison> => {
      const r = await ctx.appel("GET", ["liaison", code.idLiaison], { entetes });
      const erreur = phaseDErreur(r);
      if (erreur !== null) return erreur;
      switch (r.corps?.etat) {
        case "rejointe": {
          if (!cleEEnvoyee) {
            const envoi = await ctx.appel("PUT", ["liaison", code.idLiaison, "cle-e"], {
              entetes,
              corps: { cleE: versBase64(paire.publique) },
            });
            if (envoi.statut !== 200) return phaseDErreur(envoi) ?? { phase: "reseau" };
            cleEEnvoyee = true;
          }
          return { phase: "attente" };
        }
        case "revelee": {
          if (verifie === null) {
            const cleN = depuisBase64(chaine(r.corps.cleN) ?? "");
            const nonce = depuisBase64(chaine(r.corps.nonce) ?? "");
            const annonce = depuisBase64(chaine(r.corps.engagement) ?? "");
            // La clé révélée doit être celle sur laquelle l'autre appareil s'était engagé : sinon on abandonne.
            const honnete =
              cleN !== null &&
              nonce !== null &&
              annonce !== null &&
              nonce.length === TAILLE_NONCE &&
              (await clePubliqueValide(cleN)) &&
              octetsEgaux(await engagement(cleN, nonce, code.idLiaison), annonce);
            if (!honnete) {
              await ctx.appel("POST", ["liaison", code.idLiaison, "decision"], { entetes, corps: { accepter: false } });
              return { phase: "alerte" };
            }
            verifie = { code: await codeDeVerification(paire.publique, cleN, nonce, code.idLiaison), cleN };
          }
          return { phase: "verification", code: verifie.code };
        }
        case "acceptee":
          return { phase: "terminee" };
        case "refusee":
          return { phase: "refusee" };
        default:
          return { phase: "attente" };
      }
    };

    const accepter = async (): Promise<boolean> => {
      const courant = ctx.secret();
      if (verifie === null || courant === null) return false;
      const cle = await cleDEchange(paire.privee, verifie.cleN, code.idLiaison);
      const enveloppe = await chiffrer(cle, courant, contexteLiaison(code.idLiaison));
      const r = await ctx.appel("POST", ["liaison", code.idLiaison, "decision"], {
        entetes,
        corps: { accepter: true, enveloppe: versBase64(enveloppe) },
      });
      return r.statut === 200;
    };

    const refuser = async (): Promise<void> => {
      await ctx.appel("POST", ["liaison", code.idLiaison, "decision"], { entetes, corps: { accepter: false } });
    };

    const annuler = async (): Promise<void> => {
      await ctx.appel("DELETE", ["liaison", code.idLiaison], { entetes });
    };

    const liaison: LiaisonAffichee = {
      code: await ecrireCodeLiaison(code),
      expireLe: ctx.maintenant() + SYNCHRO.dureeLiaisonMs,
      interroger,
      accepter,
      refuser,
      annuler,
    };
    return { ok: true, liaison };
  }

  // ---------- côté nouvel appareil ----------

  async function rejoindre(texte: string): Promise<ResultatRejoindre> {
    if (!ctx.disponible()) return { ok: false, raison: "desactive" };
    const lie = ctx.etatDeLiaison();
    if (lie !== "non") return { ok: false, raison: lie === "oui" ? "deja-relie" : "retire" };
    const code = await lireCodeLiaison(texte);
    if (code === null) return { ok: false, raison: "code-invalide" };

    const paire = await nouvellePaire();
    const nonce = octetsAleatoires(TAILLE_NONCE);
    const entetes = { "x-liaison-jeton": code.jetonLiaison };
    const r = await ctx.appel("POST", ["liaison", code.idLiaison, "rejoindre"], {
      entetes,
      corps: { engagement: versBase64(await engagement(paire.publique, nonce, code.idLiaison)) },
    });
    if (r.statut !== 200) return { ok: false, raison: raisonDeRejoindre(r) };

    let cleE: Octets | null = null;
    let revele = false;
    let codeAffiche: string | null = null;
    let termine = false;
    let annule = false;

    const interroger = async (): Promise<VueLiaison> => {
      if (termine) return { phase: "terminee" };
      if (annule) return { phase: "expiree" };
      const etat = await ctx.appel("GET", ["liaison", code.idLiaison, "etat"], { entetes });
      const erreur = phaseDErreur(etat);
      if (erreur !== null) return erreur;
      const corps = etat.corps;
      if (corps?.etat === "refusee") return { phase: "refusee" };

      if (cleE === null) {
        // Tant que l'autre appareil n'a rien envoyé, il n'y a pas de clé : ce n'est pas une anomalie.
        const brute = chaine(corps?.cleE);
        const recue = brute === null || brute === "" ? null : depuisBase64(brute);
        if (brute !== null && brute !== "" && recue === null) return { phase: "alerte" };
        if (recue !== null) {
          if (!(await clePubliqueValide(recue))) return { phase: "alerte" };
          cleE = recue;
        }
      }

      if (corps?.etat === "acceptee") {
        const enveloppe = depuisBase64(chaine(corps.enveloppe) ?? "");
        if (cleE === null || enveloppe === null) return { phase: "alerte" };
        const cle = await cleDEchange(paire.privee, cleE, code.idLiaison);
        const secret = await dechiffrer(cle, enveloppe, contexteLiaison(code.idLiaison));
        if (secret?.length !== SYNCHRO.octetsSecret) return { phase: "alerte" };
        if (!(await ctx.adopter(concatener(secret)))) return { phase: "alerte" };
        termine = true;
        await ctx.synchroniser();
        return { phase: "terminee" };
      }

      if (cleE !== null && !revele) {
        const envoi = await ctx.appel("POST", ["liaison", code.idLiaison, "revelation"], {
          entetes,
          corps: { cleN: versBase64(paire.publique), nonce: versBase64(nonce) },
        });
        if (envoi.statut !== 200) return phaseDErreur(envoi) ?? { phase: "reseau" };
        revele = true;
        codeAffiche = await codeDeVerification(cleE, paire.publique, nonce, code.idLiaison);
      }
      return codeAffiche === null ? { phase: "attente" } : { phase: "verification", code: codeAffiche };
    };

    const liaison: LiaisonRejointe = {
      interroger,
      annuler: () => {
        annule = true;
      },
    };
    return { ok: true, liaison };
  }

  // ---------- code de secours ----------

  async function restaurerDepuisSecours(texte: string): Promise<ResultatSecours> {
    if (!ctx.disponible()) return "desactive";
    const lie = ctx.etatDeLiaison();
    if (lie !== "non") return lie === "oui" ? "deja-relie" : "retire";
    const secret = await lireCodeDeSecours(texte);
    if (secret === null) return "code-invalide";
    const cles = await deriverCles(secret);
    const r = await ctx.appel("GET", ["compte", cles.idCompte, "appareils"], { jeton: cles.jeton });
    if (r.statut === 0 || r.statut === 429 || r.statut >= 500) return r.statut === 503 ? "desactive" : "reseau";
    // Compte supprimé, gelé (un appareil a été retiré depuis) ou code d'un autre compte : le code ne sert plus.
    if (r.statut !== 200) return "introuvable";
    if (!(await ctx.adopter(secret))) return "reseau";
    await ctx.synchroniser();
    return "ok";
  }

  return { demarrerLiaison, rejoindre, restaurerDepuisSecours };
}

