import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "../theme/base.css";
import "../composants/composants.css";
import "./app.css";
import { creerDepot } from "../donnees/depot.ts";
import { creerMagasin } from "../donnees/magasin.ts";
import { marque } from "../personnaliser.ts";
import { nomDeLAppareil } from "../plateforme/appareil.ts";
import { nouvelIdentifiant } from "../plateforme/fichiers.ts";
import { enregistrerLeHorsLigne } from "../plateforme/hors-ligne.ts";
import { estOrdinateurPartage } from "../plateforme/partage.ts";
import { transportFetch, verrouNavigateur } from "../plateforme/reseau.ts";
import { stockageNavigateur, stockageSession } from "../plateforme/stockage.ts";
import { lancerSynchroAuto } from "../plateforme/synchro-auto.ts";
import { creerMoteur } from "../synchro/moteur.ts";
import { App } from "./App.tsx";
import { FournisseurDonnees } from "./donnees-react.tsx";
import { FournisseurSynchro } from "./synchro-react.tsx";

const racine = document.getElementById("racine");
if (racine === null) {
  throw new Error("Élément #racine introuvable dans app/index.html.");
}

enregistrerLeHorsLigne(import.meta.env.BASE_URL, import.meta.env.PROD);

// Ordinateur partagé : tout vit dans l'onglet et disparaît avec lui. Sinon, tout vit sur l'appareil.
const partage = estOrdinateurPartage(marque.cleStockage);
const stockage = partage ? stockageSession() : stockageNavigateur();
const magasin = creerMagasin(creerDepot(stockage, nouvelIdentifiant));

// « Relier mes appareils » est facultatif. Une copie du projet sans serveur le coupe avec `VITE_SYNCHRO=non`.
const synchro = creerMoteur({
  transport: transportFetch(),
  stockage,
  magasin,
  maintenant: () => Date.now(),
  nomAppareil: nomDeLAppareil(),
  cle: `${marque.cleStockage}:synchro`,
  disponible: (import.meta.env as Record<string, unknown>).VITE_SYNCHRO !== "non",
  ordinateurPartage: partage,
  verrou: verrouNavigateur(`${marque.cleStockage}-synchro`),
});
lancerSynchroAuto(synchro, magasin);

createRoot(racine).render(
  <StrictMode>
    <FournisseurDonnees magasin={magasin}>
      <FournisseurSynchro synchro={synchro}>
        <App />
      </FournisseurSynchro>
    </FournisseurDonnees>
  </StrictMode>,
);
