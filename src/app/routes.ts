/** Les écrans de l'application, choisis par l'adresse après le `#` : pas de serveur à configurer. */

import type { NomIcone } from "../composants/Icone.tsx";

export type Route = "semaine" | "semestre" | "sports" | "profil" | "horaire" | "composants";

export const ONGLETS: readonly { readonly route: "semaine" | "semestre" | "sports" | "profil"; readonly icone: NomIcone }[] = [
  { route: "semaine", icone: "semaine" },
  { route: "semestre", icone: "semestre" },
  { route: "sports", icone: "course" },
  { route: "profil", icone: "profil" },
];

export function routeDe(adresse: string): Route {
  if (adresse === "#composants") return "composants";
  const nom = adresse.replace(/^#\/?/, "");
  const connue = [...ONGLETS.map((o) => o.route), "horaire"].find((r) => r === nom);
  return (connue as Route | undefined) ?? "semaine";
}

/** Dans quel onglet se trouve un écran : l'horaire se règle depuis le profil. */
export function ongletDe(route: Route): Route {
  return route === "horaire" ? "profil" : route;
}

export const lien = (route: Route): string => `#/${route}`;
