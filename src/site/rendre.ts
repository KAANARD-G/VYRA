/**
 * Le HTML de la page publique, produit au moment de la construction.
 * La page est lisible sans JavaScript : tout le texte est déjà dans le HTML.
 * Fonction pure, sans navigateur : le plugin de construction l'appelle.
 */

import { marque } from "../personnaliser.ts";
import { fr } from "../textes/fr.ts";
import { dessinSemaine } from "./semaine-svg.ts";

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

/** `bande` : l'en-tête de l'accueil est sur le même plan que le haut de page. */
function entete(base: string, bande = false): string {
  const interieur = `<div class="colonne entete">
      <div class="entete-marque">
        <a class="logo" href="${echapper(base)}" aria-label="${echapper(fr.site.accueilLibelle)}">${echapper(marque.nom)}.</a>
        <p class="signature">${echapper(marque.signature)}</p>
      </div>
      <a class="entete-lien texte-corps-fort" href="${echapper(base)}app/">${echapper(fr.site.ouvrir)}</a>
    </div>`;
  return `<header class="${bande ? "entete-bande" : "entete-plein"}">
    ${interieur}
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

/** Les rubriques d'une page de texte (Confidentialité, Aide) : un titre à gauche, un paragraphe à droite. */
function sections(liste: readonly { readonly titre: string; readonly texte: string }[]): string {
  return liste
    .map(
      (section) => `<section class="rubrique">
      <h2 class="texte-titre2">${echapper(section.titre)}</h2>
      <p class="texte-corps rubrique-texte">${echapper(section.texte)}</p>
    </section>`,
    )
    .join("\n    ");
}

export function rendreSite({ base }: OptionsRendu): string {
  const t = fr.site;
  const etapes = t.etapes.liste
    .map(
      (etape, i) => `<li>
        <span class="etape-numero texte-chiffre-m chiffres" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
        <h3 class="texte-titre3">${echapper(etape.titre)}</h3>
        <p class="texte-corps">${echapper(etape.texte)}</p>
      </li>`,
    )
    .join("\n      ");
  const questions = t.faq.liste
    .map(
      (q) => `<details class="question">
        <summary class="texte-corps-fort">${echapper(q.q)}</summary>
        <p class="texte-corps">${echapper(q.r)}</p>
      </details>`,
    )
    .join("\n      ");
  // La promesse tient en deux phrases : une par ligne sur grand écran, sans changer le texte lu.
  const lignes = t.promesse
    .split(/(?<=\.)\s+/)
    .map((phrase) => `<span class="vitrine-ligne">${echapper(phrase.slice(0, -1))}<span class="point">.</span></span>`)
    .join(" ");
  return `<div class="page page-accueil">
  ${entete(base, true)}
  <main class="principal">
    <section class="vitrine">
      <div class="colonne vitrine-contenu">
        <h1 class="vitrine-titre">${lignes}</h1>
        <div class="vitrine-corps">
          <div class="vitrine-texte">
            <p class="texte-corps accroche">${echapper(t.accroche)}</p>
            <a class="bouton-site" href="${echapper(base)}app/">${echapper(t.cta)}</a>
            <p class="texte-legende secondaire">${echapper(t.ctaNote)}</p>
          </div>
          <figure class="vitrine-semaine">
            <div class="vitrine-plan">${dessinSemaine(echapper(t.semaineLibelle))}</div>
            <figcaption class="texte-legende secondaire">${echapper(t.semaineLegende)}</figcaption>
          </figure>
        </div>
        <ul class="mesures" aria-label="${echapper(t.mesures.libelle)}">
          ${t.mesures.liste.map((m) => `<li class="mesure"><span class="mesure-valeur chiffres">${echapper(m.valeur)}</span><span class="texte-corps secondaire">${echapper(m.texte)}</span></li>`).join("\n          ")}
        </ul>
      </div>
    </section>
    <div class="colonne contenu">
      <section class="section section-large" aria-labelledby="etapes">
        <h2 class="texte-titre2" id="etapes">${echapper(t.etapes.titre)}</h2>
        <ol class="etapes">
      ${etapes}
        </ol>
      </section>
    </div>
    <section class="colonne manifeste" aria-labelledby="rythme">
      <h2 class="manifeste-titre" id="rythme">${echapper(t.rythme.titre.slice(0, -1))}<span class="point">.</span></h2>
      <p class="texte-corps">${echapper(t.rythme.texte)}</p>
    </section>
    <section class="bande" aria-labelledby="donnees">
      <div class="colonne bande-contenu">
        <h2 class="texte-titre2" id="donnees">${echapper(t.donnees.titre)}</h2>
        <div class="rubrique-texte">
          <p class="texte-corps">${echapper(t.donnees.texte)}</p>
          <p class="texte-corps-fort"><a href="${echapper(base)}confidentialite/">${echapper(t.donnees.lien)}</a></p>
        </div>
      </div>
    </section>
    <div class="colonne contenu">
      <section class="rubrique" aria-labelledby="code">
        <h2 class="texte-titre2" id="code">${echapper(t.code.titre)}</h2>
        <div class="rubrique-texte">
          <p class="texte-corps">${echapper(t.code.texte)}</p>
          <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}">${echapper(t.lienCode)}</a></p>
        </div>
      </section>
      <section class="rubrique" aria-labelledby="faq">
        <h2 class="texte-titre2" id="faq">${echapper(t.faq.titre)}</h2>
        <div class="rubrique-texte rubrique-questions">
        ${questions}
        </div>
      </section>
    </div>
  </main>
  ${pied(base)}
</div>`;
}

export function rendreConfidentialite({ base }: OptionsRendu): string {
  const t = fr.confidentialite;
  return `<div class="page">
  ${entete(base)}
  <main class="colonne principal">
    <h1 class="page-titre">${echapper(t.titre)}</h1>
    ${sections(t.sections)}
    <section class="rubrique">
      <h2 class="texte-titre2">${echapper(t.codeTitre)}</h2>
      <div class="rubrique-texte">
        <p class="texte-corps">${echapper(t.codeTexte)}</p>
        <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}">${echapper(fr.site.lienCode)}</a></p>
      </div>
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
    <h1 class="page-titre">${echapper(t.titre)}</h1>
    ${sections(t.sections)}
    <section class="rubrique">
      <h2 class="texte-titre2">${echapper(t.problemeTitre)}</h2>
      <div class="rubrique-texte">
        <p class="texte-corps">${echapper(t.problemeTexte)}</p>
        <p class="texte-corps-fort"><a href="${echapper(marque.lienCode)}/issues">${echapper(t.problemeLien)}</a></p>
      </div>
    </section>
  </main>
  ${pied(base)}
</div>`;
}
