import type { CSSProperties } from "react";

import { etatDeLaPlace } from "../placement/index.ts";
import { fr } from "../textes/fr.ts";
import { formaterDuree } from "./format.ts";
import { geometrieTrace, positionX, type PointDonnee, type PointPlace } from "./trace-calcul.ts";

export type { PointDonnee } from "./trace-calcul.ts";

interface Props {
  points: readonly PointDonnee[];
  /** Minutes de sport à caser chaque semaine : c'est le filet de référence. */
  besoinMinutes: number;
  /** Index de la semaine en cours dans `points`. */
  indexCourant: number;
  /** « petit » sert dans une liste, « grand » sur l'écran Semestre. */
  taille?: "grand" | "petit";
  /** Une phrase qui résume la trace, pour tout le monde. Elle est écrite sous la trace. */
  note?: string;
}

function positionnee(p: PointPlace): CSSProperties {
  return { "--x": `${p.x}%`, "--y": `${p.y}%` } as CSSProperties;
}

/**
 * La trace de la place libre (charte, page 14) : une ligne de 3 d'épaisseur (2 en petit format),
 * un filet de 1 pour le besoin, et au plus deux points. Le point de la semaine en cours prend
 * la couleur de son état (bleu, blanc, rouge). Un seul rouge à la fois sur l'écran.
 */
export function Trace({ points, besoinMinutes, indexCourant, taille = "grand", note }: Props) {
  const courantDonnee = points[indexCourant]?.placeMinutes ?? null;
  const etat = courantDonnee === null ? null : etatDeLaPlace(courantDonnee, besoinMinutes);
  const geometrie = geometrieTrace(points, besoinMinutes, indexCourant, etat === "insuffisant");
  const classeEtat = etat === null ? "" : ` etat-${etat}`;

  return (
    <figure className={`trace trace-${taille}`}>
      <div className="trace-zone">
        <svg className="trace-dessin" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <line className="trace-base" x1="0" x2="100" y1={geometrie.baseY} y2={geometrie.baseY} vectorEffect="non-scaling-stroke" />
          {geometrie.segments.map((segment) => (
            <polyline
              key={segment[0]?.index}
              className="trace-ligne"
              fill="none"
              points={segment.map((p) => `${p.x},${p.y}`).join(" ")}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {geometrie.courant === null ? null : (
          <span className={`trace-point trace-point-semaine${classeEtat}`} style={positionnee(geometrie.courant)} aria-hidden="true" />
        )}
        {geometrie.creux === null ? null : (
          <span className="trace-point trace-point-creux" style={positionnee(geometrie.creux)} aria-hidden="true" />
        )}
      </div>
      <div className="trace-axe texte-legende chiffres secondaire" aria-hidden="true">
        {points.map((p, i) =>
          i % 2 === 0 ? (
            <span key={p.libelle} className={`trace-etiquette${i === 0 ? " est-premiere" : ""}`} style={{ "--x": `${positionX(i, points.length)}%` } as CSSProperties}>
              {p.libelle}
            </span>
          ) : null,
        )}
      </div>
      <figcaption className="trace-note texte-legende secondaire">
        {note === undefined ? null : <span>{note}</span>}
        <ul className="visuellement-cache">
          {points.map((p) => (
            <li key={p.libelle}>
              {fr.composants.trace.semaine} {p.libelle} : {p.placeMinutes === null ? fr.composants.trace.inconnue : `${formaterDuree(p.placeMinutes)} ${fr.composants.trace.placeLibre}`}
            </li>
          ))}
          <li>
            {fr.composants.trace.besoin} : {formaterDuree(besoinMinutes)}
          </li>
        </ul>
      </figcaption>
    </figure>
  );
}
