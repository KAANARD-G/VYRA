import { useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Case } from "../../composants/Case.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { formaterDuree, formaterHeure } from "../../composants/format.ts";
import { Ligne, Liste } from "../../composants/Ligne.tsx";
import { Texte } from "../../composants/Texte.tsx";
import {
  deplacerSport,
  DUREE_MAX_MINUTES,
  DUREE_MIN_MINUTES,
  dureeDuBloc,
  FOIS_MAX,
  iconeDuSport,
  MODELES_SPORTS,
  nombreDeSeances,
  sportDepuisModele,
  tempsParSemaine,
  TRAJET_MAX_MINUTES,
  type ModeleSport,
} from "../../donnees/sports.ts";
import { CONFIG, MOMENTS, REGLAGES_PAR_DEFAUT } from "../../placement/index.ts";
import type { Moment, Sport } from "../../placement/index.ts";
import { nouvelIdentifiant } from "../../plateforme/fichiers.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";

const t = fr.sports;
const LONGUEUR_NOM_MAX = 60;

interface Brouillon {
  /** `null` pour un sport pas encore enregistré. */
  readonly id: string | null;
  readonly nom: string;
  readonly duree: string;
  readonly fois: string;
  readonly trajet: string;
  readonly preferes: readonly Moment[];
  readonly interdits: readonly Moment[];
}

function brouillonDepuis(sport: Sport): Brouillon {
  return {
    id: sport.id,
    nom: sport.nom,
    duree: String(sport.dureeMinutes),
    fois: String(sport.fois),
    trajet: sport.trajetEtDoucheMinutes === undefined ? "" : String(sport.trajetEtDoucheMinutes),
    preferes: sport.momentsPreferes,
    interdits: sport.momentsInterdits,
  };
}

/** Un entier écrit en chiffres, ou `null`. */
function entier(texte: string): number | null {
  return /^\d{1,4}$/.test(texte.trim()) ? Number(texte) : null;
}

export interface VerificationSport {
  readonly sport: Omit<Sport, "id"> | null;
  readonly erreurNom: string | undefined;
  readonly erreurDuree: string | undefined;
  readonly erreurFois: string | undefined;
  readonly erreurTrajet: string | undefined;
  readonly erreurMoments: string | undefined;
}

/** Contrôle les champs du formulaire. Le sport n'est rendu que si tout est bon. */
export function verifierBrouillon(b: Pick<Brouillon, "nom" | "duree" | "fois" | "trajet" | "preferes" | "interdits">): VerificationSport {
  const nom = b.nom.trim();
  const duree = entier(b.duree);
  const fois = entier(b.fois);
  const trajet = b.trajet.trim() === "" ? undefined : entier(b.trajet);

  const erreurNom = nom === "" ? t.erreurs.nom : undefined;
  const erreurDuree = duree === null || duree < DUREE_MIN_MINUTES || duree > DUREE_MAX_MINUTES ? t.erreurs.duree : undefined;
  const erreurFois = fois === null || fois < 1 || fois > FOIS_MAX ? t.erreurs.fois : undefined;
  const erreurTrajet = trajet === null || (trajet !== undefined && trajet > TRAJET_MAX_MINUTES) ? t.erreurs.trajet : undefined;
  const erreurMoments = b.preferes.some((m) => b.interdits.includes(m)) ? t.erreurs.conflit : undefined;

  const valide =
    erreurNom === undefined &&
    erreurDuree === undefined &&
    erreurFois === undefined &&
    erreurTrajet === undefined &&
    erreurMoments === undefined &&
    duree !== null &&
    fois !== null &&
    trajet !== null;

  return {
    sport: valide
      ? {
          nom,
          dureeMinutes: duree,
          fois,
          momentsPreferes: b.preferes,
          momentsInterdits: b.interdits,
          ...(trajet === undefined ? {} : { trajetEtDoucheMinutes: trajet }),
        }
      : null,
    erreurNom,
    erreurDuree,
    erreurFois,
    erreurTrajet,
    erreurMoments,
  };
}

/** « avant 11:00 », « 11:00 à 14:00 », « 14:00 à 17:00 », « dès 17:00 » : les heures viennent de la configuration. */
function plageDuMoment(moment: Moment): string {
  const { midi, apresMidi, soir } = CONFIG.debutDeMoment;
  switch (moment) {
    case "matin":
      return `avant ${formaterHeure(midi)}`;
    case "midi":
      return `${formaterHeure(midi)} ${fr.composants.semaine.a} ${formaterHeure(apresMidi)}`;
    case "apres-midi":
      return `${formaterHeure(apresMidi)} ${fr.composants.semaine.a} ${formaterHeure(soir)}`;
    case "soir":
      return `dès ${formaterHeure(soir)}`;
  }
}

