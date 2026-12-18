/**
 * Jetons de design.
 *
 * La première partie est la copie exacte des jetons de la charte graphique
 * (page 23). Seul `as const` est ajouté, pour que TypeScript connaisse les
 * valeurs exactes. Ces valeurs font foi : on ne les modifie pas sans changer
 * la charte.
 *
 * Les composants appellent les rôles (fond, action, texte), jamais les
 * couleurs de marque directement.
 *
 * Pour faire ta propre version : change les valeurs ici, rien d'autre.
 */

/**
 * Palette : jaune citron pour l'énergie, bleu cobalt pour le texte et l'action, rose vif pour la prochaine séance
 * et rien d'autre, blanc pour les écrans où il y a beaucoup à lire. Le rouge n'existe plus : un conflit ou une
 * erreur se dit par des hachures, un trait épais, une icône et une phrase, dans la couleur du texte.
 */
export const couleurs = {
  marque: {
    cobalt: "#1734BE",
    citron: "#F8E45C",
    rose: "#ED2B8C",
    blanc: "#FFFFFF",
  },
  sombre: {
    fond: "#1734BE",
    fondAccueil: "#1734BE",
    fondModal: "#0F2693",
    surface: "#0F2693",
    ligne: "#4A5FD0",
    cours: "#0F2693",
    sport: "#FFFFFF",
    surSport: "#1734BE",
    prochaine: "#F8E45C",
    surProchaine: "#1734BE",
    examen: "#FFFFFF",
    texte: "#FFFFFF",
    texteSecondaire: "#D5DCFF",
    texteSecondaireAccueil: "#D5DCFF",
    ligneAccueil: "#D5DCFF",
    bandeAccueil: "#0F2693",
    action: "#F8E45C",
    actionAppuyee: "#E6D34A",
    surAction: "#1734BE",
    actif: "#F8E45C",
    placeLarge: "#F8E45C",
    placeJuste: "#FFFFFF",
    placeManque: "#FFFFFF",
    erreurTexte: "#FFFFFF",
  },
  clair: {
    fond: "#FFFFFF",
    fondAccueil: "#F8E45C",
    fondModal: "#1734BE",
    surface: "#FDF5BF",
    ligne: "#E6D34A",
    cours: "#FDF5BF",
    sport: "#1734BE",
    surSport: "#FFFFFF",
    prochaine: "#ED2B8C",
    surProchaine: "#FFFFFF",
    examen: "#1734BE",
    texte: "#1734BE",
    texteSecondaire: "#4A5FD0",
    texteSecondaireAccueil: "#1734BE",
    ligneAccueil: "#1734BE",
    bandeAccueil: "#FFFFFF",
    action: "#1734BE",
    actionAppuyee: "#0F2693",
    surAction: "#FFFFFF",
    actif: "#1734BE",
    placeLarge: "#1734BE",
    placeJuste: "#4A5FD0",
    placeManque: "#1734BE",
    erreurTexte: "#1734BE",
  },
} as const;

export const police = {
  titre: "Space Grotesk", // 700
  texte: "Inter", // 400, 500, 600
} as const;

// [taille, interligne, approche en px, graisse]
export const texte = {
  chiffreXL: [96, 96, -4.8, 500],
  chiffreM: [28, 32, -0.56, 500],
  titre1: [34, 38, -0.68, 700],
  titre2: [24, 28, -0.36, 700],
  titre3: [18, 24, -0.18, 700],
  corps: [16, 24, 0, 400],
  corpsFort: [16, 24, 0, 600],
  legende: [13, 18, 0, 400],
  onglet: [11, 14, 0, 500],
} as const;

// écran plein pendant une séance
export const seance = {
  fond: "#1734BE",
  motif: "#0F2693",
  texte: "#FFFFFF",
  action: "#F8E45C",
  surAction: "#1734BE",
} as const;

export const espace = [4, 8, 12, 16, 24, 32, 48, 72] as const;

export const rayon = { bloc: 0, controle: 4, cercle: 999 } as const;

export const taille = {
  bouton: 52,
  champ: 48,
  ligne: 56,
  ligneDouble: 76,
  tactileMin: 48,
  margeEcran: 24,
  onglets: 64,
} as const;

export const trace = {
  epaisseur: 3,
  epaisseurLongue: 2,
  base: 1,
  pointSemaine: 8,
  pointCreux: 6, // rayons
  seuilMinutes: 30,
} as const;

export const semaine = {
  debut: 8,
  fin: 20,
  ecart: 4,
  contour: 2, // heures, px
  hachureTrait: 2, // séance sans place : épaisseur d'un trait, px
  hachurePas: 8, // séance sans place : distance entre deux traits, px
} as const;

export const duree = {
  appui: 100,
  ecran: 280,
  seance: 360,
  deplacement: 700,
} as const;

