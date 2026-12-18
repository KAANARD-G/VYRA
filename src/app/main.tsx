import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "../theme/base.css";
import "../composants/composants.css";
import "./app.css";
import { creerDepot } from "../donnees/depot.ts";
import { creerMagasin } from "../donnees/magasin.ts";
import { nouvelIdentifiant } from "../plateforme/fichiers.ts";
import { enregistrerLeHorsLigne } from "../plateforme/hors-ligne.ts";
import { stockageNavigateur } from "../plateforme/stockage.ts";
import { App } from "./App.tsx";
import { FournisseurDonnees } from "./donnees-react.tsx";

const racine = document.getElementById("racine");
if (racine === null) {
  throw new Error("Élément #racine introuvable dans app/index.html.");
}

enregistrerLeHorsLigne(import.meta.env.BASE_URL, import.meta.env.PROD);

const magasin = creerMagasin(creerDepot(stockageNavigateur(), nouvelIdentifiant));

createRoot(racine).render(
  <StrictMode>
    <FournisseurDonnees magasin={magasin}>
      <App />
    </FournisseurDonnees>
  </StrictMode>,
);
