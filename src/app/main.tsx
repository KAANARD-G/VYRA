import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "../theme/base.css";
import "../composants/composants.css";
import "./app.css";
import { App } from "./App.tsx";

const racine = document.getElementById("racine");
if (racine === null) {
  throw new Error("Élément #racine introuvable dans app/index.html.");
}

createRoot(racine).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
