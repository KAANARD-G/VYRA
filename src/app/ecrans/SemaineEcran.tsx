import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { Icone } from "../../composants/Icone.tsx";
import { formaterDuree, formaterHeure, formaterJourLong, formaterSemaine } from "../../composants/format.ts";
import { Ligne, Liste } from "../../composants/Ligne.tsx";
import { Selection } from "../../composants/Selection.tsx";
import { Semaine, type BlocSemaine } from "../../composants/Semaine.tsx";
import { directionDeGlisse } from "../../composants/semaine-calcul.ts";
import { Texte } from "../../composants/Texte.tsx";
import { evenementsExemple, sportsExemple } from "../../donnees/exemple.ts";
import { deplacerCoursCetteSemaine, type DeplacementDeCours, type OptionDeReplacement } from "../../donnees/imprevus.ts";
import {
  accepterPropositions,
  accepterUneProposition,
  aujourdhuiLocal,
  deplacerSeance,
  estProposition,
  lundiDAujourdhui,
  marquerSeance,
  remettreALOrigine,
  remettreEnProposition,
  verifierDeplacement,
  vueDeLaSemaine,
  type EtatSemaine,
  type SeanceVue,
  type VueSemaine,
} from "../../donnees/semaine-vue.ts";
import { bilanDuDimanche, noterLeBilan } from "../../donnees/semestre.ts";
import { MODELES_SPORTS, iconeDuSport, sportDepuisModele } from "../../donnees/sports.ts";
import type { DonneesProfil, EtatSeance } from "../../donnees/types.ts";
import { ajouterJours, differenceEnJours, instantLocal } from "../../placement/index.ts";
import { nouvelIdentifiant } from "../../plateforme/fichiers.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { useEnLigne } from "../en-ligne.ts";
import { useMaintenant } from "../maintenant.ts";
import { lien, lienSecours } from "../routes.ts";
import { enMinutes } from "./Horaire.tsx";
import { PanneauCours, PanneauJournee, PanneauReplacement, type ChoixJournee, type ModeReplacement } from "./Imprevus.tsx";

const t = fr.semaine;
/** Distance minimale, en pixels, d'un glissement du doigt pour changer de semaine. */
const SEUIL_GLISSE = 60;
/** Toute action peut être annulée pendant quatre secondes (brief, section 5.6). */
const DUREE_ANNULATION_MS = 4000;

type Panneau =
  | { readonly genre: "journee" }
  | { readonly genre: "cours" }
  | {
      readonly genre: "replacer";
      readonly seanceId: string;
      readonly mode: ModeReplacement;
    };

function phraseDEtat(vue: VueSemaine): string {
  const etat: EtatSemaine = vue.etat;
  switch (etat) {
    case "passee":
      return t.etats.passee(vue.nombreFaites);
    case "sans-place":
      return vue.sansPlace.length === 1
        ? t.etats.sansPlaceUne(vue.sansPlace[0]?.sportNom ?? "")
        : t.etats.sansPlacePlusieurs(vue.sansPlace.length);
    case "proposition":
      return t.etats.proposition(vue.nombreProposees);
    case "imprevu": {
      const touchees = vue.seances.filter((x) => x.enConflit);
      return touchees.length === 1 ? t.etats.imprevuUne(touchees[0]?.sportNom ?? "") : t.etats.imprevuPlusieurs(touchees.length);
    }
    default:
      return t.etats[etat];
  }
}

/** `depuis` : la semaine en cours seulement, pour y repérer la prochaine séance. Sans lui, aucune ne l'est. */
function blocsDeLaVue(vue: VueSemaine, depuis?: { readonly lundi: string; readonly maintenant: number }): BlocSemaine[] {
  const evenements: BlocSemaine[] = vue.evenements.map((e) => ({
    id: `evenement:${e.id}`,
    jourIndex: e.jourIndex,
    debutMinute: e.debutMinute,
    finMinute: e.finMinute,
    type: e.type === "examen" ? "examen" : "cours",
    titre: e.titre === "" ? fr.horaire.titreParDefaut : e.titre,
  }));
  // Un seul signal rouge par écran : on montre le conflit le plus proche, les autres sont dits en texte (docs/DESIGN.md).
  const premierConflit = vue.seances.find((s) => s.enConflit)?.id;
  const aVenir = (s: SeanceVue): number =>
    depuis === undefined ? Number.NaN : instantLocal(ajouterJours(depuis.lundi, s.jourIndex), s.debutMinute) - depuis.maintenant;
  // Le rose n'est que pour la prochaine séance acceptée, qui n'est ni en conflit ni une proposition.
  const prochaine = vue.seances
    .filter((s) => s.etat !== "sautee" && s.etat !== "proposee" && !s.enConflit && aVenir(s) >= 0)
    .sort((a, b) => aVenir(a) - aVenir(b))[0]?.id;
  const seances: BlocSemaine[] = vue.seances
    .filter((s) => s.etat !== "sautee")
    .map((s) => ({
      id: s.id,
      jourIndex: s.jourIndex,
      debutMinute: s.debutMinute,
      finMinute: s.finMinute,
      type: s.id === premierConflit ? "conflit" : s.etat === "proposee" ? "proposition" : s.id === prochaine ? "prochaine" : "sport",
      titre: s.sportNom,
    }));
  return [...evenements, ...seances];
}

