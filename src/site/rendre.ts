/**
 * Le HTML de la page publique, produit au moment de la construction.
 * La page est lisible sans JavaScript : tout le texte est déjà dans le HTML.
 * Fonction pure, sans navigateur : le plugin de construction l'appelle.
 */

import { marque } from "../personnaliser.ts";
import { fr } from "../textes/fr.ts";

const ECHAPPEMENTS: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function echapper(texte: string): string {
  return texte.replace(/[&<>"']/g, (c) => ECHAPPEMENTS[c] ?? c);
}

export interface OptionsRendu {
  /** Dossier de publication, avec barre finale : "/" ou "/mon-site/". */
  base: string;
}

export function rendreSite({ base }: OptionsRendu): string {
  const t = fr.site;
  return `<div class="page">
  <header class="colonne entete">
    <a class="logo" href="${echapper(base)}" aria-label="${echapper(t.accueilLibelle)}">${echapper(marque.nom)}.</a>
    <p class="signature">${echapper(marque.signature)}</p>
  </header>
  <main class="colonne principal">
    <h1 class="texte-titre1">${echapper(t.promesse)}</h1>
    <p class="texte-corps accroche">${echapper(t.accroche)}</p>
    <p class="texte-corps secondaire">${echapper(t.statut)}</p>
    <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}">${echapper(t.lienCode)}</a></p>
  </main>
  <footer class="colonne pied">
    <p class="texte-legende secondaire">${echapper(t.description2)} ${echapper(t.licence)}</p>
  </footer>
</div>`;
}
