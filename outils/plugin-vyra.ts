/**
 * Plugin de construction propre à VYRA.
 *
 * Il fait cinq choses (la cinquième seulement à la publication) :
 *  1. génère le CSS du thème à partir de src/theme/theme.ts ;
 *  2. écrit l'en-tête commun des deux pages (titre, couleurs, polices, icône) ;
 *  3. met le HTML de la page publique dans index.html : elle est lisible sans JavaScript ;
 *  4. produit symbole.svg, favicon.svg, robots.txt et manifest.webmanifest (installation sur téléphone) ;
 *  5. écrit sw.js, le service worker : il garde l'application sur l'appareil pour qu'elle s'ouvre
 *     sans réseau. Il ne touche qu'aux fichiers de ce site, jamais à un autre domaine.
 *
 * Aucun script ni style en ligne : la politique de sécurité (CSP) les refuse.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, relative, resolve } from "node:path";

import type { Plugin } from "vite";

import { iconeSvg, symboleSvg } from "../src/marque/symbole.ts";
import { marque } from "../src/personnaliser.ts";
import { echapper, rendreAide, rendreConfidentialite, rendreSite } from "../src/site/rendre.ts";
import { fr } from "../src/textes/fr.ts";
import { genererCssTheme } from "../src/theme/css.ts";
import { couleurs } from "../src/theme/theme.ts";

export interface OptionsPluginVyra {
  /** Dossier de publication, avec barre finale : "/" ou "/VYRA/". */
  base: string;
  /** Contexte de publication donné par l'hébergeur (variable CONTEXT chez Netlify). */
  contexte: string | undefined;
}

type Page = "site" | "app" | "confidentialite" | "aide";

interface FichierGenere {
  /** Chemin dans le dossier publié, sans barre au début. */
  nom: string;
  type: string;
  contenu: string;
}

interface FichierBinaire {
  nom: string;
  type: string;
  contenu: Uint8Array;
}

function empreinte(contenu: string): string {
  return createHash("sha256").update(contenu).digest("hex").slice(0, 8);
}

/** Les fichiers de public/ que l'application garde pour fonctionner sans réseau (polices, icônes). */
function fichiersPublics(dossier: string): string[] {
  const trouves: string[] = [];
  const parcourir = (courant: string): void => {
    for (const entree of readdirSync(courant, { withFileTypes: true })) {
      const chemin = join(courant, entree.name);
      if (entree.isDirectory()) parcourir(chemin);
      else if ([".woff2", ".png", ".svg"].includes(extname(entree.name))) trouves.push(relative(dossier, chemin).replaceAll("\\", "/"));
    }
  };
  parcourir(dossier);
  return trouves.sort();
}

/** Le manifeste : ce qui permet « Ajouter à l'écran d'accueil ». Toutes les couleurs viennent de theme.ts. */
function manifeste(base: string): string {
  const icone = (nom: string, taille: number, but?: string) => ({
    src: `${base}icones/${nom}`,
    sizes: `${String(taille)}x${String(taille)}`,
    type: "image/png",
    ...(but === undefined ? {} : { purpose: but }),
  });
  return `${JSON.stringify(
    {
      id: `${base}app/`,
      name: marque.nom,
      short_name: marque.nom,
      description: fr.site.description,
      lang: marque.langue,
      start_url: `${base}app/`,
      scope: `${base}app/`,
      display: "standalone",
      background_color: couleurs.sombre.fond,
      theme_color: couleurs.sombre.fond,
      icons: [icone("icone-192.png", 192), icone("icone-512.png", 512), icone("icone-512.png", 512, "maskable")],
    },
    null,
    2,
  )}\n`;
}

/**
 * Le service worker. Il garde sur l'appareil les fichiers de l'application (ceux qui portent un
 * nom différent à chaque version, les polices et les icônes). Sans réseau, l'application s'ouvre
 * quand même : ses données sont déjà sur l'appareil. Avec du réseau, la page est toujours
 * demandée au serveur d'abord, donc une mise à jour arrive dès l'ouverture suivante.
 */
function serviceWorker(base: string, fichiers: readonly string[]): string {
  const liste = fichiers.map((f) => `${base}${f}`);
  const version = empreinte(JSON.stringify(liste));
  return `/* Généré à la construction. Version ${version}. Aucun appel hors de ce site. */
const CACHE = "vyra-${version}";
const FICHIERS = ${JSON.stringify(liste, null, 2)};
const PAGE = ${JSON.stringify(`${base}app/index.html`)};
const DOSSIER_APP = ${JSON.stringify(`${base}app`)};
const API = ${JSON.stringify(`${base}api/`)};

self.addEventListener("install", (evenement) => {
  evenement.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FICHIERS.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evenement) => {
  evenement.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((nom) => nom.startsWith("vyra-") && nom !== CACHE).map((nom) => caches.delete(nom))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evenement) => {
  const requete = evenement.request;
  if (requete.method !== "GET") return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith(API)) return;
  if (requete.mode === "navigate") {
    if (url.pathname !== DOSSIER_APP && !url.pathname.startsWith(DOSSIER_APP + "/")) return;
    evenement.respondWith(fetch(requete).catch(() => caches.match(PAGE, { ignoreVary: true }).then((reponse) => reponse ?? Response.error())));
    return;
  }
  evenement.respondWith(caches.match(requete, { ignoreVary: true }).then((reponse) => reponse ?? fetch(requete)));
});
`;
}

