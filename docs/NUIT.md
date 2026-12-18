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