function basculer(liste: readonly Moment[], moment: Moment): Moment[] {
  return liste.includes(moment) ? liste.filter((m) => m !== moment) : [...liste, moment];
}

export function Sports() {
  const { etat, magasin } = useDonnees();
  const { sports, reglages } = etat.donnees;
  const trajetParDefaut = reglages.trajetEtDoucheMinutes ?? REGLAGES_PAR_DEFAUT.trajetEtDoucheMinutes;

  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [aSupprimer, setASupprimer] = useState(false);
  const [annonce, setAnnonce] = useState("");

  const verification = brouillon === null ? null : verifierBrouillon(brouillon);
  const [montrerErreurs, setMontrerErreurs] = useState(false);

  const fermer = (message: string): void => {
    setBrouillon(null);
    setASupprimer(false);
    setMontrerErreurs(false);
    setAnnonce(message);
  };

  const ajouterModeles = (modeles: readonly ModeleSport[]): Sport[] => {
    const nouveaux = modeles.map((m) => sportDepuisModele(m, nouvelIdentifiant()));
    magasin.modifier((d) => ({ ...d, sports: [...d.sports, ...nouveaux] }));
    return nouveaux;
  };

  const ajouterUn = (modele: ModeleSport): void => {
    const [nouveau] = ajouterModeles([modele]);
    if (nouveau === undefined) return;
    setASupprimer(false);
    setMontrerErreurs(false);
    setBrouillon(brouillonDepuis(nouveau));
    setAnnonce(t.annonces.ajoute);
  };

  const commencer = (): void => {
    ajouterModeles(MODELES_SPORTS.slice(0, 3));
    setAnnonce(t.annonces.ajoute);
  };

  const enregistrer = (): void => {
    if (brouillon?.id == null || verification?.sport == null) {
      setMontrerErreurs(true);
      return;
    }
    const { id } = brouillon;
    const sport: Sport = { id, ...verification.sport };
    magasin.modifier((d) => ({ ...d, sports: d.sports.map((s) => (s.id === id ? sport : s)) }));
    fermer(t.annonces.enregistre);
  };

  const supprimer = (): void => {
    if (brouillon?.id == null) return;
    const { id } = brouillon;
    magasin.modifier((d) => ({
      ...d,
      sports: d.sports.filter((s) => s.id !== id),
      seances: d.seances.filter((s) => s.sportId !== id),
    }));
    fermer(t.annonces.supprime);
  };

  const deplacer = (sens: -1 | 1): void => {
    if (brouillon?.id == null) return;
    const { id } = brouillon;
    magasin.modifier((d) => ({ ...d, sports: deplacerSport(d.sports, id, sens) }));
    setAnnonce(t.annonces.deplace);
  };

  const position = brouillon?.id == null ? -1 : sports.findIndex((s) => s.id === brouillon.id);
  const erreurs = montrerErreurs ? verification : null;

  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.ordre}
        </Texte>
      </header>

      <p className="annonce texte-legende" role="status" aria-live="polite">
        {annonce === "" && sports.length > 0
          ? `${t.resume(nombreDeSeances(sports), formaterDuree(tempsParSemaine(sports, trajetParDefaut)))} ${t.resumeNote}`
          : annonce}
      </p>

      {sports.length === 0 ? (
        <div className="bloc-ecran">
          <Texte variante="corps">{t.vide}</Texte>
          <Bouton onClick={commencer}>{t.commencer}</Bouton>
          <Texte variante="legende" secondaire>
            {t.commencerNote}
          </Texte>
        </div>
      ) : (
        <section className="bloc-ecran" aria-labelledby="titre-liste-sports">
          <Texte variante="titre3" balise="h2" id="titre-liste-sports">
            {t.liste}
          </Texte>
          <Liste libelle={t.liste}>
            {sports.map((s) => (
              <Ligne
                key={s.id}
                icone={iconeDuSport(s.nom)}
                titre={s.nom}
                detail={`${t.fois(s.fois)}, ${formaterDuree(dureeDuBloc(s, trajetParDefaut))}`}
                duree={formaterDuree(s.fois * dureeDuBloc(s, trajetParDefaut))}
                onClick={() => {
                  setASupprimer(false);
                  setMontrerErreurs(false);
                  setAnnonce("");
                  setBrouillon(brouillonDepuis(s));
                }}
              />
            ))}
          </Liste>
        </section>
      )}

      {brouillon === null || verification === null ? (
        <section className="bloc-ecran" aria-labelledby="titre-ajouter-sport">
          <Texte variante="titre3" balise="h2" id="titre-ajouter-sport">
            {t.ajouterTitre}
          </Texte>
          <Texte variante="corps" secondaire>
            {t.ajouterNote}
          </Texte>
          <div className="rangee-boutons">
            {MODELES_SPORTS.map((m) => (
              <Bouton
                key={m.cle}
                variante="secondaire"
                onClick={() => {
                  ajouterUn(m);
                }}
              >
                {m.nom}
              </Bouton>
            ))}
          </div>
        </section>
      ) : (
        <form
          className="formulaire"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            enregistrer();
          }}
        >
          <Texte variante="titre3" balise="h2">
            {t.modifier}
          </Texte>
          <Champ
            libelle={t.champs.nom}
            valeur={brouillon.nom}
            longueurMax={LONGUEUR_NOM_MAX}
            {...(erreurs?.erreurNom === undefined ? {} : { erreur: erreurs.erreurNom })}
            onChange={(e) => {
              setBrouillon({ ...brouillon, nom: e.target.value });
            }}
          />
          <Champ
            libelle={t.champs.duree}
            type="number"
            inputMode="numeric"
            valeur={brouillon.duree}
            {...(erreurs?.erreurDuree === undefined ? {} : { erreur: erreurs.erreurDuree })}
            onChange={(e) => {
              setBrouillon({ ...brouillon, duree: e.target.value });
            }}
          />
          <Champ
            libelle={t.champs.fois}
            type="number"
            inputMode="numeric"
            valeur={brouillon.fois}
            {...(erreurs?.erreurFois === undefined ? {} : { erreur: erreurs.erreurFois })}
            onChange={(e) => {
              setBrouillon({ ...brouillon, fois: e.target.value });
            }}
          />
          <Champ
            libelle={t.champs.trajet}
            type="number"
            inputMode="numeric"
            valeur={brouillon.trajet}
            aide={t.champs.trajetAide(trajetParDefaut)}
            {...(erreurs?.erreurTrajet === undefined ? {} : { erreur: erreurs.erreurTrajet })}
            onChange={(e) => {
              setBrouillon({ ...brouillon, trajet: e.target.value });
            }}
          />
          <fieldset className="jours-choix-groupe">
            <legend className="texte-corps-fort">{t.champs.preferes}</legend>
            <Texte variante="legende" secondaire>
              {t.champs.preferesAide}
            </Texte>
            {MOMENTS.map((m) => (
              <Case
                key={m}
                libelle={`${t.moments[m]} (${plageDuMoment(m)})`}
                coche={brouillon.preferes.includes(m)}
                onChange={() => {
                  setBrouillon({ ...brouillon, preferes: basculer(brouillon.preferes, m) });
                }}
              />
            ))}
          </fieldset>
          <fieldset className="jours-choix-groupe">
            <legend className="texte-corps-fort">{t.champs.interdits}</legend>
            {MOMENTS.map((m) => (
              <Case
                key={m}
                libelle={`${t.moments[m]} (${plageDuMoment(m)})`}
                coche={brouillon.interdits.includes(m)}
                onChange={() => {
                  setBrouillon({ ...brouillon, interdits: basculer(brouillon.interdits, m) });
                }}
              />
            ))}
            {erreurs?.erreurMoments === undefined ? null : (
              <p className="alerte texte-corps" role="alert">
                {erreurs.erreurMoments}
              </p>
            )}
          </fieldset>

          <div className="rangee-boutons">
            <Bouton
              variante="secondaire"
              desactive={position <= 0}
              onClick={() => {
                deplacer(-1);
              }}
            >
              {t.monter}
            </Bouton>
            <Bouton
              variante="secondaire"
              desactive={position < 0 || position >= sports.length - 1}
              onClick={() => {
                deplacer(1);
              }}
            >
              {t.descendre}
            </Bouton>
          </div>

          <div className="rangee-boutons">
            <Bouton type="submit">{t.enregistrer}</Bouton>
            <Bouton
              variante="secondaire"
              onClick={() => {
                fermer("");
              }}
            >
              {t.annuler}
            </Bouton>
          </div>

          {aSupprimer ? (
            <div className="bloc-ecran">
              <Texte variante="corps">{t.avertissement}</Texte>
              <Bouton variante="supprimer" onClick={supprimer}>
                {t.confirmer}
              </Bouton>
              <Bouton
                variante="secondaire"
                onClick={() => {
                  setASupprimer(false);
                }}
              >
                {t.garder}
              </Bouton>
            </div>
          ) : (
            <Bouton
              variante="supprimer"
              onClick={() => {
                setASupprimer(true);
              }}
            >
              {t.supprimer}
            </Bouton>
          )}
        </form>
      )}
    </main>
  );
}
