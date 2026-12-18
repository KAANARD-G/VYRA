/**
 * Mise en page de l'application : la barre d'onglets en bas sur mobile, à gauche dès la tablette
 * (brief, section 7). Le CSS ne peut pas lire une variable dans une règle d'écran : les points de
 * rupture viennent donc des jetons, ici, et ce texte est ajouté au CSS généré.
 */

import { ajouts } from "./theme.ts";

export function cssMiseEnPage(): string {
  const { tablette, bureau } = ajouts.rupture;
  return `.coque {
  min-height: 100dvh;
}

.coque-contenu {
  padding-bottom: calc(var(--taille-onglets) + var(--espace-24));
}

.onglet {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--espace-4);
  min-height: var(--taille-tactile-min);
  color: var(--couleur-inactif);
  text-decoration: none;
  border-top: var(--trace-epaisseur) solid transparent;
}

.onglet-nom {
  color: var(--couleur-texte-secondaire);
}

.onglet[aria-current="page"] {
  color: var(--couleur-actif);
  border-top-color: var(--couleur-actif);
}

.onglet[aria-current="page"] .onglet-nom {
  color: var(--couleur-actif);
  font-weight: 700;
}

.onglets {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  display: flex;
  height: var(--taille-onglets);
  background-color: var(--couleur-fond);
  border-top: var(--filet) solid var(--couleur-ligne);
}

@media (min-width: ${String(tablette)}px) {
  .coque {
    display: grid;
    grid-template-columns: calc(var(--espace-72) + var(--espace-16)) 1fr;
  }

  .coque-contenu {
    padding-bottom: var(--espace-48);
  }

  .onglets {
    position: sticky;
    top: 0;
    bottom: auto;
    flex-direction: column;
    justify-content: flex-start;
    gap: var(--espace-8);
    height: 100dvh;
    padding-top: var(--espace-24);
    border-top: 0;
    border-right: var(--filet) solid var(--couleur-ligne);
  }

  .onglet {
    flex: none;
    width: 100%;
    min-height: var(--taille-bouton);
    padding-block: var(--espace-8);
    border-top: 0;
    border-left: var(--trace-epaisseur) solid transparent;
  }

  .onglet[aria-current="page"] {
    border-left-color: var(--couleur-actif);
  }
}

@media (min-width: ${String(bureau)}px) {
  .ecran.ecran-semaine {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--colonne-laterale);
    column-gap: var(--espace-32);
    align-items: start;
    align-content: start;
  }

  .ecran-semaine-entete {
    grid-column: 1 / -1;
  }

  .ecran-semaine-grille {
    grid-column: 1;
  }

  .ecran-semaine-cote {
    grid-column: 2;
    grid-row: 2;
  }
}`;
}
