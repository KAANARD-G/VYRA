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

function entete(base: string): string {
  return `<header class="colonne entete">
    <a class="logo" href="${echapper(base)}" aria-label="${echapper(fr.site.accueilLibelle)}">${echapper(marque.nom)}.</a>
    <p class="signature">${echapper(marque.signature)}</p>
  </header>`;
}

function pied(base: string): string {
  const t = fr.site;
  return `<footer class="colonne pied">
    <nav class="pied-liens" aria-label="${echapper(t.pied)}">
      <a href="${echapper(base)}confidentialite/">${echapper(t.lienConfidentialite)}</a>
      <a href="${echapper(base)}aide/">${echapper(t.lienAide)}</a>
      <a href="${echapper(marque.lienCode)}">${echapper(t.lienCode)}</a>
    </nav>
    <p class="texte-legende secondaire">${echapper(t.description2)} ${echapper(t.licence)}</p>
  </footer>`;
}

/** Les sections d'une page de texte (Confidentialité, Aide) : un titre, un paragraphe. */
function sections(liste: readonly { readonly titre: string; readonly texte: string }[]): string {
  return liste
    .map((section) => `<section class="section">
      <h2 class="texte-titre2">${echapper(section.titre)}</h2>
      <p class="texte-corps">${echapper(section.texte)}</p>
    </section>`)
    .join("\n    ");
}

export function rendreSite({ base }: OptionsRendu): string {
  const t = fr.site;
  const etapes = t.etapes.liste
    .map((etape) => `<li>
        <h3 class="texte-titre3">${echapper(etape.titre)}</h3>
        <p class="texte-corps">${echapper(etape.texte)}</p>
      </li>`)
    .join("\n      ");
  const questions = t.faq.liste
    .map((q) => `<details class="question">
        <summary class="texte-corps-fort">${echapper(q.q)}</summary>
        <p class="texte-corps">${echapper(q.r)}</p>
      </details>`)
    .join("\n      ");
  return `<div class="page">
  ${entete(base)}
  <main class="colonne principal">
    <section class="presentation">
      <h1 class="texte-titre1">${echapper(t.promesse)}</h1>
      <p class="texte-corps accroche">${echapper(t.accroche)}</p>
      <p><a class="bouton-site" href="${echapper(base)}app/">${echapper(t.cta)}</a></p>
      <p class="texte-legende secondaire">${echapper(t.ctaNote)}</p>
    </section>
    <section class="section" aria-labelledby="etapes">
      <h2 class="texte-titre2" id="etapes">${echapper(t.etapes.titre)}</h2>
      <ol class="etapes">
      ${etapes}
      </ol>
    </section>
    <section class="section" aria-labelledby="code">
      <h2 class="texte-titre2" id="code">${echapper(t.code.titre)}</h2>
      <p class="texte-corps">${echapper(t.code.texte)}</p>
      <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}">${echapper(t.lienCode)}</a></p>
    </section>
    <section class="section" aria-labelledby="faq">
      <h2 class="texte-titre2" id="faq">${echapper(t.faq.titre)}</h2>
      ${questions}
    </section>
  </main>
  ${pied(base)}
</div>`;
}

export function rendreConfidentialite({ base }: OptionsRendu): string {
  const t = fr.confidentialite;
  return `<div class="page">
  ${entete(base)}
  <main class="colonne principal">
    <h1 class="texte-titre1">${echapper(t.titre)}</h1>
    ${sections(t.sections)}
    <section class="section">
      <h2 class="texte-titre2">${echapper(t.codeTitre)}</h2>
      <p class="texte-corps">${echapper(t.codeTexte)}</p>
      <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}">${echapper(fr.site.lienCode)}</a></p>
    </section>
  </main>
  ${pied(base)}
</div>`;
}

export function rendreAide({ base }: OptionsRendu): string {
  const t = fr.aide;
  return `<div class="page">
  ${entete(base)}
  <main class="colonne principal">
    <h1 class="texte-titre1">${echapper(t.titre)}</h1>
    ${sections(t.sections)}
    <section class="section">
      <h2 class="texte-titre2">${echapper(t.problemeTitre)}</h2>
      <p class="texte-corps">${echapper(t.problemeTexte)}</p>
      <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}/issues">${echapper(t.problemeLien)}</a></p>
    </section>
  </main>
  ${pied(base)}
</div>`;
}
