/**
 * Génère le CSS du thème à partir des jetons de theme.ts : polices, variables
 * de couleur (thème sombre par défaut, thème clair), tailles, espaces, styles
 * de texte. Aucune valeur n'est écrite ici : tout vient de theme.ts.
 *
 * Les tailles de texte, les espaces et les hauteurs sont écrits en rem pour
 * suivre le réglage de taille de texte de la personne (jusqu'à 200 %). Les
 * rayons, les traits et les contours restent en px.
 */

import { ajouts, couleurs, duree, espace, police, rayon, seance, semaine, taille, texte, trace, type NomTheme } from "./theme.ts";
import { cssMiseEnPage } from "./mise-en-page.ts";
import { cssSite } from "./mise-en-page-site.ts";
import { enKebab } from "./noms.ts";

const PX_PAR_REM = 16;

export function enRem(px: number): string {
  if (px === 0) return "0";
  return `${Number((px / PX_PAR_REM).toFixed(4))}rem`;
}

function enPx(px: number): string {
  return px === 0 ? "0" : `${px}px`;
}

function enMs(ms: number): string {
  return `${ms}ms`;
}

function enEm(valeur: number): string {
  return valeur === 0 ? "0" : `${Number(valeur.toFixed(4))}em`;
}

export { enKebab };

function courbe(points: readonly [number, number, number, number]): string {
  return `cubic-bezier(${points.join(", ")})`;
}

type Variables = readonly (readonly [string, string])[];

function bloc(selecteur: string, variables: Variables, retrait = ""): string {
  const lignes = variables.map(([nom, valeur]) => `${retrait}  ${nom}: ${valeur};`);
  return `${retrait}${selecteur} {\n${lignes.join("\n")}\n${retrait}}`;
}

function variablesCouleurs(theme: NomTheme): Variables {
  const roles = { ...couleurs[theme], ...ajouts.couleurs[theme] };
  return Object.entries(roles).map(([role, valeur]) => [`--couleur-${enKebab(role)}`, valeur] as const);
}

