import { encode } from "uqr";
import { useMemo } from "react";

import { boiteQr, cheminQr } from "./qr-calcul.ts";

interface Props {
  /** Ce que le QR code contient. */
  contenu: string;
  /** Lu par un lecteur d'écran à la place de l'image : jamais le contenu lui-même. */
  libelle: string;
}

/**
 * Un QR code en SVG, dessiné ici : aucune image, aucun appel, aucun style en ligne. Sombre sur clair dans les deux thèmes
 * (jetons `--qr-fond` et `--qr-module`) : un téléphone ne lit pas un QR code clair sur fond sombre.
 */
export function CodeQr({ contenu, libelle }: Props) {
  const { chemin, boite } = useMemo(() => {
    const { data, size } = encode(contenu, { ecc: "M", border: 0 });
    return { chemin: cheminQr(data), boite: boiteQr(size) };
  }, [contenu]);
  return (
    <svg className="code-qr" viewBox={boite} role="img" aria-label={libelle} shapeRendering="crispEdges" focusable="false">
      <path d={chemin} className="code-qr-modules" />
    </svg>
  );
}
