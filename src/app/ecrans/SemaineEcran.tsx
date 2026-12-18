import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { formaterDuree, formaterHeure, formaterJourLong, formaterSemaine } from "../../composants/format.ts";
import { Ligne, Liste } from "../../composants/Ligne.tsx";
import { Selection } from "../../composants/Selection.tsx";
import { Semaine, type BlocSemaine } from "../../composants/Semaine.tsx";
import { directionDeGlisse } from "../../composants/semaine-calcul.ts";
import { Texte } from "../../composants/Texte.tsx";
import { evenementsExemple, sportsExemple } from "../../donnees/exemple.ts";
import {
  accepterPropositions,
  accepterUneProposition,
  aujourdhuiLocal,
  deplacerSeance,
  estProposition,
  lundiDAujourdhui,
  marquerSeance,
  remettreEnProposition,
  verifierDeplacement,
  vueDeLaSemaine,
  type EtatSemaine,
  type SeanceVue,
  type VueSemaine,
} from "../../donnees/semaine-vue.ts";
import { MODELES_SPORTS, sportDepuisModele } from "../../donnees/sports.ts";
import type { DonneesProfil, EtatSeance } from "../../donnees/types.ts";
import { ajouterJours, differenceEnJours } from "../../placement/index.ts";
import { nouvelIdentifiant } from "../../plateforme/fichiers.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { useEnLigne } from "../en-ligne.ts";
import { useMaintenant } from "../maintenant.ts";
import { lien } from "../routes.ts";
import { enMinutes } from "./Horaire.tsx";

const t = fr.semaine;
/** Distance minimale, en pixels, d'un glissement du doigt pour changer de semaine. */
const SEUIL_GLISSE = 60;

function phraseDEtat(vue: VueSemaine): string {
  const etat: EtatSemaine = vue.etat;
  switch (etat) {
    case "passee":
      return t.etats.passee(vue.nombreFaites);
    case "sans-place":
      return vue.sansPlace.length === 1 ? t.etats.sansPlaceUne(vue.sansPlace[0]?.sportNom ?? "") : t.etats.sansPlacePlusieurs(vue.sansPlace.length);
    case "proposition":
      return t.etats.proposition(vue.nombreProposees);
    default:
      return t.etats[etat];
  }
}

function blocsDeLaVue(vue: VueSemaine): BlocSemaine[] {
  const evenements: BlocSemaine[] = vue.evenements.map((e) => ({
    id: `evenement:${e.id}`,
    jourIndex: e.jourIndex,
    debutMinute: e.debutMinute,
    finMinute: e.finMinute,
    type: e.type === "examen" ? "examen" : "cours",
    titre: e.titre === "" ? fr.horaire.titreParDefaut : e.titre,
  }));
  const seances: BlocSemaine[] = vue.seances
    .filter((s) => s.etat !== "sautee")
    .map((s) => {
      const touche = vue.evenements.some((e) => e.jourIndex === s.jourIndex && e.debutMinute < s.finMinute && s.debutMinute < e.finMinute);
      return {
        id: s.id,
        jourIndex: s.jourIndex,
        debutMinute: s.debutMinute,
        finMinute: s.finMinute,
        type: touche ? "conflit" : s.etat === "proposee" ? "proposition" : "sport",
        titre: s.sportNom,
      };
    });
  return [...evenements, ...seances];
}

function libelleEtat(s: SeanceVue): string {
  const base = t.seances.etats[s.etat];
  return s.deplaceDepuis === null ? base : `${base}, ${t.seances.deplacee.toLowerCase()}`;
}

interface Deplacement {
  readonly jour: string;
  readonly heure: string;
}

