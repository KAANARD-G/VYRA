import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";

import { Coque } from "./Coque.tsx";
import { useDonnees } from "./donnees-react.tsx";
import { Bientot } from "./ecrans/Bientot.tsx";
import { Horaire } from "./ecrans/Horaire.tsx";
import { Profil } from "./ecrans/Profil.tsx";
import { SemaineEcran } from "./ecrans/SemaineEcran.tsx";
import { Sports } from "./ecrans/Sports.tsx";
import { ongletDe, routeDe } from "./routes.ts";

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
  const route = routeDe(useSyncExternalStore(abonner, lireAdresse));
  const { etat } = useDonnees();
  const theme = etat.donnees.theme;

  // Le thème choisi par la personne. « Système » laisse le téléphone décider.
  useEffect(() => {
    const racine = document.documentElement;
    if (theme === "systeme" || route === "composants") racine.removeAttribute("data-theme");
    else racine.dataset.theme = theme;
  }, [theme, route]);

  // Une seule coque pour tous les écrans : le focus revient en haut quand on change d'écran.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  if (Galerie !== null && route === "composants") {
    return (
      <Suspense fallback={null}>
        <Galerie />
      </Suspense>
    );
  }

  return (
    <Coque actif={ongletDe(route)}>
      {route === "profil" ? (
        <Profil />
      ) : route === "horaire" ? (
        <Horaire />
      ) : route === "sports" ? (
        <Sports />
      ) : route === "semestre" ? (
        <Bientot ecran="semestre" />
      ) : (
        <SemaineEcran />
      )}
    </Coque>
  );
}
