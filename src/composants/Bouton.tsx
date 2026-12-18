import type { MouseEventHandler, ReactNode } from "react";

import { fr } from "../textes/fr.ts";
import { Icone, type NomIcone } from "./Icone.tsx";

export type VarianteBouton = "principal" | "secondaire" | "supprimer";

interface Props {
  variante?: VarianteBouton;
  /** Un verbe d'abord : « Placer mes séances ». Pas de flèche. */
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: "button" | "submit";
  desactive?: boolean;
  /** Pendant une attente : le texte reste, trois points apparaissent après 400 ms. */
  chargement?: boolean;
  icone?: NomIcone;
  /** Pour un bouton qui garde un état, comme le choix du thème. */
  appuye?: boolean;
  className?: string;
  /** Nom lu par un lecteur d'écran quand il est plus long que le texte affiché. Il doit contenir ce texte. */
  libelle?: string;
}

/**
 * Un seul bouton principal par écran (charte, page 16). Hauteur 52, coins de 4, pleine largeur.
 * Le bouton désactivé et le bouton en attente ne reçoivent plus de clic.
 */
export function Bouton({
  variante = "principal",
  children,
  onClick,
  type = "button",
  desactive = false,
  chargement = false,
  icone,
  appuye,
  className,
  libelle,
}: Props) {
  const classes = ["bouton", `bouton-${variante}`, chargement ? "bouton-attente" : "", className ?? ""]
    .filter((c) => c !== "")
    .join(" ");
  const etat = appuye === undefined ? {} : { "aria-pressed": appuye };
  return (
    <button
      type={type}
      className={classes}
      disabled={desactive || chargement}
      aria-busy={chargement || undefined}
      aria-label={libelle}
      onClick={onClick}
      {...etat}
    >
      {icone === undefined ? null : <Icone nom={icone} taille="bouton" />}
      <span>{children}</span>
      {chargement ? (
        <span className="bouton-points" role="status" aria-label={fr.composants.chargement}>
          <span className="bouton-point" />
          <span className="bouton-point" />
          <span className="bouton-point" />
        </span>
      ) : null}
    </button>
  );
}
