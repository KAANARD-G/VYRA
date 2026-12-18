import { useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Case } from "../../composants/Case.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { formaterDuree, formaterHeure, formaterJourLong } from "../../composants/format.ts";
import { Liste, Ligne } from "../../composants/Ligne.tsx";
import { Selection } from "../../composants/Selection.tsx";
import { Semaine, type BlocSemaine } from "../../composants/Semaine.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { evenementsExemple } from "../../donnees/exemple.ts";
import { evenementsDeLaSemaine, lundiDe } from "../../donnees/evenements.ts";
import type { EvenementStocke } from "../../donnees/types.ts";
import { ajouterJours, versHeureLocale } from "../../placement/index.ts";
import { nouvelIdentifiant } from "../../plateforme/fichiers.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { useMaintenant } from "../maintenant.ts";
import { lien } from "../routes.ts";

const t = fr.horaire;
const MINUTES_PAR_HEURE = 60;

/** « 08:15 » vers des minutes, ou `null` si ce n'est pas une heure. */
export function enMinutes(heure: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(heure);
  if (m === null) return null;
  const minutes = Number(m[1]) * MINUTES_PAR_HEURE + Number(m[2]);
  return Number(m[1]) < 24 && Number(m[2]) < 60 ? minutes : null;
}

interface Brouillon {
  /** `null` pour un nouveau cours. */
  readonly id: string | null;
  readonly titre: string;
  readonly jourIndex: number;
  readonly debut: string;
  readonly fin: string;
  readonly chaqueSemaine: boolean;
  readonly date: string;
  /** Vrai pour un examen : il compte dans la semaine et dans le semestre. */
  readonly examen?: boolean;
}

function brouillonDepuis(e: EvenementStocke, jour: string): Brouillon {
  return {
    id: e.id,
    titre: e.titre === t.titreParDefaut || e.titre === t.titreExamenParDefaut ? "" : e.titre,
    jourIndex: e.jourIndex,
    debut: formaterHeure(e.debutMinute),
    fin: formaterHeure(e.finMinute),
    chaqueSemaine: e.repetition === "hebdomadaire",
    date: e.date ?? jour,
    examen: e.type === "examen",
  };
}

interface Verification {
  readonly debutMinute: number | null;
  readonly finMinute: number | null;
  readonly erreurDebut: string | undefined;
  readonly erreurFin: string | undefined;
  readonly erreurDate: string | undefined;
  readonly valide: boolean;
}

export function verifierBrouillon(b: Brouillon): Verification {
  const debutMinute = enMinutes(b.debut);
  const finMinute = enMinutes(b.fin);
  const erreurDebut = debutMinute === null ? t.erreurs.heure : undefined;
  const erreurFin = finMinute === null ? t.erreurs.heure : debutMinute !== null && finMinute <= debutMinute ? t.erreurs.fin : undefined;
  const erreurDate = !b.chaqueSemaine && !/^\d{4}-\d{2}-\d{2}$/.test(b.date) ? t.erreurs.date : undefined;
  return { debutMinute, finMinute, erreurDebut, erreurFin, erreurDate, valide: erreurDebut === undefined && erreurFin === undefined && erreurDate === undefined };
}

function enEvenement(b: Brouillon, v: Verification, ancien: EvenementStocke | undefined): EvenementStocke {
  return {
    id: b.id ?? nouvelIdentifiant(),
    // Un examen décoché redevient un cours ; un travail ou un temps perso reste ce qu'il est.
    type: b.examen === true ? "examen" : ancien === undefined || ancien.type === "examen" ? "cours" : ancien.type,
    titre: b.titre.trim() === "" ? (b.examen === true ? t.titreExamenParDefaut : t.titreParDefaut) : b.titre.trim(),
    repetition: b.chaqueSemaine ? "hebdomadaire" : "aucune",
    jourIndex: b.jourIndex,
    date: b.chaqueSemaine ? null : b.date,
    debutMinute: v.debutMinute ?? 0,
    finMinute: v.finMinute ?? 0,
    depuis: ancien?.depuis ?? null,
    jusquau: ancien?.jusquau ?? null,
    exceptions: ancien?.exceptions ?? [],
    source: ancien?.source ?? "saisie",
    idOrigine: ancien?.idOrigine ?? null,
  };
}

const OPTIONS_JOURS = fr.composants.jours.map((libelle, i) => ({ valeur: String(i), libelle }));

