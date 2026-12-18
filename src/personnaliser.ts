/**
 * Les réglages que tu changes pour faire ta propre version.
 *
 * - Le nom, la signature et le lien du code : ici, à un seul endroit.
 * - Les phrases de l'interface : dans src/textes/.
 * - Les couleurs, polices et tailles : dans src/theme/theme.ts.
 *
 * Si tu publies ta copie, prends un autre nom et un autre logo (voir README).
 */

export const marque = {
  nom: "VYRA",
  /** Reste en anglais, sur une ligne, sous le logo (charte, page 20). */
  signature: "Study. Move. Adapt.",
  /** Où se trouve le code source. */
  lienCode: "https://github.com/KAANARD-G/VYRA",
  /** Langue de l'interface. Les textes sont dans src/textes/. */
  langue: "fr",
  /** Les horaires sont lus et affichés dans ce fuseau. */
  fuseau: "Europe/Zurich",
  /** Début des clés de stockage dans le navigateur. Change-le pour ne pas mélanger deux copies. */
  cleStockage: "vyra",
  /** Texte qui ouvre un fichier d'export (docs/FORMAT.md) et fin de son nom. */
  formatExport: "vyra-profil",
  extensionExport: ".vyra.json",
} as const;
