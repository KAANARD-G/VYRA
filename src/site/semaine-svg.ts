/**
 * Le dessin de la page d'accueil : une semaine où un cours bouge et où la séance de sport change de place.
 * Du SVG écrit à la construction, sans JavaScript. Les couleurs viennent des classes de `mise-en-page-site.ts`,
 * les mouvements aussi. Les chiffres ci-dessous sont des coordonnées du dessin, pas des tailles d'écran.
 *
 * Même grille que l'écran Semaine : sept colonnes, de 8 h à 20 h, un filet à midi, le sport en bleu.
 * Position finale (celle qu'on voit sans animation, ou si le téléphone demande moins de mouvement) :
 * le cours est jeudi de 12 h à 14 h, la séance est vendredi de 17 h à 18 h.
 */

const COLONNE = 40;
const HEURE = 16;
const GAUCHE = 30;
const HAUT = 22;
const DEBUT = 8;
const FIN = 20;
/** Taille du texte du dessin, en unités du dessin. */
const TEXTE = 10;
const JOURS = ["L", "M", "M", "J", "V", "S", "D"] as const;

/** Un bloc : jour (0 = lundi), heure de début et de fin. */
type Bloc = readonly [jour: number, debut: number, fin: number];

/** Les cours qui ne bougent pas. Les quarts d'heure laissent un trou, comme dans une vraie semaine. */
const COURS_FIXES: readonly Bloc[] = [
  [0, 8, 10],
  [0, 10.25, 12],
  [1, 8, 10],
  [1, 13, 15],
  [2, 14, 16],
  [3, 8, 12],
  [3, 14.25, 16],
  [4, 9, 12],
];

/** Le cours qui bouge : de mercredi 10 h à jeudi 12 h, dans le trou où la séance était prévue. */
const COURS_MOBILE: Bloc = [3, 12, 14];
/** La séance : prévue jeudi 12 h, elle finit vendredi 17 h. */
const SEANCE_FINALE: Bloc = [4, 17, 18];
const SEANCE_PREVUE: Bloc = [3, 12, 13];

const x = (jour: number): number => GAUCHE + jour * COLONNE;
const y = (heure: number): number => HAUT + (heure - DEBUT) * HEURE;

function rect(classe: string, [jour, debut, fin]: Bloc): string {
  return `<rect class="${classe}" x="${String(x(jour))}" y="${String(y(debut))}" width="${String(COLONNE)}" height="${String((fin - debut) * HEURE)}"/>`;
}

/** `libelle` est déjà échappé pour un attribut HTML. */
export function dessinSemaine(libelle: string): string {
  const largeur = GAUCHE + 7 * COLONNE;
  const hauteur = HAUT + (FIN - DEBUT) * HEURE;
  const jours = JOURS.map(
    (lettre, i) =>
      `<text class="hero-texte" font-size="${String(TEXTE)}" x="${String(x(i) + COLONNE / 2)}" y="${String(HAUT - 7)}" text-anchor="middle" aria-hidden="true">${lettre}</text>`,
  ).join("");
  const heures = [8, 12, 18]
    .map(
      (h) => `<text class="hero-texte" font-size="${String(TEXTE)}" x="0" y="${String(y(h) + 4)}" aria-hidden="true">${String(h)} h</text>`,
    )
    .join("");
  return `<svg class="hero-semaine" viewBox="0 0 ${String(largeur)} ${String(hauteur)}" role="img" aria-label="${libelle}" focusable="false">
    <defs><pattern id="hero-hachure" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="hero-hachure" x1="0" y1="0" x2="0" y2="6" stroke-width="2"/></pattern></defs>
    ${jours}${heures}
    <line class="hero-filet" x1="${String(GAUCHE)}" x2="${String(largeur)}" y1="${String(y(12))}" y2="${String(y(12))}"/>
    ${COURS_FIXES.map((b) => rect("hero-cours", b)).join("\n    ")}
    ${rect("hero-cours hero-cours-mobile", COURS_MOBILE)}
    ${rect("hero-conflit", SEANCE_PREVUE)}
    ${rect("hero-sport", SEANCE_FINALE)}
  </svg>`;
}
