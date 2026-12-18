import { useId, type ChangeEventHandler, type HTMLInputTypeAttribute } from "react";

interface Props {
  /** Toujours visible au-dessus du champ : jamais seulement un texte d'exemple. */
  libelle: string;
  valeur: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  type?: HTMLInputTypeAttribute;
  /** Phrase d'aide sous le champ. */
  aide?: string;
  /** Phrase d'erreur sous le champ : elle remplace l'aide, en rouge, et le contour grossit. */
  erreur?: string;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "decimal" | "email" | "url";
  requis?: boolean;
  desactive?: boolean;
  /** Pour une heure : pas en secondes (900 pour un quart d'heure). */
  pas?: number;
  /** Nombre de caractères au plus. */
  longueurMax?: number;
}

export function Champ({
  libelle,
  valeur,
  onChange,
  type = "text",
  aide,
  erreur,
  autoComplete,
  inputMode,
  requis = false,
  desactive = false,
  pas,
  longueurMax,
}: Props) {
  const identifiant = useId();
  const idMessage = `${identifiant}-message`;
  const message = erreur ?? aide;
  const enErreur = erreur !== undefined;
  return (
    <div className={`champ${enErreur ? " champ-erreur" : ""}`}>
      <label className="champ-libelle texte-corps-fort" htmlFor={identifiant}>
        {libelle}
      </label>
      <input
        id={identifiant}
        className="champ-saisie texte-corps"
        type={type}
        value={valeur}
        onChange={onChange}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={requis}
        disabled={desactive}
        step={pas}
        maxLength={longueurMax}
        aria-invalid={enErreur || undefined}
        aria-describedby={message === undefined ? undefined : idMessage}
      />
      {message === undefined ? null : (
        <p id={idMessage} className="champ-message texte-legende">
          {message}
        </p>
      )}
    </div>
  );
}
