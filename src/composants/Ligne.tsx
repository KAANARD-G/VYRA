import type { ReactNode } from "react";

import { Icone, type NomIcone } from "./Icone.tsx";

interface PropsLigne {
  icone?: NomIcone;
  /** Nom de la séance ou du sport. */
  titre: string;
  /** Jour et heure, par exemple « Mardi, 12:15 », écrits en chiffres alignés. */
  detail?: string;
  /** Durée à droite, en gris, par exemple « 1 h 15 ». */
  duree?: string;
  /** Deuxième ligne, pour la ligne double (76) : par exemple la raison d'un choix. */
  sousTitre?: string;
  /** Si présent, la ligne entière devient un bouton. */
  onClick?: () => void;
}

/**
 * Une ligne de liste (charte, page 17) : 56 de haut, 76 si elle a deux lignes de texte.
 * Jamais de carte ni d'ombre : seulement un filet fin entre deux lignes.
 */
export function Ligne({ icone, titre, detail, duree, sousTitre, onClick }: PropsLigne) {
  const double = sousTitre !== undefined;
  const contenu: ReactNode = (
    <>
      {icone === undefined ? null : <Icone nom={icone} taille={double ? "ligneDouble" : "liste"} />}
      <span className="ligne-texte">
        <span className="ligne-titre texte-corps-fort">{titre}</span>
        {detail === undefined ? null : <span className="ligne-detail texte-corps chiffres">{detail}</span>}
        {sousTitre === undefined ? null : <span className="ligne-sous-titre texte-legende secondaire">{sousTitre}</span>}
      </span>
      {duree === undefined ? null : <span className="ligne-duree texte-corps chiffres secondaire">{duree}</span>}
    </>
  );
  const classes = `ligne${double ? " ligne-double" : ""}`;
  return (
    <li className="ligne-item">
      {onClick === undefined ? (
        <div className={classes}>{contenu}</div>
      ) : (
        <button type="button" className={`${classes} ligne-bouton`} onClick={onClick}>
          {contenu}
        </button>
      )}
    </li>
  );
}

export function Liste({ children, libelle }: { children: ReactNode; libelle: string }) {
  return (
    <ul className="liste" aria-label={libelle}>
      {children}
    </ul>
  );
}