export function SemaineEcran() {
  const { etat, magasin } = useDonnees();
  const donnees = etat.donnees;
  const maintenant = useMaintenant();
  const enLigne = useEnLigne();

  const [lundi, setLundi] = useState(() => lundiDAujourdhui(maintenant));
  const [selection, setSelection] = useState<string | null>(null);
  const [deplacement, setDeplacement] = useState<Deplacement | null>(null);
  const [annonce, setAnnonce] = useState("");
  const [aide, setAide] = useState(false);
  const detailRef = useRef<HTMLElement | null>(null);
  const departGlisse = useRef<{ x: number; y: number } | null>(null);

  const vue = useMemo(() => vueDeLaSemaine(donnees, lundi, maintenant, enLigne), [donnees, lundi, maintenant, enLigne]);
  const blocs = useMemo(() => blocsDeLaVue(vue), [vue]);
  const seance = vue.seances.find((s) => s.id === selection) ?? null;

  const aujourdhui = aujourdhuiLocal(maintenant);
  const indexAujourdhui = differenceEnJours(lundi, aujourdhui);
  const lundiCourant = lundiDAujourdhui(maintenant);

  const changerDeSemaine = (decalage: number): void => {
    setLundi((l) => ajouterJours(l, 7 * decalage));
    setSelection(null);
    setDeplacement(null);
    setAnnonce("");
  };

  const revenirACetteSemaine = (): void => {
    setLundi(lundiCourant);
    setSelection(null);
    setDeplacement(null);
    setAnnonce("");
  };

  // Raccourcis clavier : flèches, A, N, ? (brief, section 7). Ils se taisent dans un champ de saisie.
  useEffect(() => {
    const surTouche = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable='true']") !== null) return;
      switch (e.key) {
        case "ArrowLeft":
          setLundi((l) => ajouterJours(l, -7));
          setSelection(null);
          setDeplacement(null);
          break;
        case "ArrowRight":
          setLundi((l) => ajouterJours(l, 7));
          setSelection(null);
          setDeplacement(null);
          break;
        case "a":
        case "A":
          setLundi(lundiCourant);
          setSelection(null);
          setDeplacement(null);
          break;
        case "n":
        case "N":
          window.location.hash = lien("horaire");
          break;
        case "?":
          setAide((v) => !v);
          break;
        default:
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => {
      window.removeEventListener("keydown", surTouche);
    };
  }, [lundiCourant]);

  // Quand on choisit une séance, le détail prend le focus : un lecteur d'écran l'annonce.
  useEffect(() => {
    if (selection !== null) detailRef.current?.focus();
  }, [selection]);

  const choisir = (id: string): void => {
    setDeplacement(null);
    setAnnonce("");
    setSelection(id);
  };

  const appliquer = (changer: (d: DonneesProfil) => DonneesProfil, message: string, garderSelection = false): void => {
    magasin.modifier(changer);
    setDeplacement(null);
    setAnnonce(message);
    if (!garderSelection) setSelection(null);
  };

  const accepterTout = (): void => {
    appliquer((d) => accepterPropositions(d, vue, nouvelIdentifiant), t.annonces.toutes);
  };

  const marquer = (s: SeanceVue, nouvelEtat: EtatSeance, message: string): void => {
    appliquer((d) => marquerSeance(d, vue, s.id, nouvelEtat, nouvelIdentifiant), message);
  };

  const ouvrirDeplacement = (s: SeanceVue): void => {
    setDeplacement({ jour: s.jour, heure: formaterHeure(s.debutMinute) });
  };

  const verification =
    seance === null || deplacement === null || enMinutes(deplacement.heure) === null
      ? null
      : verifierDeplacement(donnees, lundi, maintenant, seance, deplacement.jour, enMinutes(deplacement.heure) ?? 0);

  const confirmerDeplacement = (): void => {
    if (seance === null || deplacement === null) return;
    const debut = enMinutes(deplacement.heure);
    if (debut === null) return;
    const jour = deplacement.jour;
    appliquer((d) => deplacerSeance(d, vue, seance.id, jour, debut, nouvelIdentifiant), t.annonces.deplacee);
  };

  const chargerExemple = (): void => {
    magasin.modifier((d) => ({
      ...d,
      evenements: d.evenements.length === 0 ? evenementsExemple() : d.evenements,
      sports: d.sports.length === 0 ? sportsExemple() : d.sports,
    }));
    setAnnonce(t.exempleCharge);
  };

  const commencerAvecTrois = (): void => {
    magasin.modifier((d) => ({ ...d, sports: [...d.sports, ...MODELES_SPORTS.slice(0, 3).map((m) => sportDepuisModele(m, nouvelIdentifiant()))] }));
    setAnnonce(fr.sports.annonces.ajoute);
  };

  const debutGlisse = (e: PointerEvent<HTMLDivElement>): void => {
    if (e.pointerType === "touch") departGlisse.current = { x: e.clientX, y: e.clientY };
  };

  const finGlisse = (e: PointerEvent<HTMLDivElement>): void => {
    const depart = departGlisse.current;
    departGlisse.current = null;
    if (depart === null) return;
    const sens = directionDeGlisse(e.clientX - depart.x, e.clientY - depart.y, SEUIL_GLISSE);
    if (sens !== 0) changerDeSemaine(sens);
  };

  const sansHoraire = vue.etat === "sans-horaire";
  const sansSport = vue.etat === "sans-sport";
  const aDesProposees = vue.nombreProposees > 0 && vue.etat !== "passee";
  const optionsJours = fr.composants.jours.map((_, i) => ({
    valeur: ajouterJours(lundi, i),
    libelle: formaterJourLong(ajouterJours(lundi, i), fr.composants.jours),
  }));

  return (
    <main className="colonne ecran ecran-semaine">
      <header className="ecran-entete ecran-semaine-entete">
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
        <Texte variante="corpsFort" balise="p" className="chiffres">
          {formaterSemaine(lundi)}
        </Texte>
        <nav aria-label={t.navigation} className="rangee-boutons semaine-navigation">
          <Bouton
            variante="secondaire"
            libelle={t.precedenteLong}
            onClick={() => {
              changerDeSemaine(-1);
            }}
          >
            {t.precedente}
          </Bouton>
          <Bouton variante="secondaire" desactive={lundi === lundiCourant} onClick={revenirACetteSemaine}>
            {t.cetteSemaine}
          </Bouton>
          <Bouton
            variante="secondaire"
            libelle={t.suivanteLong}
            onClick={() => {
              changerDeSemaine(1);
            }}
          >
            {t.suivante}
          </Bouton>
        </nav>
        <div className="phrase-etat">
          <Texte variante="titre3" balise="p">
            {phraseDEtat(vue)}
          </Texte>
        </div>
        <p className="annonce texte-legende" role="status" aria-live="polite">
          {annonce}
        </p>
        {vue.notes.map((note) => (
          <Texte key={note} variante="legende" secondaire>
            {note === "examens" ? t.notes.examens(vue.nombreExamens) : t.notes[note]}
          </Texte>
        ))}
      </header>

      <div className="ecran-semaine-grille" onPointerDown={debutGlisse} onPointerUp={finGlisse} onPointerCancel={() => (departGlisse.current = null)}>
        <Semaine
          blocs={blocs}
          titres
          {...(indexAujourdhui >= 0 && indexAujourdhui <= 6 ? { aujourdhui: indexAujourdhui } : {})}
          {...(selection === null ? {} : { selectionId: selection })}
          onBloc={(bloc) => {
            if (bloc.id !== undefined && vue.seances.some((s) => s.id === bloc.id)) choisir(bloc.id);
          }}
        />
      </div>

      <div className="ecran-semaine-cote bloc-ecran">
        {sansHoraire || sansSport ? (
          <section className="bloc-ecran" aria-labelledby="titre-commencer">
            <Texte variante="titre3" balise="h2" id="titre-commencer">
              {t.pourCommencer.titre}
            </Texte>
            <ol className="etapes">
              <li className="etape">
                <span className="texte-corps-fort">{t.pourCommencer.etapes.horaire}</span>
                <span className="texte-legende secondaire">{sansHoraire ? t.pourCommencer.aFaire : t.pourCommencer.fait}</span>
              </li>
              <li className="etape">
                <span className="texte-corps-fort">{t.pourCommencer.etapes.sports}</span>
                <span className="texte-legende secondaire">{donnees.sports.length === 0 ? t.pourCommencer.aFaire : t.pourCommencer.fait}</span>
              </li>
              <li className="etape">
                <span className="texte-corps-fort">{t.pourCommencer.etapes.moments}</span>
                <span className="texte-legende secondaire">{t.pourCommencer.momentsNote}</span>
              </li>
              <li className="etape">
                <span className="texte-corps-fort">{t.pourCommencer.etapes.semaine}</span>
                <span className="texte-legende secondaire">{t.pourCommencer.semaineNote}</span>
              </li>
            </ol>
            <a className="bouton bouton-principal" href={lien(sansHoraire ? "horaire" : "sports")}>
              <span>{sansHoraire ? t.pourCommencer.saisirHoraire : t.pourCommencer.choisirSports}</span>
            </a>
            {sansSport && donnees.sports.length === 0 ? (
              <Bouton variante="secondaire" onClick={commencerAvecTrois}>
                {fr.sports.commencer}
              </Bouton>
            ) : null}
            {sansHoraire ? (
              <>
                <Bouton variante="secondaire" onClick={chargerExemple}>
                  {t.exemple}
                </Bouton>
                <Texte variante="legende" secondaire>
                  {t.exempleNote}
                </Texte>
              </>
            ) : null}
          </section>
        ) : null}

        {aDesProposees ? <Bouton onClick={accepterTout}>{t.accepter(vue.nombreProposees)}</Bouton> : null}

        {vue.sansPlace.length === 0 ? null : (
          <ul className="sans-place">
            {vue.sansPlace.map((s) => (
              <li key={`${s.sportId}-${s.raison}`} className="texte-corps">
                {t.sansPlaceRaison[s.raison](s.sportNom)}
              </li>
            ))}
          </ul>
        )}

        {vue.seances.length === 0 ? (
          sansHoraire || sansSport ? null : (
            <Texte variante="corps" secondaire>
              {t.seances.aucune}
            </Texte>
          )
        ) : (
          <section className="bloc-ecran" aria-labelledby="titre-seances">
            <Texte variante="titre3" balise="h2" id="titre-seances">
              {t.seances.titre}
            </Texte>
            <Liste libelle={t.seances.titre}>
              {vue.seances.map((s) => (
                <Ligne
                  key={s.id}
                  icone="course"
                  titre={s.sportNom}
                  detail={`${fr.composants.jours[s.jourIndex] ?? ""}, ${formaterHeure(s.debutMinute)}`}
                  duree={formaterDuree(s.finMinute - s.debutMinute)}
                  sousTitre={libelleEtat(s)}
                  onClick={() => {
                    choisir(s.id);
                  }}
                />
              ))}
            </Liste>
          </section>
        )}

        {seance === null ? null : (
          <section className="bloc-ecran detail-seance" aria-labelledby="titre-detail" tabIndex={-1} ref={detailRef}>
            <Texte variante="titre3" balise="h2" id="titre-detail">
              {seance.sportNom}
            </Texte>
            <Texte variante="corps" chiffres>
              {`${formaterJourLong(seance.jour, fr.composants.jours)}, ${t.seances.depart(formaterHeure(seance.debutMinute))}`}
            </Texte>
            <Texte variante="legende" secondaire>
              {t.seances.bloc(formaterDuree(seance.finMinute - seance.debutMinute))}
            </Texte>
            <Texte variante="legende" secondaire>
              {libelleEtat(seance)}
            </Texte>
            {seance.deplaceDepuis === null ? null : (
              <Texte variante="legende" secondaire>
                {t.detail.origine(
                  formaterJourLong(seance.deplaceDepuis.jour, fr.composants.jours),
                  formaterHeure(seance.deplaceDepuis.debutMinute),
                )}
              </Texte>
            )}

            {deplacement === null ? (
              <div className="rangee-boutons">
                {seance.etat === "faite" || seance.etat === "sautee" ? (
                  <Bouton
                    variante="secondaire"
                    onClick={() => {
                      marquer(seance, "acceptee", t.annonces.retour);
                    }}
                  >
                    {t.detail.retour}
                  </Bouton>
                ) : (
                  <>
                    {estProposition(seance.id) ? (
                      <Bouton
                        variante="secondaire"
                        onClick={() => {
                          appliquer((d) => accepterUneProposition(d, vue, seance.id, nouvelIdentifiant), t.annonces.acceptee);
                        }}
                      >
                        {t.detail.accepter}
                      </Bouton>
                    ) : null}
                    <Bouton
                      variante="secondaire"
                      onClick={() => {
                        marquer(seance, "faite", t.annonces.faite);
                      }}
                    >
                      {t.detail.faite}
                    </Bouton>
                    <Bouton
                      variante="secondaire"
                      onClick={() => {
                        marquer(seance, "sautee", t.annonces.sautee);
                      }}
                    >
                      {t.detail.sauter}
                    </Bouton>
                    <Bouton
                      variante="secondaire"
                      onClick={() => {
                        ouvrirDeplacement(seance);
                      }}
                    >
                      {t.detail.deplacer}
                    </Bouton>
                    {estProposition(seance.id) ? null : (
                      <Bouton
                        variante="secondaire"
                        onClick={() => {
                          appliquer((d) => remettreEnProposition(d, seance.id), t.annonces.remise);
                        }}
                      >
                        {t.detail.remettre}
                      </Bouton>
                    )}
                  </>
                )}
                <Bouton
                  variante="secondaire"
                  onClick={() => {
                    setSelection(null);
                  }}
                >
                  {t.detail.fermer}
                </Bouton>
              </div>
            ) : (
              <form
                className="formulaire"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  confirmerDeplacement();
                }}
              >
                <Texte variante="titre3" balise="h3">
                  {t.deplacement.titre}
                </Texte>
                <Selection
                  libelle={t.deplacement.jour}
                  valeur={deplacement.jour}
                  options={optionsJours}
                  onChange={(e) => {
                    setDeplacement({ ...deplacement, jour: e.target.value });
                  }}
                />
                <Champ
                  libelle={t.deplacement.heure}
                  type="time"
                  pas={900}
                  valeur={deplacement.heure}
                  {...(enMinutes(deplacement.heure) === null ? { erreur: t.deplacement.heureInvalide } : {})}
                  onChange={(e) => {
                    setDeplacement({ ...deplacement, heure: e.target.value });
                  }}
                />
                {verification === null || verification.problemes.length === 0 ? null : (
                  <p className="texte-corps" role="status">
                    {`${t.deplacement.attention} ${verification.problemes.map((p) => t.deplacement.problemes[p]).join(", ")}.`}
                  </p>
                )}
                <div className="rangee-boutons">
                  <Bouton variante="secondaire" type="submit" desactive={verification === null}>
                    {verification !== null && verification.problemes.length > 0 ? t.deplacement.confirmerQuandMeme : t.deplacement.confirmer}
                  </Bouton>
                  <Bouton
                    variante="secondaire"
                    onClick={() => {
                      setDeplacement(null);
                    }}
                  >
                    {t.deplacement.annuler}
                  </Bouton>
                </div>
              </form>
            )}
          </section>
        )}

        <div className="masque-mobile">
          <div className="bloc-ecran">
          <Bouton
            variante="secondaire"
            appuye={aide}
            onClick={() => {
              setAide((v) => !v);
            }}
          >
            {t.raccourcis.bouton}
          </Bouton>
          {aide ? (
            <dl className="raccourcis">
              {t.raccourcis.liste.map(([touche, effet]) => (
                <div key={touche} className="raccourci">
                  <dt className="texte-corps-fort">{touche}</dt>
                  <dd className="texte-corps">{effet}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          </div>
        </div>
      </div>
    </main>
  );
}
