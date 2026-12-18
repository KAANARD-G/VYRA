import type { ReactNode } from "react";

import { Icone } from "../composants/Icone.tsx";
import { fr } from "../textes/fr.ts";
import { lien, ONGLETS, type Route } from "./routes.ts";

/** La coque de l'application : le contenu, et les quatre onglets en bas (mobile) ou à gauche. */
export function Coque({ actif, children }: { actif: Route; children: ReactNode }) {
  return (
    <div className="coque">
      <nav className="onglets" aria-label={fr.app.navigation}>
        {ONGLETS.map(({ route, icone }) => (
          <a key={route} href={lien(route)} className="onglet" aria-current={actif === route ? "page" : undefined}>
            <Icone nom={icone} />
            <span className="onglet-nom texte-onglet">{fr.app.onglets[route]}</span>
          </a>
        ))}
      </nav>
      <div className="coque-contenu">{children}</div>
    </div>
  );
}