export function Horaire() {
  const { etat, magasin } = useDonnees();
  const { evenements } = etat.donnees;
  const aujourdhui = versHeureLocale(useMaintenant()).jour;
  const lundi = lundiDe(aujourdhui);

  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [copie, setCopie] = useState<ReadonlySet<number> | null>(null);
  const [annonce, setAnnonce] = useState("");

  const dessines = evenementsDeLaSemaine(evenements, lundi).filter(({ evenement }) => evenement.type === "cours" || evenement.type === "examen");
  const blocs: BlocSemaine[] = dessines.map(({ evenement, jourIndex }) => ({
    id: evenement.id,
    jourIndex,
    debutMinute: evenement.debutMinute,
    finMinute: evenement.finMinute,
    type: evenement.type === "examen" ? "examen" : "cours",
    titre: evenement.titre,
  }));
  const nombreDeCours = evenements.filter((e) => e.type === "cours").length;
  const aListerLesCours = evenements.some((e) => e.type === "cours" || e.type === "examen");
  const verification = brouillon === null ? null : verifierBrouillon(brouillon);
  const ancien = brouillon?.id === null || brouillon === null ? undefined : evenements.find((e) => e.id === brouillon.id);

  const ouvrirNouveau = (jourIndex: number, debutMinute: number, finMinute: number): void => {
    setCopie(null);
    setAnnonce("");
    setBrouillon({
      id: null,
      titre: "",
      jourIndex,
      debut: formaterHeure(debutMinute),
      fin: formaterHeure(finMinute),
      chaqueSemaine: true,
      date: ajouterJours(lundi, jourIndex),
    });
  };

  const choisirBloc = (bloc: BlocSemaine): void => {
    const trouve = evenements.find((e) => e.id === bloc.id);
    if (trouve === undefined) return;
    setCopie(null);
    setAnnonce("");
    setBrouillon(brouillonDepuis(trouve, ajouterJours(lundi, trouve.jourIndex)));
  };

  const enregistrer = (): void => {
    if (brouillon === null || !verification?.valide) return;
    const evenement = enEvenement(brouillon, verification, ancien);
    magasin.modifier((d) => ({
      ...d,
      evenements: ancien === undefined ? [...d.evenements, evenement] : d.evenements.map((e) => (e.id === evenement.id ? evenement : e)),
    }));
    setBrouillon(null);
    setAnnonce(t.annonces.enregistre);
  };

  const supprimer = (): void => {
    if (brouillon?.id == null) return;
    const id = brouillon.id;
    magasin.modifier((d) => ({ ...d, evenements: d.evenements.filter((e) => e.id !== id) }));
    setBrouillon(null);
    setCopie(null);
    setAnnonce(t.annonces.supprime);
  };

  const copier = (): void => {
    if (ancien === undefined || copie === null || copie.size === 0) return;
    const copies = [...copie].map((jourIndex) => ({ ...ancien, id: nouvelIdentifiant(), jourIndex, date: ancien.date === null ? null : ajouterJours(lundi, jourIndex) }));
    magasin.modifier((d) => ({ ...d, evenements: [...d.evenements, ...copies] }));
    setCopie(null);
    setBrouillon(null);
    setAnnonce(t.annonces.copie);
  };

  const chargerExemple = (): void => {
    magasin.modifier((d) => ({ ...d, evenements: [...d.evenements, ...evenementsExemple()] }));
    setAnnonce(t.annonces.exemple);
  };

  const effacerExemple = (): void => {
    magasin.modifier((d) => ({ ...d, evenements: d.evenements.filter((e) => e.source !== "exemple") }));
    setBrouillon(null);
    setAnnonce("");
  };

  const aDesExemples = evenements.some((e) => e.source === "exemple");

  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <a className="lien-retour texte-corps-fort" href={lien("profil")}>
          {t.retour}
        </a>
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.intro}
        </Texte>
        <Texte variante="legende" secondaire>
          {t.reste}
        </Texte>
      </header>

      <Semaine blocs={blocs} onBloc={choisirBloc} {...(brouillon?.id == null ? {} : { selectionId: brouillon.id })} onDessin={ouvrirNouveau} titres />

      <p className="annonce texte-legende" role="status" aria-live="polite">
        {annonce === "" ? t.resume(nombreDeCours) : annonce}
      </p>

      {!aListerLesCours ? null : (
        <section className="bloc-ecran" aria-labelledby="titre-cours">
          <Texte variante="titre3" balise="h2" id="titre-cours">
            {t.liste}
          </Texte>
          <Liste libelle={t.liste}>
            {[...evenements]
              .filter((e) => e.type === "cours" || e.type === "examen")
              .sort((a, b) => a.jourIndex - b.jourIndex || a.debutMinute - b.debutMinute)
              .map((e) => (
                <Ligne
                  key={e.id}
                  icone="cours"
                  titre={e.titre}
                  detail={`${e.repetition === "aucune" && e.date !== null ? formaterJourLong(e.date, fr.composants.jours) : (fr.composants.jours[e.jourIndex] ?? "")}, ${formaterHeure(e.debutMinute)} ${fr.composants.semaine.a} ${formaterHeure(e.finMinute)}`}
                  duree={formaterDuree(e.finMinute - e.debutMinute)}
                  onClick={() => {
                    setCopie(null);
                    setAnnonce("");
                    setBrouillon(brouillonDepuis(e, ajouterJours(lundi, e.jourIndex)));
                  }}
                />
              ))}
          </Liste>
        </section>
      )}

      {brouillon === null || verification === null ? (
        <div className="bloc-ecran">
          <Bouton
            onClick={() => {
              ouvrirNouveau(0, 8 * MINUTES_PAR_HEURE + 15, 10 * MINUTES_PAR_HEURE);
            }}
          >
            {t.ajouter}
          </Bouton>
          {nombreDeCours === 0 ? (
            <>
              <Bouton variante="secondaire" onClick={chargerExemple}>
                {t.exemple}
              </Bouton>
              <Texte variante="legende" secondaire>
                {t.exempleNote}
              </Texte>
            </>
          ) : null}
          {aDesExemples ? (
            <Bouton variante="secondaire" onClick={effacerExemple}>
              {t.viderExemple}
            </Bouton>
          ) : null}
        </div>
      ) : (
        <form
          className="formulaire"
          onSubmit={(e) => {
            e.preventDefault();
            enregistrer();
          }}
        >
          <Texte variante="titre3" balise="h2">
            {brouillon.id === null ? t.nouveau : t.modifier}
          </Texte>
          <Champ
            libelle={t.champs.titre}
            aide={t.champs.titreAide}
            valeur={brouillon.titre}
            longueurMax={60}
            onChange={(e) => {
              setBrouillon({ ...brouillon, titre: e.target.value });
            }}
          />
          <Case
            libelle={t.champs.examen}
            coche={brouillon.examen === true}
            onChange={(e) => {
              setBrouillon({ ...brouillon, examen: e.target.checked, ...(e.target.checked ? { chaqueSemaine: false } : {}) });
            }}
          />
          <Selection
            libelle={t.champs.jour}
            valeur={String(brouillon.jourIndex)}
            options={OPTIONS_JOURS}
            onChange={(e) => {
              setBrouillon({ ...brouillon, jourIndex: Number(e.target.value) });
            }}
          />
          <Champ
            libelle={t.champs.debut}
            type="time"
            pas={900}
            valeur={brouillon.debut}
            {...(verification.erreurDebut === undefined ? {} : { erreur: verification.erreurDebut })}
            onChange={(e) => {
              setBrouillon({ ...brouillon, debut: e.target.value });
            }}
          />
          <Champ
            libelle={t.champs.fin}
            type="time"
            pas={900}
            valeur={brouillon.fin}
            {...(verification.erreurFin === undefined ? {} : { erreur: verification.erreurFin })}
            onChange={(e) => {
              setBrouillon({ ...brouillon, fin: e.target.value });
            }}
          />
          <Case
            libelle={t.champs.chaqueSemaine}
            coche={brouillon.chaqueSemaine}
            onChange={(e) => {
              setBrouillon({ ...brouillon, chaqueSemaine: e.target.checked });
            }}
          />
          {brouillon.chaqueSemaine ? null : (
            <Champ
              libelle={t.champs.date}
              type="date"
              valeur={brouillon.date}
              {...(verification.erreurDate === undefined ? {} : { erreur: verification.erreurDate })}
              onChange={(e) => {
                setBrouillon({ ...brouillon, date: e.target.value });
              }}
            />
          )}

          <Bouton type="submit" desactive={!verification.valide}>
            {t.enregistrer}
          </Bouton>

          {ancien === undefined ? null : copie === null ? (
            <Bouton
              variante="secondaire"
              icone="semaine"
              onClick={() => {
                setCopie(new Set());
              }}
            >
              {t.copier}
            </Bouton>
          ) : (
            <fieldset className="jours-choix-groupe">
              <legend className="texte-corps-fort">{t.copierVers}</legend>
              <div className="jours-choix">
                {fr.composants.jours.map((jour, i) =>
                  i === ancien.jourIndex ? null : (
                    <Bouton
                      key={jour}
                      variante="secondaire"
                      appuye={copie.has(i)}
                      onClick={() => {
                        const suivant = new Set(copie);
                        if (suivant.has(i)) suivant.delete(i);
                        else suivant.add(i);
                        setCopie(suivant);
                      }}
                    >
                      {jour}
                    </Bouton>
                  ),
                )}
              </div>
              <Bouton variante="secondaire" desactive={copie.size === 0} onClick={copier}>
                {t.copierConfirmer}
              </Bouton>
            </fieldset>
          )}

          <div className="rangee-boutons">
            <Bouton
              variante="secondaire"
              onClick={() => {
                setBrouillon(null);
                setCopie(null);
              }}
            >
              {t.annuler}
            </Bouton>
            {brouillon.id === null ? null : (
              <Bouton variante="supprimer" onClick={supprimer}>
                {t.supprimer}
              </Bouton>
            )}
          </div>
        </form>
      )}
    </main>
  );
}
