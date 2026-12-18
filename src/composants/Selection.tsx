import { useId, type ChangeEventHandler } from "react";

interface Option {
  readonly valeur: string;
  readonly libelle: string;
}

interface Props {
  libelle: string;
  valeur: string;
  options: readonly Option[];
  onChange: ChangeEventHandler<HTMLSelectElement>;
}

/** Une liste de choix du navigateur, avec le même habillage qu'un champ. */
export function Selection({ libelle, valeur, options, onChange }: Props) {
  const identifiant = useId();
  return (
    <div className="champ">
      <label className="champ-libelle texte-corps-fort" htmlFor={identifiant}>
        {libelle}
      </label>
      <select id={identifiant} className="champ-saisie texte-corps" value={valeur} onChange={onChange}>
        {options.map((o) => (
          <option key={o.valeur} value={o.valeur}>
            {o.libelle}
          </option>
        ))}
      </select>
    </div>
  );
}
