# Décisions

Une ligne par choix : la date, ce qu'on a décidé, pourquoi. Les plus récentes en bas.

| Date | Décision | Raison |
|---|---|---|
| 2026-12-18 | Dépôt public sous licence MIT, nom « KAANARD-G » dans `LICENSE` | Le brief demande un dépôt public dès le premier jour. Le pseudo est déjà public (propriétaire du dépôt). À changer avant une large diffusion si un autre nom est préféré. |
| 2026-12-18 | Premier commit directement sur `main` (licence, README court, `.gitignore`), le reste par branche et demande de fusion | Le dépôt était vide : il faut une branche `main` pour que Netlify publie et pour qu'une demande de fusion existe. Autorisé par la personne. |
| 2026-12-18 | Commits avec l'adresse `noreply` de GitHub | L'adresse e-mail personnelle ne doit pas devenir publique, elle resterait dans l'historique git. |
| 2026-12-18 | Brief et charte hors du dépôt public, dans `docs/prive/` (ignoré par git) | Défaut du brief. Les règles utiles sont résumées dans `CLAUDE.md` et `docs/DESIGN.md`. Les sessions de travail dans le cloud sont effacées à leur fin : il faut redonner les deux fichiers à chaque nouvelle session. |
| 2026-12-18 | TypeScript 6.0.3 et non 7.1.2 | `typescript-eslint` 8.76.0 (le lint) déclare ne pas supporter TypeScript 6.1 ou plus (dépendance de pair `<6.1.0`). À revoir quand il supportera la version 7. |
| 2026-12-18 | Node 22.13 ou plus | Minimum demandé par ESLint 10. Vite 8 demande 22.12, Vitest 5 demande 22.12. |
| 2026-12-18 | Vite 8 : option `rolldownOptions`, imports écrits avec extension (`.ts`, `.tsx`) | `rollupOptions` est marqué obsolète en Vite 8 ; Vite annonce que le chargement natif de la configuration deviendra le défaut et refuse les imports sans extension. |
| 2026-12-18 | La page publique est du HTML produit à la construction (plugin `outils/plugin-vyra.ts`), pas une page React | Le brief demande une page lisible sans JavaScript et bien référencée. Une page React est vide sans JavaScript. La démonstration (étape 9) sera le seul bloc React, chargé à la demande. |
| 2026-12-18 | Polices copiées dans `public/polices/` depuis les paquets `@fontsource` (SIL OFL 1.1), sans dépendance | « Hébergées dans le projet, sans appel à Google Fonts ». Seul le sous-ensemble latin est gardé : il couvre le français (œ, apostrophe typographique). Inter est en police variable (un seul fichier pour 400, 500, 600). |
| 2026-12-18 | Le CSS du thème est généré depuis `theme.ts` et servi comme fichier, pas écrit dans la page | La CSP (`netlify.toml`) refuse les styles en ligne. Une seule source de vérité pour les valeurs. |
| 2026-12-18 | Tailles de texte, espaces et hauteurs en `rem` ; rayons, traits et contours en `px` | Le texte doit suivre le réglage de taille du navigateur (jusqu'à 200 %). Un trait de 3 px doit rester un trait de 3 px. |
| 2026-12-18 | Ajouts à `theme.ts`, séparés des jetons de la charte : rôle `inactif` (Slate Grey, p. 8), rôle `logo` (p. 5), approche du logo (p. 4 et 24), points de rupture 768 et 1200 et grille (p. 12), 66 caractères (p. 12), focus (p. 16), courbes de mouvement et fondu de 120 ms (p. 21) | La charte écrit ces règles en texte mais pas dans ses jetons. Le CSS ne peut pas lire une variable dans une règle d'écran : les points de rupture doivent être des jetons. Les jetons de la page 23 sont copiés sans changement. |
| 2026-12-18 | Aperçus et branches non indexés par les moteurs de recherche si la variable `CONTEXT` n'est pas `production` | Demandé par le brief. La variable `CONTEXT` est celle de Netlify : à confirmer dans sa documentation (non lue ici). Sur un autre hébergeur, sans cette variable, le site reste indexable. |
| 2026-12-18 | L'application a `noindex` | Elle n'a pas de contenu public à référencer. |
| 2026-12-18 | Tests de règles du code : aucune couleur ni longueur en dur, nom de la marque à un seul endroit | Demandé par le brief. Limite connue : un nombre dans un style en ligne (`style={{ width: 20 }}`) n'est pas détecté. |
| 2026-12-18 | Versions des actions GitHub : `@v6` | D'après une recherche (sources non officielles) ; à confirmer par Dependabot, qui propose les mises à jour. |
| 2026-12-18 | Horaire de la première personne testée : un PDF avec les cours et leurs heures. Pas d'import de PDF dans le périmètre actuel | La saisie rapide devient le chemin principal. L'import de PDF est noté dans `docs/IDEES.md`. |
