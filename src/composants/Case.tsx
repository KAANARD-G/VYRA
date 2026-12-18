import { useId, type ChangeEventHandler } from "react";

interface Props {
  libelle: string;
  coche: boolean;
  onChange: ChangeEventHandler<HTMLInputElement>;
}

/** Une case à cocher : la zone tactile est toute la ligne, de 48 de haut au moins. */
export function Case({ libelle, coche, onChange }: Props) {
  const identifiant = useId();
  return (
    <label className="case" htmlFor={identifiant}>
      <input id={identifiant} className="case-saisie" type="checkbox" checked={coche} onChange={onChange} />
      <span className="texte-corps">{libelle}</span>
    </label>
  );
}
