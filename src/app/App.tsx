import { Symbole } from "../composants/Symbole.tsx";
import { marque } from "../personnaliser.ts";
import { fr } from "../textes/fr.ts";

export function App() {
  return (
    <main className="colonne app-socle">
      <Symbole className="app-symbole" titre={marque.nom} />
      <h1 className="texte-titre1">{fr.app.titre}</h1>
      <p className="texte-corps secondaire">{fr.app.socle}</p>
    </main>
  );
}