/* -------------------------------------------------------------------------
 * Ajouts propres à ce projet, ils ne figurent pas dans la charte telle que fournie.
 * Chacun vient d'une règle écrite ailleurs dans la charte (page indiquée)
 * ou d'un besoin technique (points de rupture), voir docs/DECISIONS.md.
 * ---------------------------------------------------------------------- */

export const ajouts = {
  /** Rôles de couleur qui n'ont pas de ligne dans les jetons de la page 23. */
  couleurs: {
    sombre: {
      // Icônes inactives et jours passés, jamais du petit texte.
      inactif: "#D5DCFF",
      // Blanc sur cobalt.
      logo: couleurs.marque.blanc,
    },
    clair: {
      inactif: "#4A5FD0",
      // Cobalt sur blanc ou sur jaune.
      logo: couleurs.marque.cobalt,
    },
  },
  /** Page 4 et page 24 : approche du logo, −0,03 em. */
  logo: { approcheEm: -0.03 },
  /** Pages 12 et 13 : largeur d'écran à partir de laquelle la mise en page change. */
  rupture: { tablette: 768, bureau: 1200 },
  /** Page 12 : marges et colonnes. La gouttière de 16 vient de la grille mobile. */
  grille: {
    mobile: { marge: 24, colonnes: 4 },
    tablette: { marge: 48, colonnes: 8 },
    bureau: { marge: 72, colonnes: 12, contenuMax: 1200 },
    gouttiere: 16,
  },
  /**
   * Un QR code se lit en sombre sur clair, dans les deux thèmes : sur fond sombre, le téléphone qui le scanne
   * ne le reconnaît pas. Le panneau garde donc les couleurs du thème clair (texte cobalt sur blanc).
   */
  qr: { fond: couleurs.clair.fond, module: couleurs.clair.texte },
  /**
   * Titres de la page publique seulement (accueil, Confidentialité, Aide) : plus grands que les neuf styles de
   * l'application, pour qu'une phrase se lise de loin. Choix du code, voir docs/DECISIONS.md.
   * Tailles en px selon la largeur d'écran ; l'interligne et l'approche sont des rapports de la taille.
   */
  vitrine: {
    titre: { mobile: 40, tablette: 60, bureau: 96 },
    page: { mobile: 40, tablette: 52, bureau: 72 },
    /** Les chiffres de la bande de mesures (accueil), en px selon la largeur d'écran. */
    chiffre: { mobile: 48, tablette: 64, bureau: 80 },
    /** Le manifeste de l'accueil : une phrase très grande, en px selon la largeur d'écran. */
    manifeste: { mobile: 36, tablette: 48, bureau: 64 },
    interligne: 1,
    approche: -0.035,
  },
  /** Page 12 : 66 caractères au maximum par ligne. */
  largeurTexteCaracteres: 66,
  /** Page 16 : anneau de focus clavier. */
  focus: { epaisseur: 2, decalage: 2 },
  /** Page 21 : courbes de mouvement. L'appui est linéaire. */
  courbe: {
    ecran: [0.2, 0, 0, 1],
    seance: [0.2, 0, 0, 1],
    deplacement: [0.3, 0, 0.1, 1],
  },
  /** Page 21 : si le téléphone demande moins d'animations, tout devient un fondu de 120 ms. */
  fonduReduit: 120,
  /**
   * Pages 13 à 17 : mesures que la charte montre en image sans les chiffrer, ou qu'elle laisse
   * libres. Choix du code, à ajuster après l'aperçu, voir docs/DECISIONS.md.
   */
  composants: {
    /** Hauteur d'une heure dans la grille de la semaine, en px, selon la largeur d'écran. */
    semaineHeure: { mobile: 24, tablette: 32, bureau: 40 },
    /** Hauteur de la zone de la trace, en px. */
    traceHauteur: { grand: 240, petit: 96 },
    /** Filet entre deux lignes d'une liste et filet de midi, en px. */
    filet: 1,
    /** Contour d'un champ, puis contour d'un champ en erreur (page 16), en px. */
    champContour: 1,
    champContourErreur: 2,
    /** Contour du bouton secondaire, en px. */
    boutonContour: 2,
    /** Page 15 : 24 dans les listes et les onglets, 20 dans un bouton, 28 devant une ligne double. */
    icone: { liste: 24, bouton: 20, ligneDouble: 28 },
    /** Page 16 : trois points s'allument après 400 ms. La durée d'un tour est un choix du code. */
    chargement: { delai: 400, tour: 900 },
    /** Dès 1200 de large : la colonne de droite de l'écran Semaine (séances et action), en px. Choix du code. */
    colonneLaterale: 360,
  },
} as const;

export type NomTheme = "sombre" | "clair";
export type RoleCouleur = keyof (typeof couleurs)["sombre"];
export type NomTexte = keyof typeof texte;
