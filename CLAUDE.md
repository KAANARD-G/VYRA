# CLAUDE.md

Ce fichier guide Claude Code (et toute personne qui reprend le projet). Il est court exprès.

## But

VYRA place les séances de sport d'étudiants et de gymnasiens lausannois dans les trous de leur
horaire, et propose une autre place quand un cours bouge. La personne décide, rien ne bouge sans
son accord. Promesse : « Ta semaine change. Ton sport s'adapte. »

Hors périmètre : notes, devoirs, chat, réseau social, calories, poids, suivi médical, montres
connectées, IA dans l'application. Une idée de ce type va dans `docs/IDEES.md`, pas dans le code.

## Priorité des règles (la plus haute gagne ; signaler toute contradiction)

1. Sécurité et confidentialité : aucune donnée personnelle ne quitte l'appareil en clair, aucun traceur,
   un lien de calendrier est un secret (jamais dans une adresse, un journal ou une erreur). Une seule exception,
   facultative et voulue par la personne : « Relier mes appareils » envoie des copies chiffrées de bout en bout,
   sans que le serveur reçoive jamais le secret (`docs/SYNCHRO.md`).
2. Règles de placement (`src/placement/`, étape 2) : constantes dans `config.ts`, jamais
   modifiées sans accord. Si un test de contrôle échoue, on corrige le code, pas la valeur attendue.
3. Charte graphique (résumé dans `docs/DESIGN.md`).
4. Le reste du brief.
5. Les préférences de chacun.

## Commandes

