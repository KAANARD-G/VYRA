# Travail de nuit (autonome)

Ce fichier suit l'avancement quand la personne dort. Consigne reçue le 2026-12-18 : finir l'étape 3,
puis 4, 5 et 6 dans l'ordre, puis 7, 8 et 9 si tout est solide. Pas d'étape 10 ni 11.
Une branche et une demande de fusion par étape, chaque branche part de la précédente. Aucune fusion,
aucun envoi sur `main`, aucun secret, aucun test affaibli.

## État

| Étape | Branche | Demande de fusion | État |
|---|---|---|---|
| 3 Composants | `claude/laughing-dirac-2xrcr2` | n° 7 (vers `main`) | fini, testé, ouverte, non fusionnée |
| 4 Horaire | `claude/etape-4-horaire` | n° 8 (vers `main`, contient aussi l'étape 3) | fini, testé, ouverte, non fusionnée |
| 5 Semaine | `claude/etape-5-semaine` | n° 9 (vers `main`, contient les étapes 3 et 4) | fini, testé, ouverte, non fusionnée |
| 6 Imprévus | `claude/etape-6-imprevus` | n° 10 (vers `main`, contient les étapes 3 à 5) | fini, testé, ouverte, non fusionnée |
| 7 Import (fichier .ics) | `claude/etape-7-import` | n° 11 (vers `main`, contient les étapes 3 à 6) | fichier fini, testé, ouverte, non fusionnée ; lien et relais pas faits |
| 8 Semestre | `claude/etape-8-semestre` | n° 12 (vers `main`, contient les étapes 3 à 7) | fini, testé, ouverte, non fusionnée |
| 9 Site et PWA | `claude/etape-9-pwa` | n° 13 (vers `main`, contient les étapes 3 à 8) | installation et hors ligne finis et testés, ouverte, non fusionnée ; démonstration pas faite |

## Contrôle automatique GitHub (relevé le 18 décembre)

- « Types, lint, tests, construction, licences » : vert sur les demandes n° 7 à 13.
- « Tests dans Chromium, Firefox et WebKit » : vert sur les n° 7, 8 et 9, **rouge sur les n° 10 à 13**.
  Il ne reste que 4 échecs sur 423, tous dans WebKit, tous le même test : `e2e/imprevus.spec.ts`, « accessibilité des
  imprévus » (mobile et ordinateur, sombre et clair). Chromium et Firefox passent.
- Cause lue dans le journal GitHub : WebKit écrit dans la console « The resource …/polices/space-grotesk-700.woff2 was
  preloaded using link preload but not used within a few seconds » (idem pour `inter-variable.woff2`). Le test échoue
  parce qu'il refuse toute alerte de console (`e2e/surveiller.ts`). Ce test est le seul à installer l'horloge simulée
  (`page.clock.install`) et le plus long : l'alerte arrive quelques secondes après le chargement.
- Cause trouvée et réglée (18 décembre, après la nuit) : j'ai installé WebKit dans le conteneur et reproduit. Le
  préchargement des polices faisait télécharger chaque police deux fois dans WebKit. Je l'ai retiré (voir DECISIONS).
  WebKit en local : 141 tests sur 141. Le correctif est sur la branche `claude/design-final` ; les demandes n° 10 à 12
  restent rouges tant qu'elles ne le contiennent pas.

## Version finale publiée (18 décembre)

- Branche `claude/design-final` (contient les étapes 3 à 9, le nouveau design de la semaine et la fin du
  préchargement des polices). Pas de demande de fusion ouverte pour elle.
- Publiée en production sur le projet Netlify `vyra-planificateur-sportif` par envoi direct (sans passer par `main`),
  déploiement `6b24fe1a471704467e47c692`, état « ready », contrôle des secrets propre (152 fichiers).
- Pas vérifié : la page en ligne elle-même. Le projet demande une connexion à l'équipe Netlify (SSO) pour tout le
  monde, et mon conteneur n'a pas le droit d'ouvrir ce site. Le prochain déploiement lié à `main` remplacera cette version.

## Pour reprendre si la session s'arrête

1. `git fetch`, puis lire `git log` de la dernière branche de ce tableau.
2. Relire `docs/DECISIONS.md` (dernières lignes) et ce fichier.
3. `npm run verifier`, puis `VYRA_CHROMIUM=/opt/pw-browsers/chromium npm run test:e2e`.
4. Redonner à Claude le brief et la charte (`docs/prive/` n'est pas dans le dépôt).

## Journal

### Étape 3 (composants)
- Fait : texte, bouton, champ, ligne, semaine, trace, icône, galerie `/app/#composants` (absente de la production).
- Testé : `npm run verifier`, 32 tests navigateur (Chromium) dont axe WCAG 2.2 AA sans erreur.
- Pas testé : Safari iPhone, Firefox et WebKit en local (seulement sur GitHub).

### Étape 4 (horaire)
- Fait : profils locaux sur l'appareil, saisie de l'horaire (grille + formulaire + liste), export et import `.vyra.json`
  (voir `docs/FORMAT.md`), navigation à quatre onglets, thème clair / sombre enregistré.
- Testé : `npm run verifier` (452 tests unitaires), 58 tests navigateur (Chromium) : saisie, copie, rechargement,
  export puis import dans un contexte neuf, fichiers refusés, axe, débordement à 200 %, cibles de 48.
- Pas testé : écran tactile réel (glissement sur la grille), Safari iPhone, saisie d'heure sur iOS.
- Choix : voir les lignes « Étape 4 » de `docs/DECISIONS.md`.

### Étape 5 (sports et semaine)
- Fait : écran Sports (liste de départ, priorité, durée, fois, trajet, moments), écran Semaine (phrase d'état, grille,
  liste des séances, accepter, faite, sauter, déplacer, remettre en proposition), changement de semaine (boutons,
  clavier, glissement), « Pour commencer », exemple, deux colonnes dès 1200 px, hors ligne.
- Testé : `npm run verifier` (516 tests unitaires), 85 tests navigateur (Chromium) dont axe WCAG 2.2 AA sur la semaine
  vide, avec propositions, détail ouvert et déplacement avec avertissement, en 2 tailles et 2 thèmes.
- Pas testé : écran tactile réel (glissement), Safari iPhone, saisie d'heure iOS, états examens, vacances et horaire
  périmé dans le navigateur (testés seulement en unitaire : aucun écran ne les saisit encore).
- Choix : lignes « Étape 5 » de `docs/DECISIONS.md`.

### Étape 6 (imprévus)
- Fait : « Ma journée a changé » (un cours a bougé, je n'ai plus le temps, je suis fatigué, je saute), replacement avec la
  meilleure place puis deux autres, séance de secours (20 minutes, plein écran, minuteur calculé avec l'heure),
  annulation pendant 4 secondes, retour à la place d'avant depuis le détail, phrase d'état « touche un cours ».
- Testé : `npm run verifier` (543 tests unitaires), 103 tests navigateur (Chromium) dont 18 pour les imprévus : les
  quatre choix, les deux cas du cours déplacé (séance touchée, séance intacte, retour la semaine suivante), annulation
  et sa disparition après 4 secondes, minuteur avec horloge simulée, axe WCAG 2.2 AA en 2 tailles et 2 thèmes.
- Corrigé en route : le texte rouge d'un bloc en conflit n'atteignait pas 4,5 à 1 ; un seul conflit est dessiné en rouge.
- Pas testé : écran tactile réel, Safari iPhone, verrouillage d'écran pendant la séance de secours (le minuteur est
  calculé avec l'heure, testé seulement avec une horloge simulée), maintien de l'écran allumé (Screen Wake Lock).
- Choix : lignes « Étape 6 » de `docs/DECISIONS.md`. Le moins sûr : deux touches pour voir la place, une de plus pour la choisir.

### Étape 7 (import d'un fichier .ics)
- Fait : lecture d'un fichier `.ics` dans le navigateur (cours qui se répètent, exceptions, cours déplacés, annulations,
  fuseaux, journées entières), aperçu avant d'enregistrer, examens proposés, vacances et journées d'examen choisies,
  remplacement des cours venus d'un fichier sans toucher à ceux saisis à la main. Écran `#/importer`, lien depuis Profil.
- Testé : `npm run verifier` (583 tests unitaires dont 27 pour l'import), 112 tests navigateur (Chromium) dont 9 pour
  l'import : de l'aperçu à la semaine, ré-import, décocher un examen, trois refus (pas un calendrier, vide, plus de 2 Mio),
  le contenu du fichier jamais répété dans une erreur, aucun appel réseau externe, axe WCAG 2.2 AA en 2 tailles et 2 thèmes.
  Captures lues : mobile et ordinateur, sombre et clair.
- Corrigé en route : le retour au profil était un grand bouton ; c'est maintenant le même lien que dans Horaire.
- Pas fait : **import par lien et relais Netlify** (voir `docs/DECISIONS.md`, dernière ligne « Étape 7 »).
- Pas testé : vrai fichier exporté par un vrai calendrier (Google, Apple, Outlook, PDF d'école converti), car aucun vrai horaire
  n'a le droit d'entrer dans le dépôt ; des fichiers inventés qui suivent le format sont testés. Safari iPhone : le choix
  de fichier dépend du système.

### Étape 8 (semestre)
- Fait : écran Semestre (phrase d'état, trace de la place libre sur 20 semaines au plus, semaines serrées, examens),
  mode examens (« Alléger ces semaines » : 0 à 3 séances gardées, reprise en douceur, « Remettre le rythme normal »),
  bilan du dimanche sur Semaine, case « C'est un examen » dans Horaire, notes « Semaine allégée » et « Reprise en douceur » sur Semaine.
- Testé : `npm run verifier` (617 tests unitaires dont 34 pour le semestre et les allègements, avec les valeurs de
  contrôle du brief : 700 minutes de place, 340 avec deux examens), 122 tests navigateur (Chromium) dont 9 pour le semestre :
  les états vides, la trace, la liste des semaines serrées, le choix du minimum, l'allègement et sa trace sur Semaine,
  le défaire, un rechargement, le bilan du dimanche (garder, alléger), un examen saisi à la main, axe WCAG 2.2 AA en
  2 tailles et 2 thèmes. Captures lues : mobile et ordinateur, sombre et clair.
- Mesuré : le calcul de 20 semaines prend moins de 50 ms ici (9 ms pour 6 semaines). Pas mesuré sur un téléphone.
- Pas fait : saisie des vacances à la main (elles viennent de l'import), lien d'une ligne du semestre vers la semaine
  correspondante (l'écran Semaine ne se règle pas par l'adresse).
- Pas testé : écran tactile réel, Safari iPhone, bilan sur plusieurs dimanches de suite, changement d'heure pendant une semaine allégée.
- Choix : lignes « Étape 8 » de `docs/DECISIONS.md`. Les moins sûrs : le filet de la trace reste au rythme normal,
  « Alléger la semaine prochaine » = une séance de moins.

### Étape 9 (site public et PWA)
- Fait : application installable (manifeste, 3 icônes PNG, icône de l'écran d'accueil iPhone), hors ligne (service worker
  écrit à la construction), page publique complète (promesse, bouton, trois étapes, code ouvert, 5 questions), pages
  Confidentialité et Aide.
- Testé : `npm run verifier` (620 tests unitaires), 141 tests navigateur (Chromium) dont 3 pour l'installation et le hors
  ligne (manifeste et icônes servis, service worker sans adresse externe, ouverture sans réseau avec données et polices
  retrouvées, aucune requête hors du site) et 16 pour le site public (lecture sans JavaScript, FAQ, liens, axe WCAG 2.2 AA
  sur 3 pages × 2 tailles × 2 thèmes). Captures lues. Lighthouse (téléphone, 4G lente simulée, hors du dépôt) :
  page publique 100 / 100 / 100 / 100 ; application 98 en performance, 100 en accessibilité, 100 en bonnes pratiques
  (le SEO de l'application est 54 à dessein : elle est en `noindex`) ; interactive en 2,2 s.
- Corrigé en route : sans réseau, l'application ne s'ouvrait pas à cause de `Vary: Origin` (voir DECISIONS).
- Pas fait : **démonstration interactive de la page publique** (voir DECISIONS), import par lien et relais (étape 7).
- Pas testé : installation sur un vrai iPhone et un vrai Android, Safari iOS hors ligne (WebKit a ses limites de
  stockage), mise à jour du service worker entre deux versions, Firefox et WebKit en local (ils tournent sur GitHub).
- Choix : lignes « Étape 9 » de `docs/DECISIONS.md`.
