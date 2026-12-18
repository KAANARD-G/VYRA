import { createElement, type ReactNode } from "react";

import { enKebab } from "../theme/noms.ts";
import type { NomTexte } from "../theme/theme.ts";

type Balise = "p" | "span" | "div" | "h1" | "h2" | "h3";

interface Props {
  /** Un des neuf styles de la charte (page 10). */
  variante: NomTexte;
  balise?: Balise;
  /** Couleur de texte secondaire. */
  secondaire?: boolean;
  /** Chiffres alignés en Inter Medium, pour les heures et les durées. */
  chiffres?: boolean;
  className?: string;
  id?: string;
  children: ReactNode;
}

/** Le style est choisi par son nom, jamais par une taille : les tailles vivent dans theme.ts. */
export function Texte({ variante, balise = "p", secondaire = false, chiffres = false, className, id, children }: Props) {
  const classes = [`texte-${enKebab(variante)}`, secondaire ? "secondaire" : "", chiffres ? "chiffres" : "", className ?? ""]
    .filter((c) => c !== "")
    .join(" ");
  return createElement(balise, { className: classes, ...(id === undefined ? {} : { id }) }, children);
}
