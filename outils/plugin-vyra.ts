/**
 * Plugin de construction propre à VYRA.
 *
 * Il fait quatre choses, en développement comme à la publication :
 *  1. génère le CSS du thème à partir de src/theme/theme.ts ;
 *  2. écrit l'en-tête commun des deux pages (titre, couleurs, polices, icône) ;
 *  3. met le HTML de la page publique dans index.html : elle est lisible sans JavaScript ;
 *  4. produit symbole.svg, favicon.svg et robots.txt.
 *
 * Aucun script ni style en ligne : la politique de sécurité (CSP) les refuse.
 */

import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname } from "node:path";

import type { Plugin } from "vite";

import { iconeSvg, symboleSvg } from "../src/marque/symbole.ts";
import { marque } from "../src/personnaliser.ts";
import { echapper, rendreSite } from "../src/site/rendre.ts";
import { fr } from "../src/textes/fr.ts";
import { genererCssTheme } from "../src/theme/css.ts";
import { couleurs } from "../src/theme/theme.ts";

export interface OptionsPluginVyra {
  /** Dossier de publication, avec barre finale : "/" ou "/VYRA/". */
  base: string;
  /** Contexte de publication donné par l'hébergeur (variable CONTEXT chez Netlify). */
  contexte: string | undefined;
}

type Page = "site" | "app";

interface FichierGenere {
  /** Chemin dans le dossier publié, sans barre au début. */
  nom: string;
  type: string;
  contenu: string;
}

function empreinte(contenu: string): string {
  return createHash("sha256").update(contenu).digest("hex").slice(0, 8);
}

function preparerFichiers(options: OptionsPluginVyra): FichierGenere[] {
  const css = genererCssTheme({ base: options.base });

  // Hors production (aperçu, branche), on demande aux moteurs de recherche de ne rien indexer.
  const horsProduction = options.contexte !== undefined && options.contexte !== "production";
  const robots = horsProduction ? "User-agent: *\nDisallow: /\n" : "User-agent: *\nAllow: /\n";

  return [
    { nom: `assets/theme-${empreinte(css)}.css`, type: "text/css; charset=utf-8", contenu: css },
    {
      nom: "symbole.svg",
      type: "image/svg+xml",
      contenu: symboleSvg({ forme: couleurs.marque.bleu, point: couleurs.marque.rouge }),
    },
    {
      nom: "favicon.svg",
      type: "image/svg+xml",
      contenu: iconeSvg({ fond: couleurs.marque.navy, forme: couleurs.marque.bleu, point: couleurs.marque.rouge }),
    },
    { nom: "robots.txt", type: "text/plain; charset=utf-8", contenu: robots },
  ];
}

function enTete(page: Page, options: OptionsPluginVyra, fichiers: FichierGenere[]): string {
  const { base } = options;
  const textes = page === "site" ? fr.site : fr.app;
  const css = fichiers.find((f) => f.nom.startsWith("assets/theme-"));
  if (css === undefined) throw new Error("Le CSS du thème n'a pas été généré.");

  const horsProduction = options.contexte !== undefined && options.contexte !== "production";
  const sansIndex = page === "app" || horsProduction;

  const lignes = [
    `<title>${echapper(textes.titreDocument)}</title>`,
    `<meta name="viewport" content="width=device-width, initial-scale=1" />`,
    `<meta name="color-scheme" content="dark light" />`,
    `<meta name="theme-color" content="${couleurs.sombre.fond}" media="(prefers-color-scheme: dark)" />`,
    `<meta name="theme-color" content="${couleurs.clair.fond}" media="(prefers-color-scheme: light)" />`,
    `<link rel="icon" href="${echapper(base)}favicon.svg" type="image/svg+xml" />`,
    `<link rel="preload" href="${echapper(base)}polices/space-grotesk-700.woff2" as="font" type="font/woff2" crossorigin />`,
    `<link rel="preload" href="${echapper(base)}polices/inter-variable.woff2" as="font" type="font/woff2" crossorigin />`,
    `<link rel="stylesheet" href="${echapper(base)}${css.nom}" />`,
  ];
  if (page === "site") {
    lignes.splice(1, 0, `<meta name="description" content="${echapper(fr.site.description)}" />`);
  }
  if (sansIndex) {
    lignes.push(`<meta name="robots" content="noindex, nofollow" />`);
  }
  return lignes.join("\n    ");
}

export function pluginVyra(options: OptionsPluginVyra): Plugin {
  let fichiers: FichierGenere[] = [];

  return {
    name: "vyra",

    configResolved() {
      fichiers = preparerFichiers(options);
    },

    configureServer(serveur) {
      // En développement : sert les fichiers générés, et renvoie /app/* vers l'application
      // (comme la redirection de netlify.toml en production).
      serveur.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = req.url ?? "/";
        const [chemin = "/", requete] = url.split("?");
        const sansBase = chemin.startsWith(options.base) ? `/${chemin.slice(options.base.length)}` : chemin;

        const fichier = fichiers.find((f) => `/${f.nom}` === sansBase);
        if (fichier !== undefined) {
          res.setHeader("Content-Type", fichier.type);
          res.setHeader("Cache-Control", "no-cache");
          res.end(fichier.contenu);
          return;
        }

        const estApp = sansBase === "/app" || sansBase.startsWith("/app/");
        if (estApp && extname(sansBase) === "") {
          req.url = `${options.base}app/index.html${requete === undefined ? "" : `?${requete}`}`;
        }
        next();
      });
    },

    generateBundle() {
      for (const f of fichiers) {
        this.emitFile({ type: "asset", fileName: f.nom, source: f.contenu });
      }
    },

    transformIndexHtml: {
      order: "post",
      handler(html, contexte) {
        const page: Page = contexte.filename.replaceAll("\\", "/").endsWith("/app/index.html") ? "app" : "site";
        return html
          .replace(/<html lang="[^"]*"/, () => `<html lang="${echapper(marque.langue)}"`)
          .replace("<!--vyra:tete-->", () => enTete(page, options, fichiers))
          .replace("<!--vyra:site-->", () => (page === "site" ? rendreSite({ base: options.base }) : ""))
          .replace("<!--vyra:sans-js-->", () => `<p>${echapper(fr.commun.sansJavaScript)}</p>`);
      },
    },
  };
}