function libelleEtat(s: SeanceVue): string {
  const parties: string[] = [t.seances.etats[s.etat]];
  if (s.secours) parties.push(t.seances.secours.toLowerCase());
  if (s.deplaceDepuis !== null) parties.push(t.seances.deplacee.toLowerCase());
  if (s.enConflit) parties.push(t.seances.touche.toLowerCase());
  return parties.join(", ");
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
  const [panneau, setPanneau] = useState<Panneau | null>(null);
  /** Le profil d'avant la dernière action : « Annuler » le remet pendant quatre secondes. */
  const [annulation, setAnnulation] = useState<DonneesProfil | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);
  const panneauRef = useRef<HTMLDivElement | null>(null);
  const journeeRef = useRef<HTMLDivElement | null>(null);
  const panneauOuvert = useRef(false);
  const minuterieAnnulation = useRef<number | null>(null);
  const departGlisse = useRef<{ x: number; y: number } | null>(null);

  const vue = useMemo(() => vueDeLaSemaine(donnees, lundi, maintenant, enLigne), [donnees, lundi, maintenant, enLigne]);
  const blocs = useMemo(
    () => blocsDeLaVue(vue, lundi === lundiDAujourdhui(maintenant) ? { lundi, maintenant } : undefined),
    [vue, lundi, maintenant],
  );
  const bilan = useMemo(() => bilanDuDimanche(donnees, maintenant), [donnees, maintenant]);
  const seance = vue.seances.find((s) => s.id === selection) ?? null;

  const aujourdhui = aujourdhuiLocal(maintenant);
  const indexAujourdhui = differenceEnJours(lundi, aujourdhui);
  const lundiCourant = lundiDAujourdhui(maintenant);

  const changerDeSemaine = (decalage: number): void => {
    setLundi((l) => ajouterJours(l, 7 * decalage));
    setSelection(null);
    setDeplacement(null);
    setPanneau(null);
    setAnnonce("");
  };

  const revenirACetteSemaine = (): void => {
    setLundi(lundiCourant);
    setSelection(null);
    setDeplacement(null);
    setPanneau(null);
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

  // Un panneau d'imprévu prend le focus à l'ouverture ; à la fermeture, le focus revient au bouton qui l'a ouvert.
  useEffect(() => {
    if (panneau !== null) {
      panneauOuvert.current = true;
      panneauRef.current?.focus();
    } else if (panneauOuvert.current) {
      panneauOuvert.current = false;
      journeeRef.current?.querySelector("button")?.focus();
    }
  }, [panneau]);

  useEffect(
    () => () => {
      if (minuterieAnnulation.current !== null) window.clearTimeout(minuterieAnnulation.current);
    },
    [],
  );

  const effacerAnnulation = (): void => {
    if (minuterieAnnulation.current !== null) window.clearTimeout(minuterieAnnulation.current);
    minuterieAnnulation.current = null;
    setAnnulation(null);
  };

  const armerAnnulation = (avant: DonneesProfil): void => {
    if (minuterieAnnulation.current !== null) window.clearTimeout(minuterieAnnulation.current);
    setAnnulation(avant);
    minuterieAnnulation.current = window.setTimeout(() => {
      minuterieAnnulation.current = null;
      setAnnulation(null);
    }, DUREE_ANNULATION_MS);
  };

  const annuler = (): void => {
    if (annulation === null) return;
    const avant = annulation;
    magasin.modifier(() => avant);
    effacerAnnulation();
    setSelection(null);
    setDeplacement(null);
    setPanneau(null);
    setAnnonce(t.annulation.annule);
  };

  const choisir = (id: string): void => {
    setDeplacement(null);
    setAnnonce("");
    setSelection(id);
  };

  const appliquer = (changer: (d: DonneesProfil) => DonneesProfil, message: string, garderSelection = false): void => {
    armerAnnulation(donnees);
    magasin.modifier(changer);
    setDeplacement(null);
    setPanneau(null);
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
    // Un formulaire a son propre « Annuler » : on ferme celui de l'action d'avant pour ne pas en montrer deux.
    effacerAnnulation();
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

  const seanceDuJour = vue.seances.find((s) => s.jour === aujourdhui && s.etat !== "faite" && s.etat !== "sautee") ?? null;
  const seanceTouchee = vue.seances.find((s) => s.enConflit) ?? null;
  const seancePanneau = panneau?.genre === "replacer" ? (vue.seances.find((s) => s.id === panneau.seanceId) ?? null) : null;

  const choisirDansLaJournee = (choix: ChoixJournee): void => {
    if (choix === "cours") {
      effacerAnnulation();
      setPanneau({ genre: "cours" });
      return;
    }
    if (seanceDuJour === null) return;
    if (choix === "saute") marquer(seanceDuJour, "sautee", t.annonces.sautee);
    else setPanneau({ genre: "replacer", seanceId: seanceDuJour.id, mode: choix });
  };

  const enregistrerCours = (evenementId: string, deplacementDeCours: DeplacementDeCours): void => {
    const apres = deplacerCoursCetteSemaine(donnees, evenementId, deplacementDeCours, nouvelIdentifiant);
    if (apres === donnees) return;
    const touchee = vueDeLaSemaine(apres, lundi, maintenant, enLigne).seances.find((s) => s.enConflit);
    armerAnnulation(donnees);
    magasin.modifier(() => apres);
    setSelection(null);
    if (touchee === undefined) {
      setPanneau(null);
      setAnnonce(`${t.cours.fait} ${t.cours.pasTouche}`);
    } else {
      setPanneau({ genre: "replacer", seanceId: touchee.id, mode: "conflit" });
      setAnnonce(t.cours.fait);
    }
  };

  const choisirUneOption = (cible: SeanceVue, option: OptionDeReplacement): void => {
    const nouvelId = nouvelIdentifiant();
    const idFinal = estProposition(cible.id) ? nouvelId : cible.id;
    appliquer(
      (d) =>
        deplacerSeance(
          d,
          vue,
          cible.id,
          option.jour,
          option.debutMinute,
          () => nouvelId,
          option.secours ? { finMinute: option.finMinute, secours: true } : {},
        ),
      option.secours ? t.annonces.secoursPlacee : t.annonces.replacee,
      option.secours,
    );
    // Une séance de secours reste ouverte : le détail propose de la commencer.
    if (option.secours) setSelection(idFinal);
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
    magasin.modifier((d) => ({
      ...d,
      sports: [...d.sports, ...MODELES_SPORTS.slice(0, 3).map((m) => sportDepuisModele(m, nouvelIdentifiant()))],
    }));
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
  const peutChangerLaJournee = lundi === lundiCourant && !sansHoraire && !sansSport && vue.etat !== "vacances";
  /** Un seul bouton principal par écran : on ne le donne qu'à une action à la fois. */
  const principalLibre = !aDesProposees && !sansHoraire && !sansSport;
  const principalImprevu = principalLibre && vue.etat === "imprevu" && seanceTouchee !== null && panneau === null;
  const principalJournee = principalLibre && !principalImprevu;
  const optionsJours = fr.composants.jours.map((_, i) => ({
    valeur: ajouterJours(lundi, i),
    libelle: formaterJourLong(ajouterJours(lundi, i), fr.composants.jours),
  }));

  return (
    <main className="colonne ecran ecran-semaine">
      <header className="ecran-entete ecran-semaine-entete">
        <Texte variante="titre1" balise="h1" className="visuellement-cache">
          {t.titre}
        </Texte>
        <Texte variante="legende" balise="p" secondaire chiffres>
          {formaterSemaine(lundi)}
        </Texte>
        <div className="phrase-etat">
          <Texte variante="titre1" balise="p">
            {phraseDEtat(vue)}
          </Texte>
        </div>
        <nav aria-label={t.navigation} className="semaine-pas">
          <button
            type="button"
            className="semaine-pas-bouton"
            aria-label={t.precedenteLong}
            onClick={() => {
              changerDeSemaine(-1);
            }}
          >
            <Icone nom="precedent" taille="bouton" />
          </button>
          <button
            type="button"
            className="semaine-pas-bouton semaine-pas-centre texte-corps-fort"
            disabled={lundi === lundiCourant}
            onClick={revenirACetteSemaine}
          >
            {t.cetteSemaine}
          </button>
          <button
            type="button"
            className="semaine-pas-bouton"
            aria-label={t.suivanteLong}
            onClick={() => {
              changerDeSemaine(1);
            }}
          >
            <Icone nom="suivant" taille="bouton" />
          </button>
        </nav>
        <p className="annonce texte-legende" role="status" aria-live="polite">
          {annonce}
        </p>
        {annulation === null ? null : (
          <div>
            <Bouton variante="secondaire" onClick={annuler}>
              {t.annulation.bouton}
            </Bouton>
          </div>
        )}
        {bilan === null || lundi !== lundiDAujourdhui(maintenant) ? null : (
          <section className="bloc-ecran" aria-labelledby="titre-bilan">
            <Texte variante="titre3" balise="h2" id="titre-bilan">
              {fr.bilan.titre}
            </Texte>
            <Texte variante="corps" balise="p">
              {fr.bilan.phrase(bilan.faites, bilan.prevues)} {fr.bilan.question}
            </Texte>
            <div className="rangee-boutons">
              <Bouton
                variante="secondaire"
                onClick={() => {
                  magasin.modifier((d) => noterLeBilan(d, bilan, false));
                  setAnnonce(fr.bilan.annonces.garde);
                }}
              >
                {fr.bilan.garder}
              </Bouton>
              <Bouton
                variante="secondaire"
                onClick={() => {
                  magasin.modifier((d) => noterLeBilan(d, bilan, true));
                  setAnnonce(fr.bilan.annonces.allegee);
                }}
              >
                {fr.bilan.alleger}
              </Bouton>
            </div>
          </section>
        )}
        {vue.notes.map((note) => (
          <Texte key={note} variante="legende" secondaire>
            {note === "examens"
              ? t.notes.examens(vue.nombreExamens)
              : note === "allegee" || note === "reprise"
                ? t.notes[note](vue.seancesVisees)
                : t.notes[note]}
          </Texte>
        ))}
      </header>

      <div
        className="ecran-semaine-grille"
        onPointerDown={debutGlisse}
        onPointerUp={finGlisse}
        onPointerCancel={() => (departGlisse.current = null)}
      >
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
          <section className="bloc-ecran bloc-vide" aria-labelledby="titre-commencer">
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
                <span className="texte-legende secondaire">
                  {donnees.sports.length === 0 ? t.pourCommencer.aFaire : t.pourCommencer.fait}
                </span>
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

        {principalImprevu ? (
          <Bouton
            onClick={() => {
              setPanneau({
                genre: "replacer",
                seanceId: seanceTouchee.id,
                mode: "conflit",
              });
            }}
          >
            {t.replacement.titre(seanceTouchee.sportNom)}
          </Bouton>
        ) : null}

        {peutChangerLaJournee && panneau === null ? (
          <div ref={journeeRef}>
            <Bouton
              variante={principalJournee ? "principal" : "secondaire"}
              onClick={() => {
                effacerAnnulation();
                setPanneau({ genre: "journee" });
              }}
            >
              {t.journee.bouton}
            </Bouton>
          </div>
        ) : null}

        {panneau === null ? null : (
          <div
            ref={panneauRef}
            className="panneau-conteneur"
            tabIndex={-1}
            role="group"
            aria-label={
              panneau.genre === "journee"
                ? t.journee.titre
                : panneau.genre === "cours"
                  ? t.cours.titre
                  : t.replacement.titre(seancePanneau?.sportNom ?? "")
            }
          >
            {panneau.genre === "journee" ? (
              <PanneauJournee
                seanceDuJour={seanceDuJour}
                onChoix={choisirDansLaJournee}
                onFermer={() => {
                  setPanneau(null);
                }}
              />
            ) : panneau.genre === "cours" ? (
              <PanneauCours
                vue={vue}
                lundi={lundi}
                principal={principalLibre}
                onEnregistrer={enregistrerCours}
                onAnnuler={() => {
                  setPanneau(null);
                }}
              />
            ) : seancePanneau === null ? null : (
              <PanneauReplacement
                key={`${seancePanneau.id}-${panneau.mode}`}
                donnees={donnees}
                lundi={lundi}
                maintenant={maintenant}
                seance={seancePanneau}
                mode={panneau.mode}
                principal={principalLibre}
                onChoisir={(option) => {
                  choisirUneOption(seancePanneau, option);
                }}
                onLaisser={() => {
                  setPanneau(null);
                }}
              />
            )}
          </div>
        )}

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
                  icone={iconeDuSport(s.sportNom)}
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
                    <Bouton
                      variante="secondaire"
                      onClick={() => {
                        setPanneau({
                          genre: "replacer",
                          seanceId: seance.id,
                          mode: "detail",
                        });
                      }}
                    >
                      {t.detail.replacer}
                    </Bouton>
                    {seance.deplaceDepuis === null || estProposition(seance.id) ? null : (
                      <Bouton
                        variante="secondaire"
                        onClick={() => {
                          appliquer((d) => remettreALOrigine(d, seance.id), t.annonces.origine);
                        }}
                      >
                        {t.detail.origineRetour}
                      </Bouton>
                    )}
                    {seance.secours && !estProposition(seance.id) ? (
                      <a className="bouton bouton-secondaire" href={lienSecours(seance.id)}>
                        <span>{t.detail.commencerSecours}</span>
                      </a>
                    ) : null}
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
                    {verification !== null && verification.problemes.length > 0
                      ? t.deplacement.confirmerQuandMeme
                      : t.deplacement.confirmer}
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
