import type { CSSProperties } from "react";

import { fr } from "../textes/fr.ts";
import { formaterHeure } from "./format.ts";
import {
  heuresAffichees,
  ordreDeSuperposition,
  plageDesHeures,
  positionDuBloc,
  type BlocSemaine,
} from "./semaine-calcul.ts";

export type { BlocSemaine, TypeBloc } from "./semaine-calcul.ts";

interface Props {
  blocs: readonly BlocSemaine[];
  /** 0 pour lundi. La lettre du jour est alors en gras. */
  aujourdhui?: number;
  /** Écrit le titre dans chaque bloc. Il n'apparaît qu'à partir de la tablette : sur mobile les blocs restent muets. */
  titres?: boolean;
  /** Rend chaque bloc cliquable. */
  onBloc?: (bloc: BlocSemaine) => void;
}

function phraseDuBloc(bloc: BlocSemaine): string {
  const jour = fr.composants.jours[bloc.jourIndex] ?? "";
  const suffixe = fr.composants.semaine.suffixes[bloc.type];
  const base = `${jour}, ${bloc.titre.toLowerCase()} ${fr.composants.semaine.de} ${formaterHeure(bloc.debutMinute)} ${fr.composants.semaine.a} ${formaterHeure(bloc.finMinute)}`;
  return suffixe === "" ? base : `${base}, ${suffixe}`;
}

/**
 * La grille de la semaine (charte, page 13) : sept colonnes égales, les heures à gauche.
 * Les blocs n'ont aucun angle arrondi. Le sport est en bleu, l'examen est dessiné au-dessus.
 * La version pour lecteur d'écran est une liste : chaque jour contient ses blocs, dites en toutes lettres.
 */
export function Semaine({ blocs, aujourdhui, titres = false, onBloc }: Props) {
  const plage = plageDesHeures(blocs);
  const heures = plage.fin - plage.debut;
  const grille = { "--heures": heures } as CSSProperties;

  return (
    <div className="semaine" aria-label={fr.composants.semaine.titre} role="group">
      <div className="semaine-entete" aria-hidden="true">
        <span />
        {fr.composants.joursInitiales.map((initiale, i) => (
          <span key={fr.composants.jours[i]} className={`semaine-jour-lettre texte-legende${aujourdhui === i ? " est-aujourdhui" : ""}`}>
            {initiale}
          </span>
        ))}
      </div>
      <div className="semaine-corps" style={grille}>
        <div className="semaine-heures" aria-hidden="true">
          {heuresAffichees(plage).map((h) => (
            <span
              key={h}
              className="semaine-heure texte-legende chiffres secondaire"
              style={{ "--haut": `${((h - plage.debut) / heures) * 100}%` } as CSSProperties}
            >
              {h} {fr.composants.semaine.heure}
            </span>
          ))}
        </div>
        <ol className="semaine-jours">
          <li className="semaine-midi" aria-hidden="true" style={{ "--haut": `${((12 - plage.debut) / heures) * 100}%` } as CSSProperties} />
          {fr.composants.jours.map((nomJour, jourIndex) => {
            const duJour = blocs.filter((b) => b.jourIndex === jourIndex);
            return (
              <li key={nomJour} className={`semaine-jour${aujourdhui === jourIndex ? " est-aujourdhui" : ""}`}>
                <span className="visuellement-cache">
                  {nomJour}
                  {aujourdhui === jourIndex ? `, ${fr.composants.semaine.aujourdhui}` : ""}
                </span>
                <ul className="semaine-blocs">
                  {duJour.map((bloc) => {
                    const { hautPourcent, hauteurPourcent } = positionDuBloc(bloc, plage);
                    const style = {
                      "--haut": `${hautPourcent}%`,
                      "--hauteur": `${hauteurPourcent}%`,
                      zIndex: ordreDeSuperposition(bloc.type),
                    } as CSSProperties;
                    const phrase = phraseDuBloc(bloc);
                    const titre = titres ? <span className="semaine-bloc-titre texte-legende masque-mobile" aria-hidden="true">{bloc.titre}</span> : null;
                    return (
                      <li key={`${bloc.type}-${bloc.debutMinute}-${bloc.finMinute}`} className={`semaine-bloc bloc-${bloc.type}`} style={style}>
                        {onBloc === undefined ? (
                          <span className="semaine-bloc-contenu">
                            <span className="visuellement-cache">{phrase}</span>
                            {titre}
                          </span>
                        ) : (
                          <button type="button" className="semaine-bloc-contenu" aria-label={phrase} onClick={() => { onBloc(bloc); }}>
                            {titre}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
