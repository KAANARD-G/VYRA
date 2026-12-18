# Règles de design

Résumé de la charte graphique pour celles et ceux qui n'ont pas le PDF. Les valeurs exactes sont
dans `src/theme/theme.ts` : en cas de doute, c'est lui qui fait foi.

## L'idée

Toute l'identité tient en trois éléments : une base horizontale, une ligne brisée qui la
traverse, un point qui dit où l'on se trouve. Un plan tombe, un autre le remplace.

## Couleurs

Trois couleurs de marque : Midnight Navy `#03203D` (le fond), Léman Blue `#639CC5` (le sport et
l'action principale), Vital Red `#EB2F33` (ce qui ne rentre plus, rien d'autre).

- Thème sombre par défaut. Le thème clair suit le réglage du téléphone.
- Les composants appellent des rôles (`fond`, `action`, `texte`), jamais les couleurs de marque.
- Un écran porte un seul signal rouge. S'il y a deux conflits, on montre le plus proche et on
  annonce l'autre en texte.
- Le rouge ne sert ni à décorer, ni à colorer un bouton courant, ni à remplir un écran.
- Trois états suffisent pour la place : il y a de la place (bleu), c'est juste (blanc, ou Navy en
  thème clair), ça ne rentre pas (rouge). La position du point les répète : jamais la couleur seule.
- Les gris sont tous bleutés. Aucun gris neutre, aucun noir pur.
- Une surface se détache par son ton, pas par une ombre. Deux niveaux au maximum.
- Contraste : 4,5 au minimum pour un texte courant, 3 pour un grand texte (24 px et plus, ou 19 px
  en gras) et pour une icône utile. Un test vérifie les rôles de texte dans les deux thèmes.
- Interdits : blanc sur Léman Blue, Léman Blue en texte sur blanc, rouge sur Léman Blue.

## Logo et symbole

Le logo s'écrit « VYRA. » en Space Grotesk Bold, approche −0,03 em, d'une seule couleur. Dans une
phrase, on écrit VYRA sans point. Le symbole est un V dont la branche droite dépasse la gauche, avec
un point. Ils ne se collent jamais (c'est l'un ou l'autre), ne s'inclinent pas, n'ont ni ombre ni
dégradé. Taille minimale : 64 px pour le logo, 16 px pour le symbole. Le logo apparaît au lancement,
pas en tête de chaque écran. Le point peut passer en rouge sur l'icône de l'application seulement.

## Typographie

Space Grotesk Bold (700) pour les titres, toujours en bas de casse avec une majuscule initiale.
Inter pour le reste : Regular 400 pour lire, Semibold 600 pour agir, Medium 500 pour compter.
Les chiffres sont toujours en Inter Medium, à chasse fixe (classe `.chiffres`). Neuf styles seulement
(`texte-chiffre-xl`, `texte-chiffre-m`, `texte-titre1`, `texte-titre2`, `texte-titre3`, `texte-corps`,
`texte-corps-fort`, `texte-legende`, `texte-onglet`). Texte aligné à gauche, jamais centré sur
plusieurs lignes, 66 caractères au maximum par ligne, lisible à 200 %.

## Espace et formes

Deux formes seulement : des angles nets (rayon 0) et un cercle plein. Boutons et champs : rayon 4.
Pas d'espacement : 4, 8, 12, 16, 24, 32, 48, 72. 8 dans un groupe, 24 entre deux groupes, 48 entre
deux sections. Zone tactile minimale : 48 × 48. On n'empile pas de cartes arrondies : des listes avec
filets, ou des aplats bord à bord.

## Mouvement

Le mouvement explique un changement d'état, sinon on l'enlève. Appui sur un bouton : 100 ms, linéaire,
changement de ton sans agrandissement. Séance déplacée : 700 ms, le bloc glisse. Si le téléphone
demande moins d'animations, tout devient un fondu de 120 ms.

## Voix

On tutoie. Phrases de moins de douze mots. Pas de point d'exclamation, pas de jargon sans
explication. « Ta muscu ne rentre plus. Vendredi 12:15 ? » et non « Oups, tu as raté ta séance ! ».

## Vérifier un écran

1. La première chose lue est une phrase utile.
2. On repère le sport en une seconde.
3. Le rouge signale une seule chose, ou n'apparaît pas.
4. Tout tient en français avec un texte agrandi à 200 %.
5. L'écran reste compréhensible en noir et blanc.
6. Les états vide, chargement, erreur et hors ligne existent.
7. Aucun des réflexes à éviter (voir `CLAUDE.md`). Test : cacher le logo. Si l'écran pourrait
   appartenir à une autre application, il faut le reprendre.

## Page publique

L'accueil, Confidentialité et Aide suivent la charte avec trois choix propres à une page de présentation :

- **Plans de couleur.** Le haut de page et la bande « Ton horaire reste chez toi » sont sur la surface, le reste sur le fond.
  Le dessin est posé sur le fond, entouré d'un filet. Jamais plus de deux niveaux, jamais d'ombre ni de flou.
- **Grands titres.** Les titres de la page publique sont plus grands que les styles de l'application (jetons `ajouts.vitrine`).
  Texte à gauche, une rubrique = un titre à gauche et un texte à droite.
- **Un seul mouvement**, le dessin de la semaine : un cours glisse, la séance prévue passe en conflit (un seul signal rouge),
  puis elle glisse vers une autre place. Une fois, jamais en boucle. Moins d'animations demandées : fondu, sans signal rouge.
