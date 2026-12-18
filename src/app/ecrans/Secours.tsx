import { useEffect, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { formaterMinuteur } from "../../composants/format.ts";
import { Texte } from "../../composants/Texte.tsx";
import { SECOURS_DUREE_MINUTES } from "../../donnees/imprevus.ts";
import { garderEcranAllume } from "../../plateforme/ecran.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { lien } from "../routes.ts";

const t = fr.secours;
const MS_PAR_MINUTE = 60_000;
const DUREE_MS = SECOURS_DUREE_MINUTES * MS_PAR_MINUTE;
/** Le minuteur se relit quatre fois par seconde : il se calcule avec l'heure, pas en comptant les battements. */
const PAS_DE_LECTURE_MS = 250;

/**
 * L'écran plein de la séance de secours (brief, section 6) : bleu, un minuteur, cinq exercices
 * simples, « Arrête si tu as mal ». Le temps restant vient de l'heure de départ : si l'écran se
 * verrouille, il est juste au retour. Aucun conseil médical.
 */
export function Secours({ seanceId }: { seanceId: string | null }) {
  const { etat, magasin } = useDonnees();
  const seance = seanceId === null ? null : (etat.donnees.seances.find((s) => s.id === seanceId) ?? null);

  const [debut, setDebut] = useState<number | null>(null);
  const [maintenant, setMaintenant] = useState(0);
  const [termine, setTermine] = useState(false);

  const ecoule = debut === null ? 0 : Math.min(DUREE_MS, Math.max(0, maintenant - debut));
  const fini = termine || (debut !== null && ecoule >= DUREE_MS);
  const enCours = debut !== null && !fini;
  const restantMs = fini && termine ? 0 : DUREE_MS - ecoule;

  useEffect(() => {
    if (!enCours) return;
    const lire = (): void => {
      setMaintenant(Date.now());
    };
    const minuterie = window.setInterval(lire, PAS_DE_LECTURE_MS);
    // Au retour d'un écran verrouillé, on relit tout de suite.
    document.addEventListener("visibilitychange", lire);
    return () => {
      window.clearInterval(minuterie);
      document.removeEventListener("visibilitychange", lire);
    };
  }, [enCours]);

  useEffect(() => {
    if (!enCours) return;
    let relacher: (() => void) | null = null;
    let annule = false;
    void garderEcranAllume().then((fn) => {
      if (annule) fn();
      else relacher = fn;
    });
    return () => {
      annule = true;
      relacher?.();
    };
  }, [enCours]);

  const commencer = (): void => {
    const maintenantMs = Date.now();
    setDebut(maintenantMs);
    setMaintenant(maintenantMs);
  };

  const marquerFaite = (): void => {
    if (seance === null) return;
    magasin.modifier((d) => ({
      ...d,
      seances: d.seances.map((s) => (s.id === seance.id ? { ...s, etat: "faite" } : s)),
    }));
    window.location.hash = lien("semaine");
  };

  const exercices = t.exercices;
  const parExercice = DUREE_MS / exercices.length;
  const rang = Math.min(exercices.length - 1, Math.floor(ecoule / parExercice));
  const exercice = exercices[rang];

  if (seanceId !== null && seance === null) {
    return (
      <main className="ecran-secours">
        <div className="colonne ecran-secours-contenu">
          <Texte variante="titre2" balise="h1">
            {t.titre}
          </Texte>
          <Texte variante="corps">{t.inconnue}</Texte>
          <a className="bouton bouton-principal" href={lien("semaine")}>
            <span>{t.retour}</span>
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="ecran-secours">
      <div className="colonne ecran-secours-contenu">
        <Texte variante="titre2" balise="h1">
          {t.titre}
        </Texte>
        {debut === null ? <Texte variante="corps">{t.intro}</Texte> : null}

        <div role="timer" aria-label={t.tempsRestant} className="minuteur">
          <Texte variante="chiffreXL" balise="p" chiffres>
            {formaterMinuteur(restantMs)}
          </Texte>
        </div>

        {enCours && exercice !== undefined ? (
          <section className="exercice" aria-labelledby="titre-exercice">
            <Texte variante="legende">{t.exerciceSur(rang + 1, exercices.length)}</Texte>
            <Texte variante="titre2" balise="h2" id="titre-exercice">
              {exercice.nom}
            </Texte>
            <Texte variante="corps">{exercice.texte}</Texte>
          </section>
        ) : null}

        {debut === null ? (
          <ol className="exercices-liste">
            {exercices.map((e) => (
              <li key={e.nom} className="texte-corps">
                {e.nom}
              </li>
            ))}
          </ol>
        ) : null}

        {fini ? <Texte variante="titre3">{t.fini}</Texte> : null}

        <Texte variante="corpsFort">{t.arret}</Texte>

        <div className="bloc-ecran">
          {debut === null ? (
            <>
              <Bouton key="commencer" onClick={commencer}>
                {t.commencer}
              </Bouton>
              <a className="bouton bouton-secondaire" href={lien("semaine")}>
                <span>{t.retour}</span>
              </a>
            </>
          ) : enCours ? (
            <Bouton
              key="terminer"
              variante="secondaire"
              onClick={() => {
                setTermine(true);
              }}
            >
              {t.terminer}
            </Bouton>
          ) : (
            <>
              {seance !== null && seance.etat !== "faite" ? (
                <Bouton key="faite" onClick={marquerFaite}>
                  {t.marquerFaite}
                </Bouton>
              ) : null}
              <a
                className={`bouton ${seance !== null && seance.etat !== "faite" ? "bouton-secondaire" : "bouton-principal"}`}
                href={lien("semaine")}
              >
                <span>{t.retour}</span>
              </a>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
