import { symbole } from "../marque/symbole.ts";

interface Props {
  className?: string;
  /** Nom lu par les lecteurs d'écran, puisque le symbole est seul (sans le mot). */
  titre: string;
}

/**
 * Le symbole en une seule couleur : celle du texte autour (currentColor).
 * Charte, page 5 : le symbole et le mot ne se collent jamais, c'est l'un ou l'autre.
 */
export function Symbole({ className, titre }: Props) {
  const { cx, cy, r } = symbole.point;
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${symbole.largeur} ${symbole.hauteur}`}
      role="img"
      aria-label={titre}
      focusable="false"
    >
      <path fill="currentColor" d={symbole.chemin} />
      <circle fill="currentColor" cx={cx} cy={cy} r={r} />
    </svg>
  );
}