| Commande | Rôle |
|---|---|
| `npm install` | Installer (Node 22.13 ou plus) |
| `npm run dev` | Démarrer (page publique `/`, application `/app/`) |
| `npm run verifier` | Types, lint, tests, construction, licences. À lancer avant chaque envoi |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:e2e` | Tests dans un navigateur (Playwright). Dans ce conteneur cloud : `VYRA_CHROMIUM=/opt/pw-browsers/chromium` |
| `npm run licences` | Refuse GPL et AGPL, signale MPL |

## Structure

`src/site` pages publiques (accueil, `confidentialite/`, `aide/` : HTML écrit à la construction par `outils/plugin-vyra.ts`, qui produit aussi `manifest.webmanifest` et le service worker `sw.js`) · `src/app` écrans · `src/composants` éléments d'interface ·
`src/marque` symbole · `src/textes` tous les textes · `src/theme` jetons et CSS généré ·
`src/personnaliser.ts` nom et réglages · `outils/` construction et règles du code ·
`e2e/` tests navigateur · `docs/` décisions, idées, règles de design ·
`src/placement` règles de placement (TypeScript pur, sans React ni réseau : `config.ts` constantes,
`semaine.ts` choix de la semaine, `place.ts` place pour le sport, `replacer.ts` replacement et séance
de secours, `examens.ts` mode examens, `verifier.ts` un créneau est-il possible, `temps.ts` heure de Zurich).
`src/composants` : `Texte`, `Bouton`, `Champ`, `Ligne` (et `Liste`), `Semaine`, `Trace`, `Icone`, plus leurs calculs
(`format.ts`, `semaine-calcul.ts`, `trace-calcul.ts`) et `composants.css`. La galerie `src/app/Galerie.tsx`
(`/app/#composants`) sert à les relire et n'est pas publiée en production.
`src/donnees` profils, stockage, export et import (`types.ts`, `valider.ts`, `depot.ts`, `magasin.ts`,
`evenements.ts`, `exemple.ts`, `sports.ts`, `semaine-vue.ts` : états de la semaine et actions sur les séances, `imprevus.ts` : places pour replacer, cours déplacé, séance de secours, `semestre.ts` : place semaine après semaine, semaines serrées, examens, bilan du dimanche, `allegements.ts` : mode examens, semaines allégées et reprise) · `src/plateforme` seul dossier autorisé à toucher au système (stockage,
fichiers, hors ligne via `hors-ligne.ts` ; plus tard notifications, partage) · `src/app/ecrans` écrans, `routes.ts` navigation par `#/`.
`src/synchro` « Relier mes appareils » côté appareil (`moteur.ts` tours de synchronisation, `appairage.ts` liaison par code, `copie.ts` éléments et fusion, `banc.ts` banc d'essai des tests) · `src/serveur-synchro` logique du serveur (sans réseau, testable) · `netlify/functions` branchement sur Netlify Functions et Blobs · `src/plateforme` : `reseau.ts`, `partage.ts` (ordinateur partagé), `synchro-auto.ts` · `src/app/ecrans/Relier.tsx` et `RelierSection.tsx` (Profil) ·
`src/import` lecture d'un fichier `.ics` (`ics.ts`, bibliothèque ts-ics, MIT) ou d'un PDF d'horaire avec du texte (`pdf.ts` : pdf.js, Apache-2.0, chargé à la demande ; `pdf-lecture.ts` : reconnaît grille et liste, testable sans PDF) ou d'une image d'horaire, capture d'écran ou PDF sans texte (`ocr.ts` : tesseract.js, Apache-2.0, chargé à la demande, fichiers servis par le site dans `ocr/` ; `image-lecture.ts` : retrouve les cases dans les pixels, les heures à gauche et les titres, testable sans moteur), et fusion avec l'horaire (`fusion.ts`) ; écran `src/app/ecrans/Importer.tsx`. Les PDF et images de test, inventés, sont fabriqués par `outils/horaires-pdf.ts`. L'import par lien et son relais ne sont pas faits.

## Interdits de design (relire la page 22 de la charte avant chaque écran)

Pas de dégradé, d'ombre, de flou, de carte arrondie empilée, d'emoji, d'anneau, de jauge, de série
de jours, de pilule, de surtitre en petites capitales, de texte centré, de violet, de turquoise, de
gris neutre, de noir pur, de phrase d'accroche vague. Une couleur par sport : non, le sport est en
cobalt. Un seul bouton principal et un seul chiffreXL par écran. Il n'y a pas de rouge : un conflit ou une erreur se dit par des hachures, un trait épais, une icône et une phrase, jamais par une couleur seule. Le rose est réservé à la prochaine séance.
Le logo et le symbole ne se collent jamais ; le logo est d'une seule couleur.

Aucune couleur, taille ou marge en dur : tout vient de `src/theme/theme.ts` (un test le vérifie).
Space Grotesk Bold pour les titres, Inter pour le reste, hébergées dans le projet.

## Voix

Français, tutoiement, phrases de moins de douze mots, pas de point d'exclamation, pas de jargon
sans explication. VYRA propose, la personne décide. Sauter une séance n'est jamais un échec :
pas de série, pas de badge, pas de classement.

## Manière de travailler

- Une étape à la fois, un aperçu à valider avant la suivante (liste des étapes dans le brief).
- Ne jamais dire qu'une chose marche sans l'avoir lancée : distinguer « testé », « compilé seulement »
  et « à tester sur ton téléphone ».
- Ne jamais affaiblir un test pour le faire passer.
- Après deux essais sérieux sans résultat, s'arrêter et expliquer les options.
- Rien de payant, aucune publication sur `main` sans accord, aucune suppression de données sans accord.
- Dépôt public dès le premier jour : aucune clé, aucun vrai horaire, aucun nom, aucune adresse
  e-mail dans les fichiers, les exemples, les tests ni les messages de commit. Les commits utilisent
  l'adresse `noreply` de GitHub.
- Les décisions sont notées dans `docs/DECISIONS.md` (choix, date, raison).

## Documents hors du dépôt

Le brief complet et la charte graphique (PDF) restent hors du dépôt public, dans `docs/prive/`
(ignoré par git). Ils ne sont pas dans un clone neuf : il faut les redonner à Claude au début de
chaque nouvelle session.
