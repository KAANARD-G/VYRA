import { useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { fr } from "../textes/fr.ts";
import { formaterHeure } from "./format.ts";
import {
  heuresAffichees,
  minuteSousLeDoigt,
  ordreDeSuperposition,
  plageDesHeures,
  plageDessinee,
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
  /** Le bloc choisi : il reçoit un contour. */
  selectionId?: string;
  /**
   * Permet de dessiner un bloc : un toucher donne un bloc de `dureeParDefautMinutes`, une souris
   * qu'on tire donne une plage exacte, au quart d'heure.
   */
  onDessin?: (jourIndex: number, debutMinute: number, finMinute: number) => void;
  dureeParDefautMinutes?: number;
}

function phraseDuBloc(bloc: BlocSemaine): string {
  const jour = fr.composants.jours[bloc.jourIndex] ?? "";
  const suffixe = fr.composants.semaine.suffixes[bloc.type];
  const base = `${jour}, ${bloc.titre.toLowerCase()} ${fr.composants.semaine.de} ${formaterHeure(bloc.debutMinute)} ${fr.composants.semaine.a} ${formaterHeure(bloc.finMinute)}`;
  return suffixe === "" ? base : `${base}, ${suffixe}`;
}

interface Dessin {
  jourIndex: number;
  depart: number;
  arrivee: number;
}

const DUREE_PAR_DEFAUT_MINUTES = 90;

/**
 * La grille de la semaine (charte, page 13) : sept colonnes égales, les heures à gauche.
 * Les blocs n'ont aucun angle arrondi. Le sport est en bleu, l'examen est dessiné au-dessus.
 * La version pour lecteur d'écran est une liste : chaque jour contient ses blocs, dites en toutes lettres.
 */
export function Semaine({
  blocs,
  aujourdhui,
  titres = false,
  onBloc,
  selectionId,
  onDessin,
  dureeParDefautMinutes = DUREE_PAR_DEFAUT_MINUTES,
}: Props) {
  const plage = plageDesHeures(blocs);
  const heures = plage.fin - plage.debut;
  const grille = { "--heures": heures } as CSSProperties;
  const [dessin, setDessin] = useState<Dessin | null>(null);
  const dessinRef = useRef<Dessin | null>(null);

  const minuteAuPoint = (e: PointerEvent<HTMLElement>): number => {
    const boite = e.currentTarget.getBoundingClientRect();
    return minuteSousLeDoigt((e.clientY - boite.top) / boite.height, plage);
  };

  const commencer = (e: PointerEvent<HTMLLIElement>, jourIndex: number): void => {
    if (onDessin === undefined || e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest("button, .semaine-bloc") !== null) return;
    const minute = minuteAuPoint(e);
    dessinRef.current = { jourIndex, depart: minute, arrivee: minute };
    setDessin(dessinRef.current);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const continuer = (e: PointerEvent<HTMLLIElement>): void => {
    const courant = dessinRef.current;
    if (courant === null || e.pointerType === "touch") return;
    dessinRef.current = { ...courant, arrivee: minuteAuPoint(e) };
    setDessin(dessinRef.current);
  };

  const terminer = (e: PointerEvent<HTMLLIElement>): void => {
    const courant = dessinRef.current;
    dessinRef.current = null;
    setDessin(null);
    if (courant === null || onDessin === undefined) return;
    const arrivee = e.pointerType === "touch" ? courant.depart : minuteAuPoint(e);
    const { debutMinute, finMinute } = plageDessinee(courant.depart, arrivee, plage, dureeParDefautMinutes);
    onDessin(courant.jourIndex, debutMinute, finMinute);
  };

  const annuler = (): void => {
    dessinRef.current = null;
    setDessin(null);
  };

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
          <li
            className="semaine-midi"
            aria-hidden="true"
            style={{ "--haut": `${((12 - plage.debut) / heures) * 100}%` } as CSSProperties}
          />
          {fr.composants.jours.map((nomJour, jourIndex) => {
            const duJour = blocs.filter((b) => b.jourIndex === jourIndex);
            const apercu = dessin?.jourIndex === jourIndex ? plageDessinee(dessin.depart, dessin.arrivee, plage, 0) : null;
            return (
              <li
                key={nomJour}
                className={`semaine-jour${aujourdhui === jourIndex ? " est-aujourdhui" : ""}${onDessin === undefined ? "" : " peut-dessiner"}`}
                onPointerDown={(e) => {
                  commencer(e, jourIndex);
                }}
                onPointerMove={continuer}
                onPointerUp={terminer}
                onPointerCancel={annuler}
              >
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
                    const texteTitre = bloc.type === "examen" ? `${fr.composants.semaine.types.examen} : ${bloc.titre}` : bloc.titre;
                    // Du texte blanc de 13 px sur le rose n'atteint pas 4,5 : la prochaine séance n'affiche pas son titre, sa phrase reste lue à voix haute.
                    const titre =
                      titres && bloc.type !== "prochaine" ? (
                        <span className="semaine-bloc-titre texte-legende masque-mobile" aria-hidden="true">
                          {texteTitre}
                        </span>
                      ) : null;
                    const choisi = bloc.id !== undefined && bloc.id === selectionId;
                    return (
                      <li
                        key={bloc.id ?? `${bloc.type}-${bloc.debutMinute}-${bloc.finMinute}`}
                        className={`semaine-bloc bloc-${bloc.type}${choisi ? " est-selectionne" : ""}`}
                        style={style}
                      >
                        {onBloc === undefined ? (
                          <span className="semaine-bloc-contenu">
                            <span className="visuellement-cache">{phrase}</span>
                            {titre}
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="semaine-bloc-contenu"
                            aria-label={phrase}
                            aria-pressed={bloc.id === undefined ? undefined : choisi}
                            onClick={() => {
                              onBloc(bloc);
                            }}
                          >
                            {titre}
                          </button>
                        )}
                      </li>
                    );
                  })}
                  {apercu === null ? null : (
                    <li
                      className="semaine-bloc bloc-apercu"
                      aria-hidden="true"
                      style={
                        {
                          "--haut": `${positionDuBloc(apercu, plage).hautPourcent}%`,
                          "--hauteur": `${positionDuBloc(apercu, plage).hauteurPourcent}%`,
                        } as CSSProperties
                      }
                    />
                  )}
                </ul>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