function variablesCommunes(): Variables {
  const v: [string, string][] = [];

  v.push(["--police-titre", `"${police.titre}", system-ui, sans-serif`]);
  v.push(["--police-texte", `"${police.texte}", system-ui, sans-serif`]);
  v.push(["--logo-approche", enEm(ajouts.logo.approcheEm)]);

  for (const pas of espace) v.push([`--espace-${pas}`, enRem(pas)]);

  v.push(["--rayon-bloc", enPx(rayon.bloc)]);
  v.push(["--rayon-controle", enPx(rayon.controle)]);
  v.push(["--rayon-cercle", enPx(rayon.cercle)]);

  for (const [nom, valeur] of Object.entries(taille)) v.push([`--taille-${enKebab(nom)}`, enRem(valeur)]);

  v.push(["--trace-epaisseur", enPx(trace.epaisseur)]);
  v.push(["--trace-epaisseur-longue", enPx(trace.epaisseurLongue)]);
  v.push(["--trace-base", enPx(trace.base)]);
  v.push(["--trace-point-semaine", enPx(trace.pointSemaine)]);
  v.push(["--trace-point-creux", enPx(trace.pointCreux)]);
  v.push(["--trace-seuil-minutes", String(trace.seuilMinutes)]);

  v.push(["--semaine-debut", String(semaine.debut)]);
  v.push(["--semaine-fin", String(semaine.fin)]);
  v.push(["--semaine-ecart", enPx(semaine.ecart)]);
  v.push(["--semaine-contour", enPx(semaine.contour)]);
  v.push(["--hachure-trait", enPx(semaine.hachureTrait)]);
  v.push(["--hachure-pas", enPx(semaine.hachurePas)]);

  v.push(["--duree-appui", enMs(duree.appui)]);
  v.push(["--duree-ecran", enMs(duree.ecran)]);
  v.push(["--duree-seance", enMs(duree.seance)]);
  v.push(["--duree-deplacement", enMs(duree.deplacement)]);
  v.push(["--courbe-appui", "linear"]);
  v.push(["--courbe-ecran", courbe(ajouts.courbe.ecran)]);
  v.push(["--courbe-seance", courbe(ajouts.courbe.seance)]);
  v.push(["--courbe-deplacement", courbe(ajouts.courbe.deplacement)]);

  const { composants } = ajouts;
  v.push(["--semaine-heure", enRem(composants.semaineHeure.mobile)]);
  v.push(["--trace-hauteur-grand", enRem(composants.traceHauteur.grand)]);
  v.push(["--trace-hauteur-petit", enRem(composants.traceHauteur.petit)]);
  v.push(["--colonne-laterale", enRem(composants.colonneLaterale)]);
  v.push(["--filet", enPx(composants.filet)]);
  v.push(["--champ-contour", enPx(composants.champContour)]);
  v.push(["--champ-contour-erreur", enPx(composants.champContourErreur)]);
  v.push(["--bouton-contour", enPx(composants.boutonContour)]);
  v.push(["--icone-liste", enRem(composants.icone.liste)]);
  v.push(["--icone-bouton", enRem(composants.icone.bouton)]);
  v.push(["--icone-ligne-double", enRem(composants.icone.ligneDouble)]);
  v.push(["--chargement-delai", enMs(composants.chargement.delai)]);
  v.push(["--chargement-tour", enMs(composants.chargement.tour)]);

  v.push(["--focus-epaisseur", enPx(ajouts.focus.epaisseur)]);
  v.push(["--focus-decalage", enPx(ajouts.focus.decalage)]);

  for (const [role, valeur] of Object.entries(seance)) v.push([`--seance-${enKebab(role)}`, valeur]);
  v.push(["--vitrine-titre-taille", enRem(ajouts.vitrine.titre.mobile)]);
  v.push(["--vitrine-page-taille", enRem(ajouts.vitrine.page.mobile)]);
  v.push(["--vitrine-chiffre-taille", enRem(ajouts.vitrine.chiffre.mobile)]);
  v.push(["--vitrine-manifeste-taille", enRem(ajouts.vitrine.manifeste.mobile)]);
  v.push(["--vitrine-interligne", String(ajouts.vitrine.interligne)]);
  v.push(["--vitrine-approche", `calc(var(--vitrine-titre-taille) * ${String(ajouts.vitrine.approche)})`]);
  v.push(["--qr-fond", ajouts.qr.fond]);
  v.push(["--qr-module", ajouts.qr.module]);

  for (const [nom, [tailleTexte, interligne, approche, graisse]] of Object.entries(texte)) {
    const base = `--texte-${enKebab(nom)}`;
    v.push([`${base}-taille`, enRem(tailleTexte)]);
    v.push([`${base}-interligne`, enRem(interligne)]);
    v.push([`${base}-approche`, enEm(approche / tailleTexte)]);
    v.push([`${base}-graisse`, String(graisse)]);
  }

  // Mise en page : valeurs de départ pour mobile, ajustées ensuite par écran.
  v.push(["--marge-ecran", enRem(ajouts.grille.mobile.marge)]);
  v.push(["--grille-colonnes", String(ajouts.grille.mobile.colonnes)]);
  v.push(["--grille-gouttiere", enRem(ajouts.grille.gouttiere)]);
  v.push(["--contenu-max", enRem(ajouts.grille.bureau.contenuMax)]);
  v.push(["--largeur-texte", `${ajouts.largeurTexteCaracteres}ch`]);

  return v;
}

function classesTexte(): string {
  const classes: string[] = [];
  for (const [nom, [, , , graisse]] of Object.entries(texte)) {
    const base = `--texte-${enKebab(nom)}`;
    const estTitre = graisse === 700;
    const estChiffre = nom.startsWith("chiffre");
    const lignes = [
      `  font-family: var(${estTitre ? "--police-titre" : "--police-texte"});`,
      `  font-size: var(${base}-taille);`,
      `  line-height: var(${base}-interligne);`,
      `  letter-spacing: var(${base}-approche);`,
      `  font-weight: var(${base}-graisse);`,
    ];
    if (estChiffre) lignes.push("  font-variant-numeric: tabular-nums;");
    classes.push(`.texte-${enKebab(nom)} {\n${lignes.join("\n")}\n}`);
  }
  classes.push(`.chiffres {\n  font-family: var(--police-texte);\n  font-weight: 500;\n  font-variant-numeric: tabular-nums;\n}`);
  return classes.join("\n\n");
}

