/**
 * Vérifie la licence de chaque paquet installé (package-lock.json).
 *
 * Règle du projet : le code est sous licence MIT, donc chaque dépendance doit être
 * compatible avec elle. Les licences GPL et AGPL sont refusées (elles posent problème
 * sur l'App Store). Une licence jamais vue fait échouer la vérification : on la lit,
 * puis on l'ajoute à la liste ci-dessous si elle convient.
 *
 * Usage : npm run licences
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");

const OK = 0;
const A_SURVEILLER = 1;
const INTERDIT = 2;
const INCONNU = 3;

/** Licences permissives, compatibles avec MIT. */
const AUTORISEES = new Set([
  "MIT",
  "MIT-0",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "CC0-1.0",
  "CC-BY-4.0",
  "Unlicense",
  "Python-2.0",
  "Zlib",
  "OFL-1.1",
]);

/**
 * Compatibles avec MIT comme dépendance, mais avec des obligations quand on modifie
 * les fichiers du paquet. À signaler dans LICENCES_TIERCES.md.
 */
const SURVEILLEES = new Set(["MPL-2.0"]);

function classerIdentifiant(brut) {
  const id = brut.replace(/\+$/, "");
  if (AUTORISEES.has(id)) return OK;
  if (SURVEILLEES.has(id)) return A_SURVEILLER;
  if (/GPL|SSPL|BUSL|CC-BY-NC/i.test(id)) return INTERDIT;
  return INCONNU;
}

/** Évalue une expression SPDX : « OR » prend le meilleur choix, « AND » le pire. */
function classerExpression(expression) {
  const jetons = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let position = 0;

  function lireOu() {
    let pire = lireEt();
    let meilleur = pire;
    while (jetons[position] === "OR") {
      position += 1;
      meilleur = Math.min(meilleur, lireEt());
    }
    return meilleur;
  }

  function lireEt() {
    let pire = lireAtome();
    while (jetons[position] === "AND") {
      position += 1;
      pire = Math.max(pire, lireAtome());
    }
    return pire;
  }

  function lireAtome() {
    const jeton = jetons[position];
    position += 1;
    if (jeton === "(") {
      const valeur = lireOu();
      position += 1; // parenthèse fermante
      return valeur;
    }
    if (jeton === undefined) return INCONNU;
    // « MIT WITH exception » : on classe la licence, l'exception ne change rien ici.
    if (jetons[position] === "WITH") position += 2;
    return classerIdentifiant(jeton);
  }

  return lireOu();
}

function lireLicence(manifeste) {
  const { license, licenses } = manifeste;
  if (typeof license === "string") return license;
  if (license && typeof license.type === "string") return license.type;
  if (Array.isArray(licenses)) {
    return licenses.map((l) => (typeof l === "string" ? l : l.type)).join(" OR ");
  }
  return undefined;
}

/**
 * Paquets qui ne déclarent aucune licence dans leur package.json, mais dont on a lu la licence ailleurs
 * (paquet@version → licence lue). Chaque ligne dit où on l'a lue.
 */
const LICENCES_LUES = new Map([
  // Readme du paquet, section « License » : « MIT ». Dépendance de @netlify/blobs (fonction de synchronisation seulement).
  ["callsite@1.0.0", "MIT"],
]);

const verrou = JSON.parse(readFileSync(join(racine, "package-lock.json"), "utf8"));

const interdits = [];
const inconnus = [];
const surveilles = [];
let total = 0;
let absents = 0;

for (const [chemin, infos] of Object.entries(verrou.packages ?? {})) {
  if (chemin === "") continue;
  const fichier = join(racine, chemin, "package.json");
  if (!existsSync(fichier)) {
    absents += 1; // paquet propre à un autre système (binaire facultatif), non installé ici
    continue;
  }
  total += 1;
  const manifeste = JSON.parse(readFileSync(fichier, "utf8"));
  const nom = `${manifeste.name ?? chemin}@${manifeste.version ?? infos.version ?? "?"}`;
  const licence = lireLicence(manifeste) ?? LICENCES_LUES.get(nom);
  if (licence === undefined) {
    inconnus.push(`${nom} : aucune licence déclarée`);
    continue;
  }
  const classe = classerExpression(licence);
  if (classe === INTERDIT) interdits.push(`${nom} : ${licence}`);
  else if (classe === INCONNU) inconnus.push(`${nom} : ${licence}`);
  else if (classe === A_SURVEILLER) surveilles.push(`${nom} : ${licence}`);
}

console.log(`Licences vérifiées : ${total} paquets installés (${absents} paquets d'autres systèmes ignorés).`);
if (surveilles.length > 0) {
  console.log("\nÀ signaler dans LICENCES_TIERCES.md :");
  for (const ligne of surveilles) console.log(`  - ${ligne}`);
}
if (interdits.length > 0) {
  console.error("\nLicences refusées (GPL, AGPL et assimilées) :");
  for (const ligne of interdits) console.error(`  - ${ligne}`);
}
if (inconnus.length > 0) {
  console.error("\nLicences inconnues : à lire, puis à ajouter à outils/verifier-licences.mjs si elles conviennent :");
  for (const ligne of inconnus) console.error(`  - ${ligne}`);
}

if (interdits.length > 0 || inconnus.length > 0) {
  process.exit(1);
}
console.log("Toutes les licences sont compatibles avec MIT.");
