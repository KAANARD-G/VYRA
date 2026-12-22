# VYRA

**Ta semaine change. Ton sport s’adapte.**  
*Study. Move. Adapt.*

VYRA est une application web gratuite et open source pour les étudiants et les
gymnasiens qui font du sport environ trois fois par semaine. Elle place les séances
dans les trous de l’horaire, trajet et douche compris. Quand un cours bouge, elle
propose une autre place. La personne décide : rien ne bouge sans son accord.

- Aucun compte, aucune publicité, aucun traceur.
- Ton horaire reste sur ton appareil. Une seule option l'en fait sortir, et c'est toi qui la choisis :
  « Relier mes appareils » envoie des copies chiffrées de bout en bout, que le serveur ne peut pas lire.
- Le code est ouvert (licence MIT) : utilise-le, modifie-le, fais-en ta version.

> **Où en est le projet :** étape 9 sur 11. Le socle, les règles de placement, les composants, la
> saisie de l’horaire, les sports, l’écran Semaine (proposition, acceptation, déplacement), les
> imprévus (« Ma journée a changé », séance de secours, annulation), l’import d’un fichier de
> calendrier `.ics` et la vue du semestre (trace, semaines serrées, examens, mode examens, bilan du
> dimanche) existent, testés. La page publique (avec Confidentialité et Aide), l’installation sur
> l’écran d’accueil et le mode hors ligne existent aussi. Ne sont pas faits : l’import par lien
> (relais) et la démonstration interactive de la page publique.
> Un PDF d’horaire avec du texte, une capture d’écran ou un PDF qui n’est qu’une image se lisent sur l’appareil, avec un aperçu ;
> ils n’ont été essayés que sur des horaires inventés, et sur une capture d’un vrai horaire (les titres des cases colorées y sont parfois faux).
> « Relier mes appareils » (voir `docs/SYNCHRO.md`) est écrit et testé dans un navigateur avec un faux serveur ;
> il n'a pas encore été essayé sur deux vrais appareils, ni relu par une personne qui connaît la sécurité.

<img src="docs/icone.svg" alt="L’icône VYRA : un V blanc dont la branche droite dépasse la gauche, avec un point jaune, sur fond bleu cobalt" width="96">

## Lancer le projet chez toi

Il faut [Node.js](https://nodejs.org) 22.13 ou plus récent. Aucune clé, aucun compte,
aucun service externe.

```bash
git clone https://github.com/KAANARD-G/VYRA.git && cd VYRA
```

```bash
npm install
```

```bash
npm run dev
```

Ouvre ensuite l’adresse affichée (en général `http://localhost:5173`). La page publique est
à la racine, l’application est sous `/app/`.

## Vérifier que tout va bien

```bash
npm run verifier
```

Cette commande lance le contrôle des types, le lint (qui relève les erreurs de style et de
logique), les tests, la construction du site et la vérification des licences. Les tests dans un
vrai navigateur se lancent à part :

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

## Publier ta propre copie

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/KAANARD-G/VYRA)

Le fichier `netlify.toml` contient déjà la commande de construction, le dossier publié, les
redirections et les en-têtes de sécurité. Le projet n’a besoin d’aucun secret.

**Si tu publies ta copie, prends un autre nom et un autre logo** (surtout sur un store), pour
éviter la confusion avec ce projet. La licence MIT couvre le code, pas la marque.

## Changer le nom, les textes, les couleurs

| Quoi | Où |
|---|---|
| Nom, signature, lien du code, langue, fuseau | `src/personnaliser.ts` |
| Toutes les phrases de l’interface | `src/textes/` |
| Couleurs, polices, tailles, espaces | `src/theme/theme.ts` |

Un changement de nom se fait à un seul endroit. Un test échoue si le nom est écrit en dur ailleurs.

## Structure

```
index.html            page publique (HTML produit à la construction, lisible sans JavaScript)
app/index.html        application
src/
  site/               pages publiques
  app/                écrans, navigation
  composants/         éléments d'interface réutilisables
  marque/             le symbole
  textes/             tous les textes
  theme/              jetons de design et CSS généré
  personnaliser.ts    nom et réglages de base
outils/               construction, licences, règles du code
e2e/                  tests dans un navigateur
public/polices/       Space Grotesk et Inter (licence SIL OFL)
docs/                 décisions, idées, règles de design
netlify.toml          publication
```

`src/placement/` contient les règles de placement (du TypeScript pur, sans React ni réseau).
`src/donnees/` range les profils sur l'appareil, `src/plateforme/` est le seul dossier qui touche
au système (stockage, fichiers). Le format d'export est décrit dans `docs/FORMAT.md`.
`src/import/` lit un fichier de calendrier `.ics` (`ics.ts`) ou un PDF d'horaire avec du texte (`pdf.ts`, `pdf-lecture.ts`), ou une image d'horaire (`ocr.ts`, `image-lecture.ts`), dans le navigateur et le fusionne avec l'horaire (`fusion.ts`).
`src/synchro/` est le moteur de « Relier mes appareils » (chiffrement avec Web Crypto, fusion, liaison par code),
`src/serveur-synchro/` la logique du serveur et `netlify/functions/` son branchement sur Netlify Functions et Blobs.
Pour une copie du projet sans serveur : construis avec `VITE_SYNCHRO=non` (l'option disparaît de l'application)
et, côté Netlify, mets `VYRA_SYNCHRO=non` (la fonction répond « désactivé »).

## Confidentialité et garantie

Aucune donnée personnelle ne quitte l’appareil, sauf si tu relies tes appareils : dans ce cas, des
copies **chiffrées** partent vers un serveur qui ne reçoit jamais la clé (`docs/SYNCHRO.md`). Le site est hébergé par un tiers, qui voit des
informations techniques comme l’adresse IP. Chaque copie publiée par quelqu’un d’autre est sous
la responsabilité de cette personne.

**Le logiciel est fourni sans garantie** (voir `LICENSE`).

## Contribuer, signaler un problème

Voir `CONTRIBUTING.md`. Pour une faille de sécurité, voir `SECURITY.md` : ne l’écris pas dans un
ticket public.

---

*English summary.* VYRA is a free, open source web app for students who work out about three times a
week. It fits the sessions into the gaps of their timetable, travel and shower time included, and
suggests a new slot when a class moves. The person decides, nothing moves without consent. No
account, no ads, no tracking: the timetable stays on the device. Status: step 1 of 11 (foundations),
not usable yet. To run it: Node.js 22.13 or newer, then `git clone`, `npm install`, `npm run dev`.
MIT licensed, **provided without warranty**. If you publish your own copy, please give it another
name and logo.
