# Licences tierces

Le code de VYRA est sous licence MIT (voir `LICENSE`). Ce projet s'appuie sur les éléments
suivants, qui gardent leur propre licence.

## Polices (fichiers copiés dans `public/polices/`)

| Police | Licence | Texte de la licence |
|---|---|---|
| Space Grotesk, © 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) | SIL Open Font License 1.1 | `public/polices/OFL-space-grotesk.txt` |
| Inter, © 2016 The Inter Project Authors (https://github.com/rsms/inter) | SIL Open Font License 1.1 | `public/polices/OFL-inter.txt` |

Les fichiers viennent des paquets npm `@fontsource/space-grotesk` et `@fontsource-variable/inter`
(sous-ensemble latin). Les polices peuvent être intégrées à l'application.

## Icônes

Les icônes sont celles de Phosphor (https://phosphoricons.com, licence MIT), style Regular, par le
paquet npm `@phosphor-icons/react`. Seules les icônes utilisées sont livrées avec l'application.

## Dépendances

La liste complète, avec les versions exactes, est dans `package-lock.json`.
`npm run licences` vérifie la licence de chaque paquet installé : les licences permissives
(MIT, ISC, BSD, Apache-2.0…) passent, GPL et AGPL sont refusées, MPL-2.0 est signalée.

| Paquet | Rôle | Licence |
|---|---|---|
| react, react-dom | Interface | MIT |
| pdfjs-dist (pdf.js, Mozilla) | Lecture du texte d'un horaire en PDF, sur l'appareil, chargée seulement à l'import d'un PDF | Apache-2.0 |
| tesseract.js et tesseract.js-core | Reconnaissance de texte dans une image d'horaire, sur l'appareil, chargée seulement à l'import d'une image | Apache-2.0 |
| @tesseract.js-data/fra | Données de langue française pour cette reconnaissance (modèle `tessdata_best`, Apache-2.0 ; le paquet npm est sous licence MIT) | MIT, Apache-2.0 |
| @phosphor-icons/react | Icônes (livrées avec l'application, seulement celles utilisées) | MIT |
| vite, @vitejs/plugin-react | Outil de construction (développement) | MIT |
| typescript | Contrôle des types (développement) | Apache-2.0 |
| vitest | Tests (développement) | MIT |
| fast-check, pure-rand | Tests sur des horaires tirés au hasard (développement) | MIT |
| @playwright/test | Tests dans un navigateur (développement) | Apache-2.0 |
| @axe-core/playwright, axe-core | Contrôle d'accessibilité dans les tests (développement) | MPL-2.0, voir plus bas |
| eslint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, globals | Lint (développement) | MIT |
| @types/node, @types/react, @types/react-dom | Types (développement) | MIT |

### À signaler : MPL-2.0

`lightningcss` (et ses fichiers propres à chaque système) est sous licence MPL-2.0. C'est une
dépendance de Vite, utilisée seulement pendant la construction du site : elle n'est pas livrée avec
le site. La MPL-2.0 est compatible avec MIT comme dépendance ; elle impose seulement de partager les
modifications faites aux fichiers de ce paquet, que nous ne modifions pas.

`axe-core` et `@axe-core/playwright` (contrôle d'accessibilité) sont aussi sous MPL-2.0. Ils ne servent
que dans les tests du navigateur (`e2e/`), jamais dans le site livré. Même raisonnement : dépendance
non modifiée, compatible avec MIT.
