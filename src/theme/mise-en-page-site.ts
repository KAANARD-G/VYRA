/**
 * Mise en page et mouvement de la page publique (accueil, Confidentialité, Aide). Comme pour l'application,
 * le CSS ne peut pas lire une variable dans une règle d'écran : les points de rupture viennent des jetons, ici.
 *
 * Deux plans de couleur seulement : le fond de la page et la surface (page 6 : une surface se détache par son ton,
 * deux niveaux au maximum). Pas d'ombre, pas de flou, pas de dégradé. Le seul mouvement est le dessin de la
 * semaine : un cours glisse (700 ms), la séance trouve une autre place (700 ms). Si le téléphone demande moins
 * d'animations, tout devient un fondu (page 21).
 */

import { ajouts } from "./theme.ts";

export function cssSite(): string {
  const { tablette, bureau } = ajouts.rupture;
  return `/* ---------- page publique : titres, plans, dessin de la semaine ---------- */

/* L'accueil seul est sur le fond de l'énergie (citron en clair). Les pages de texte restent sur le fond de lecture. */
.page-accueil {
  background-color: var(--couleur-fond-accueil);
  --couleur-surface: var(--couleur-fond-accueil);
  --couleur-texte-secondaire: var(--couleur-texte-secondaire-accueil);
}

.vitrine {
  background-color: var(--couleur-surface);
  border-bottom: var(--filet) solid var(--couleur-ligne-accueil);
}

.vitrine-contenu {
  display: flex;
  flex-direction: column;
  gap: var(--espace-48);
  padding-block: var(--espace-48) var(--espace-72);
}

.vitrine-titre,
.page-titre {
  margin: 0;
  max-width: none;
  font-family: var(--police-titre);
  font-weight: 700;
  line-height: var(--vitrine-interligne);
  letter-spacing: var(--vitrine-approche);
}

.vitrine-titre {
  font-size: var(--vitrine-titre-taille);
}

.page-titre {
  font-size: var(--vitrine-page-taille);
}

.vitrine-ligne {
  display: block;
}

.vitrine-corps {
  display: flex;
  flex-direction: column;
  gap: var(--espace-48);
}

.vitrine-texte {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--espace-24);
}

.vitrine-semaine {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--espace-8);
}

.vitrine-plan {
  padding: var(--espace-16);
  background-color: var(--couleur-fond);
  border: var(--filet) solid var(--couleur-ligne-accueil);
}

.hero-semaine {
  display: block;
  width: 100%;
  height: auto;
  font-family: var(--police-texte);
}

.hero-texte {
  fill: var(--couleur-texte-secondaire);
}

.hero-filet {
  stroke: var(--couleur-ligne);
  stroke-width: 1;
}

.hero-cours {
  fill: var(--couleur-cours);
  stroke: var(--couleur-texte-secondaire);
  stroke-width: 1;
  transform-box: fill-box;
}

.hero-sport {
  fill: var(--couleur-prochaine);
  stroke: var(--couleur-fond);
  stroke-width: 1;
  transform-box: fill-box;
}

.hero-hachure {
  stroke: var(--couleur-texte);
}

/* Séance sans place : hachures et trait épais dans la couleur du texte, jamais une couleur seule. */
.hero-conflit {
  fill: url(#hero-hachure);
  stroke: var(--couleur-texte);
  stroke-width: 3;
  opacity: 0;
}

@keyframes hero-cours-glisse {
  from {
    transform: translate(-100%, -100%);
  }
  to {
    transform: translate(0, 0);
  }
}

@keyframes hero-sport-glisse {
  from {
    transform: translate(-100%, -500%);
  }
  to {
    transform: translate(0, 0);
  }
}

@keyframes hero-conflit-signal {
  0% {
    opacity: 0;
  }
  8%,
  62% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes hero-fondu {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.hero-cours-mobile {
  animation: hero-cours-glisse var(--duree-deplacement) var(--courbe-deplacement) var(--duree-deplacement) both;
}

.hero-conflit {
  animation: hero-conflit-signal calc(var(--duree-deplacement) * 1.8) linear calc(var(--duree-deplacement) * 2) both;
}

.hero-sport {
  animation: hero-sport-glisse var(--duree-deplacement) var(--courbe-deplacement) calc(var(--duree-deplacement) * 3.2) both;
}

@media (prefers-reduced-motion: reduce) {
  .hero-cours-mobile,
  .hero-sport {
    animation: hero-fondu var(--duree-deplacement) linear both;
  }

  .hero-conflit {
    animation: none;
  }
}

/* Le point final des titres : le point de la marque, en bleu. */
.point {
  color: var(--couleur-actif);
}

/* Bande de mesures : trois chiffres, un filet bleu au-dessus, comme un relevé. */
.mesures {
  display: flex;
  flex-direction: column;
  gap: var(--espace-24);
  margin: 0;
  padding: 0;
  list-style: none;
}

.mesure {
  display: flex;
  flex-direction: column;
  gap: var(--espace-4);
  padding-top: var(--espace-16);
  border-top: var(--trace-epaisseur) solid var(--couleur-actif);
}

.mesure-valeur {
  font-family: var(--police-texte);
  font-weight: 500;
  font-size: var(--vitrine-chiffre-taille);
  line-height: 1;
  letter-spacing: var(--vitrine-approche);
}

/* Le manifeste : une phrase très grande, puis une ligne de texte. */
.manifeste {
  display: flex;
  flex-direction: column;
  gap: var(--espace-24);
  padding-block: var(--espace-72);
}

.manifeste-titre {
  margin: 0;
  max-width: none;
  font-family: var(--police-titre);
  font-weight: 700;
  font-size: var(--vitrine-manifeste-taille);
  line-height: var(--vitrine-interligne);
  letter-spacing: var(--vitrine-approche);
}

/* Une bande de lecture, bord à bord : blanche en clair, bleu foncé en sombre. */
.bande {
  background-color: var(--couleur-bande-accueil);
  border-block: var(--filet) solid var(--couleur-ligne-accueil);
}

.bande-contenu {
  display: flex;
  flex-direction: column;
  gap: var(--espace-16);
  padding-block: var(--espace-48);
  max-width: var(--largeur-texte);
}

.etape-numero {
  color: var(--couleur-actif);
}

/* Pages de texte : un titre à gauche, le texte à droite, un filet entre deux rubriques. */
.rubrique {
  display: flex;
  flex-direction: column;
  gap: var(--espace-16);
  padding-top: var(--espace-24);
  border-top: var(--filet) solid var(--couleur-ligne);
}

.rubrique-texte {
  display: flex;
  flex-direction: column;
  gap: var(--espace-16);
  max-width: var(--largeur-texte);
  margin: 0;
}

.rubrique-questions {
  gap: 0;
}

@media (min-width: ${String(tablette)}px) {
  .mesures {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: var(--espace-32);
  }

  .vitrine-contenu {
    padding-block: var(--espace-72);
  }

  .section-large .etapes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: var(--espace-32);
  }

  .rubrique,
  .bande-contenu {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    column-gap: var(--espace-32);
    align-items: start;
  }

  .bande-contenu {
    max-width: none;
  }
}

@media (min-width: ${String(bureau)}px) {
  .vitrine-corps {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    column-gap: var(--espace-72);
    align-items: start;
  }
}`;
}
