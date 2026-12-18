/** Les écrans de l'application, choisis par l'adresse après le `#` : pas de serveur à configurer. */

import type { NomIcone } from "../composants/Icone.tsx";

export type Route = "semaine" | "semestre" | "sports" | "profil" | "horaire" | "importer" | "relier" | "secours" | "composants";

export const ONGLETS: readonly { readonly route: "semaine" | "semestre" | "sports" | "profil"; readonly icone: NomIcone }[] = [
  { route: "semaine", icone: "semaine" },
  { route: "semestre", icone: "semestre" },
  { route: "sports", icone: "course" },
  { route: "profil", icone: "profil" },
];

/** « #/secours/abc » : la première partie est l'écran, la seconde (facultative) un identifiant. */
function parties(adresse: string): string[] {
  return adresse.replace(/^#\/?/, "").split("/");
}

export function routeDe(adresse: string): Route {
  if (adresse === "#composants") return "composants";
  const nom = parties(adresse)[0];
  const connue = [...ONGLETS.map((o) => o.route), "horaire", "importer", "relier", "secours"].find((r) => r === nom);
  return (connue as Route | undefined) ?? "semaine";
}

/** L'identifiant après le nom de l'écran, ou `null`. */
export function identifiantDe(adresse: string): string | null {
  const id = parties(adresse)[1];
  return id === undefined || id === "" ? null : decodeURIComponent(id);
}

/** Dans quel onglet se trouve un écran : l'horaire et la liaison se règlent depuis le profil, le secours depuis la semaine. */
export function ongletDe(route: Route): Route {
  return route === "horaire" || route === "importer" || route === "relier" ? "profil" : route === "secours" ? "semaine" : route;
}

export const lien = (route: Route): string => `#/${route}`;
export const lienSecours = (id: string): string => `#/secours/${encodeURIComponent(id)}`;
