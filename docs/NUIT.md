# Travail de nuit (autonome)

Ce fichier suit l'avancement quand la personne dort. Consigne reçue le 2026-12-18 : finir l'étape 3,
puis 4, 5 et 6 dans l'ordre, puis 7, 8 et 9 si tout est solide. Pas d'étape 10 ni 11.
Une branche et une demande de fusion par étape, chaque branche part de la précédente. Aucune fusion,
aucun envoi sur `main`, aucun secret, aucun test affaibli.

## État

| Étape | Branche | Demande de fusion | État |
|---|---|---|---|
| 3 Composants | `claude/laughing-dirac-2xrcr2` | à ouvrir | en cours de finition |

## Pour reprendre si la session s'arrête

1. `git fetch`, puis lire `git log` de la dernière branche de ce tableau.
2. Relire `docs/DECISIONS.md` (dernières lignes) et ce fichier.
3. `npm run verifier`, puis `VYRA_CHROMIUM=/opt/pw-browsers/chromium npm run test:e2e`.
4. Redonner à Claude le brief et la charte (`docs/prive/` n'est pas dans le dépôt).

## Journal
