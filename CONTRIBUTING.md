# Contribuer à VYRA

Merci de t'intéresser au projet. Il est petit, il reste volontairement simple, et tu peux le
reprendre sans demander la permission : le code est sous licence MIT.

## Signaler un problème

Ouvre un ticket sur GitHub (onglet « Issues »). Dis ce que tu as fait, ce que tu attendais, ce que
tu as vu, et ton navigateur ou ton téléphone.

**Ne mets jamais dans un ticket** ton vrai horaire, un lien de calendrier ou une capture qui les
montre : un lien de calendrier donne accès à ton horaire. Invente un exemple.

Pour une faille de sécurité, ne passe pas par un ticket public : voir `SECURITY.md`.

## Proposer une modification

1. Fais une copie du dépôt (« Fork ») et crée une branche.
2. Lance le projet : `npm install` puis `npm run dev` (Node 22.13 ou plus).
3. Fais ta modification, petite et ciblée. Les noms de fichiers, de fonctions et les textes sont en
   français.
4. Lance `npm run verifier` : types, lint, tests, construction, licences. Tout doit passer.
5. Ouvre une demande de fusion (« Pull request ») et explique le changement en quelques phrases.

Chaque demande est relue et approuvée à la main. Une demande venue de l'extérieur ne publie rien
toute seule.

## Les règles qui comptent

- **VYRA propose, la personne décide.** Rien ne se déplace sans accord.
- **Aucune donnée personnelle ne quitte l'appareil.** Pas de statistiques, pas de traceur, pas de
  service externe sans discussion préalable.
- **Pas de nouvelle dépendance à la légère.** Chacune doit avoir une licence compatible avec MIT (pas
  de GPL ni d'AGPL) et être entretenue. `npm run licences` le vérifie.
- **Le design suit `docs/DESIGN.md`** : aucune couleur, taille ou marge écrite en dur (tout vient de
  `src/theme/theme.ts`), pas de dégradé, d'ombre, d'emoji ni de carte arrondie.
- **Les règles de placement** (étape 2) ont des cas de contrôle exacts. Si un test échoue, on
  corrige le code, pas la valeur attendue.
- **Des données inventées seulement** dans les exemples et les tests.
- Si tu proposes une idée qui sort du périmètre (notes, devoirs, chat, calories…), écris-la dans
  `docs/IDEES.md`.

## Faire ta propre version

Change le nom dans `src/personnaliser.ts`, les phrases dans `src/textes/`, les couleurs dans
`src/theme/theme.ts`. Prends un autre nom et un autre logo si tu publies ta copie.
