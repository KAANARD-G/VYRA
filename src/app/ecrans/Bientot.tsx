import { Texte } from "../../composants/Texte.tsx";
import { fr } from "../../textes/fr.ts";
import { lien } from "../routes.ts";

/** Un écran qui n'existe pas encore : il le dit et renvoie vers ce qui marche. */
export function Bientot({ ecran }: { ecran: "semaine" | "semestre" | "sports" }) {
  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <Texte variante="titre1" balise="h1">
          {fr.app.onglets[ecran]}
        </Texte>
        <Texte variante="corps" secondaire>
          {fr.app.bientot[ecran]}
        </Texte>
      </header>
      <div className="bloc-ecran">
        <a className="bouton bouton-principal" href={lien("horaire")}>
          <span>{fr.app.versHoraire}</span>
        </a>
      </div>
    </main>
  );
}