export interface OptionsCss {
  /** Dossier de publication, avec barre finale : "/" ou "/mon-site/". */
  base: string;
}

export function genererCssTheme({ base }: OptionsCss): string {
  const { rupture, grille } = ajouts;

  const polices = [
    `@font-face {\n  font-family: "${police.titre}";\n  font-style: normal;\n  font-weight: 700;\n  font-display: swap;\n  src: url("${base}polices/space-grotesk-700.woff2") format("woff2");\n}`,
    `@font-face {\n  font-family: "${police.texte}";\n  font-style: normal;\n  font-weight: 100 900;\n  font-display: swap;\n  src: url("${base}polices/inter-variable.woff2") format("woff2");\n}`,
  ];

  const sombre = bloc(":root", [["color-scheme", "dark"], ...variablesCouleurs("sombre"), ...variablesCommunes()]);
  const sombreForce = bloc(':root[data-theme="sombre"]', [["color-scheme", "dark"], ...variablesCouleurs("sombre")]);
  const clairForce = bloc(':root[data-theme="clair"]', [["color-scheme", "light"], ...variablesCouleurs("clair")]);
  const clairAuto = `@media (prefers-color-scheme: light) {\n${bloc(
    ":root:not([data-theme])",
    [["color-scheme", "light"], ...variablesCouleurs("clair")],
    "  ",
  )}\n}`;

  const ecrans = [
    `@media (min-width: ${rupture.tablette}px) {\n${bloc(
      ":root",
      [
        ["--marge-ecran", enRem(grille.tablette.marge)],
        ["--grille-colonnes", String(grille.tablette.colonnes)],
        ["--semaine-heure", enRem(ajouts.composants.semaineHeure.tablette)],
        ["--vitrine-titre-taille", enRem(ajouts.vitrine.titre.tablette)],
        ["--vitrine-page-taille", enRem(ajouts.vitrine.page.tablette)],
        ["--vitrine-chiffre-taille", enRem(ajouts.vitrine.chiffre.tablette)],
        ["--vitrine-manifeste-taille", enRem(ajouts.vitrine.manifeste.tablette)],
      ],
      "  ",
    )}\n  .masque-mobile {\n    display: block;\n  }\n}`,
    `@media (min-width: ${rupture.bureau}px) {\n${bloc(
      ":root",
      [
        ["--marge-ecran", enRem(grille.bureau.marge)],
        ["--grille-colonnes", String(grille.bureau.colonnes)],
        ["--semaine-heure", enRem(ajouts.composants.semaineHeure.bureau)],
        ["--vitrine-titre-taille", enRem(ajouts.vitrine.titre.bureau)],
        ["--vitrine-page-taille", enRem(ajouts.vitrine.page.bureau)],
        ["--vitrine-chiffre-taille", enRem(ajouts.vitrine.chiffre.bureau)],
        ["--vitrine-manifeste-taille", enRem(ajouts.vitrine.manifeste.bureau)],
      ],
      "  ",
    )}\n}`,
  ];

  const mouvementReduit = `@media (prefers-reduced-motion: reduce) {\n${bloc(
    ":root",
    [
      ["--duree-appui", enMs(ajouts.fonduReduit)],
      ["--duree-ecran", enMs(ajouts.fonduReduit)],
      ["--duree-seance", enMs(ajouts.fonduReduit)],
      ["--duree-deplacement", enMs(ajouts.fonduReduit)],
    ],
    "  ",
  )}\n}`;

  return [
    "/* Fichier généré à partir de src/theme/theme.ts. Ne pas modifier à la main. */",
    ...polices,
    sombre,
    sombreForce,
    clairForce,
    clairAuto,
    ".masque-mobile {\n  display: none;\n}",
    ...ecrans,
    mouvementReduit,
    classesTexte(),
    cssMiseEnPage(),
    cssSite(),
  ].join("\n\n");
}
