import { lazy, Suspense, useSyncExternalStore } from "react";

import { Symbole } from "../composants/Symbole.tsx";
import { marque } from "../personnaliser.ts";
import { fr } from "../textes/fr.ts";

/** La galerie des composants n'existe pas dans la version publiée : Vite retire ce code en production. */
const Galerie = __GALERIE__ ? lazy(() => import("./Galerie.tsx").then((m) => ({ default: m.Galerie }))) : null;

function abonner(rappel: () => void): () => void {
  window.addEventListener("hashchange", rappel);
  return () => {
    window.removeEventListener("hashchange", rappel);
  };
}

function lireAdresse(): string {
  return window.location.hash;
}

export function App() {
  const adresse = useSyncExternalStore(abonner, lireAdresse);

  if (Galerie !== null && adresse === "#composants") {
    return (
      <Suspense fallback={null}>
        <Galerie />
      </Suspense>
    );
  }

  return (
    <main className="colonne app-socle">
      <Symbole className="app-symbole" titre={marque.nom} />
      <h1 className="texte-titre1">{fr.app.titre}</h1>
      <p className="texte-corps secondaire">{fr.app.socle}</p>
    </main>
  );
}
