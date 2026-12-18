/**
 * Géométrie de la « Trace » (charte, page 14) : la place libre semaine après semaine, comparée au
 * besoin. Tout est calculé en pour cent de la zone de dessin, sans dépendre de l'écran.
 *
 * Règles de la charte reprises ici :
 *  - une ligne continue, un filet pour le besoin ;
 *  - au plus deux points : la semaine en cours et la semaine la plus chargée ;
 *  - une semaine inconnue (horaire incomplet) interrompt la ligne : on n'invente pas de courbe.
 */

import { trace } from "../theme/theme.ts";

export interface PointDonnee {
  /** Nom court de la semaine, par exemple « 12 ». */
  libelle: string;
  /** Place libre pour le sport, en minutes. `null` si la semaine n'est pas connue. */
  placeMinutes: number | null;
}

export interface PointPlace {
  x: number;
  y: number;
  index: number;
}

export interface GeometrieTrace {
  /** Morceaux de ligne, un par suite de semaines connues. */
  segments: PointPlace[][];
  /** Hauteur du filet du besoin, en pour cent depuis le haut. */
  baseY: number;
  courant: PointPlace | null;
  /** La semaine la plus chargée, seulement si elle passe sous le besoin. */
  creux: PointPlace | null;
}

const MARGE_VERTICALE = 12;

export function positionX(index: number, total: number): number {
  return total <= 1 ? 50 : (index / (total - 1)) * 100;
}

export function geometrieTrace(
  points: readonly PointDonnee[],
  besoinMinutes: number,
  indexCourant: number,
  /** Vrai si la semaine en cours est déjà signalée en rouge : on ne montre alors pas de creux. */
  courantEnRouge: boolean,
): GeometrieTrace {
  const connus = points.flatMap((p, i) => (p.placeMinutes === null ? [] : [{ index: i, place: p.placeMinutes }]));
  const valeurs = [besoinMinutes, ...connus.map((c) => c.place)];
  let bas = Math.min(...valeurs);
  let haut = Math.max(...valeurs);
  if (haut - bas < trace.seuilMinutes * 2) {
    bas -= trace.seuilMinutes;
    haut += trace.seuilMinutes;
  }
  const etendue = haut - bas;
  const y = (minutes: number) => MARGE_VERTICALE + ((haut - minutes) / etendue) * (100 - 2 * MARGE_VERTICALE);

  const segments: PointPlace[][] = [];
  let courantSegment: PointPlace[] = [];
  points.forEach((p, index) => {
    if (p.placeMinutes === null) {
      if (courantSegment.length > 0) segments.push(courantSegment);
      courantSegment = [];
      return;
    }
    courantSegment.push({ x: positionX(index, points.length), y: y(p.placeMinutes), index });
  });
  if (courantSegment.length > 0) segments.push(courantSegment);

  const tousLesPoints = segments.flat();
  const courant = tousLesPoints.find((p) => p.index === indexCourant) ?? null;

  let creux: PointPlace | null = null;
  const plusChargee = connus.reduce<(typeof connus)[number] | null>(
    (pire, c) => (pire === null || c.place < pire.place ? c : pire),
    null,
  );
  if (plusChargee !== null && plusChargee.place < besoinMinutes && !courantEnRouge && plusChargee.index !== indexCourant) {
    creux = tousLesPoints.find((p) => p.index === plusChargee.index) ?? null;
  }

  return { segments, baseY: y(besoinMinutes), courant, creux };
}