/**
 * Les fichiers du moteur de lecture d'image (reconnaissance de texte), copiés depuis les paquets npm : ils sont
 * servis par le site lui-même, jamais par un autre site. Ils pèsent environ 5 Mo et ne servent que si la personne
 * choisit une image : ils ne sont donc pas gardés hors ligne avec le reste.
 */
function fichiersOcr(): FichierBinaire[] {
  const racine = resolve(import.meta.dirname, "../node_modules");
  const liste: readonly { nom: string; chemin: string; type: string }[] = [
    { nom: "ocr/worker.min.js", chemin: "tesseract.js/dist/worker.min.js", type: "text/javascript; charset=utf-8" },
    { nom: "ocr/tesseract-core-simd-lstm.wasm.js", chemin: "tesseract.js-core/tesseract-core-simd-lstm.wasm.js", type: "text/javascript; charset=utf-8" },
    { nom: "ocr/lang/fra.traineddata.gz", chemin: "@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz", type: "application/gzip" },
  ];
  return liste.map((f) => ({ nom: f.nom, type: f.type, contenu: readFileSync(resolve(racine, f.chemin)) }));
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
      contenu: symboleSvg({ forme: couleurs.marque.cobalt, point: couleurs.marque.rose }),
    },
    {
      nom: "favicon.svg",
      type: "image/svg+xml",
      contenu: iconeSvg({ fond: couleurs.marque.cobalt, forme: couleurs.marque.blanc, point: couleurs.marque.citron }),
    },
    { nom: "robots.txt", type: "text/plain; charset=utf-8", contenu: robots },
    { nom: "manifest.webmanifest", type: "application/manifest+json; charset=utf-8", contenu: manifeste(options.base) },
  ];
}

function enTete(page: Page, options: OptionsPluginVyra, fichiers: FichierGenere[]): string {
  const { base } = options;
  const textes = { site: fr.site, app: fr.app, confidentialite: fr.confidentialite, aide: fr.aide }[page];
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
    `<link rel="stylesheet" href="${echapper(base)}${css.nom}" />`,
  ];
  if (page !== "app") {
    lignes.splice(1, 0, `<meta name="description" content="${echapper(fr.site.description)}" />`);
  } else {
    lignes.push(
      `<link rel="manifest" href="${echapper(base)}manifest.webmanifest" />`,
      `<link rel="apple-touch-icon" href="${echapper(base)}icones/apple-touch-icon.png" />`,
      `<meta name="mobile-web-app-capable" content="yes" />`,
      `<meta name="apple-mobile-web-app-title" content="${echapper(marque.nom)}" />`,
    );
  }
  if (sansIndex) {
    lignes.push(`<meta name="robots" content="noindex, nofollow" />`);
  }
  return lignes.join("\n    ");
}

export function pluginVyra(options: OptionsPluginVyra): Plugin {
  let fichiers: FichierGenere[] = [];
  let publics: string[] = [];
  let ocr: FichierBinaire[] = [];

  return {
    name: "vyra",

    configResolved(config) {
      fichiers = preparerFichiers(options);
      ocr = fichiersOcr();
      publics = fichiersPublics(config.publicDir);
    },

    configureServer(serveur) {
      // En développement : sert les fichiers générés, et renvoie /app/* vers l'application
      // (comme la redirection de netlify.toml en production).
      serveur.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = req.url ?? "/";
        const [chemin = "/", requete] = url.split("?");
        const sansBase = chemin.startsWith(options.base) ? `/${chemin.slice(options.base.length)}` : chemin;

        const fichier = [...fichiers, ...ocr].find((f) => `/${f.nom}` === sansBase);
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

    generateBundle(_sortie, paquet) {
      for (const f of [...fichiers, ...ocr]) {
        this.emitFile({ type: "asset", fileName: f.nom, source: f.contenu });
      }
      // Tout ce que l'application utilise, sauf la page publique (elle n'a pas besoin du hors ligne).
      // La page de l'application est ajoutée à la main : Vite écrit les pages HTML après ce moment.
      const delApplication = Object.keys(paquet).filter(
        (nom) => !nom.endsWith(".html") && !["site", "aide", "confidentialite"].some((page) => nom.startsWith(`assets/${page}-`)),
      );
      const aGarder = [
        ...new Set(["app/index.html", ...delApplication, ...fichiers.map((f) => f.nom).filter((nom) => nom !== "robots.txt"), ...publics]),
      ].sort();
      this.emitFile({ type: "asset", fileName: "sw.js", source: serviceWorker(options.base, aGarder) });
    },

    transformIndexHtml: {
      order: "post",
      handler(html, contexte) {
        const fichier = contexte.filename.replaceAll("\\", "/");
        const page: Page = fichier.endsWith("/app/index.html")
          ? "app"
          : fichier.endsWith("/confidentialite/index.html")
            ? "confidentialite"
            : fichier.endsWith("/aide/index.html")
              ? "aide"
              : "site";
        const corps = { site: rendreSite, confidentialite: rendreConfidentialite, aide: rendreAide, app: null }[page];
        return html
          .replace(/<html lang="[^"]*"/, () => `<html lang="${echapper(marque.langue)}"`)
          .replace("<!--vyra:tete-->", () => enTete(page, options, fichiers))
          .replace("<!--vyra:site-->", () => (corps === null ? "" : corps({ base: options.base })))
          .replace("<!--vyra:sans-js-->", () => `<p>${echapper(fr.commun.sansJavaScript)}</p>`);
      },
    },
  };
}
