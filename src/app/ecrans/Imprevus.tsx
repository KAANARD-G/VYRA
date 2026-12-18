import { useMemo, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { formaterHeure, formaterJourLong } from "../../composants/format.ts";
import { Selection } from "../../composants/Selection.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { optionsDeReplacement, type DeplacementDeCours, type OptionDeReplacement, type Quand } from "../../donnees/imprevus.ts";
import type { SeanceVue, VueSemaine } from "../../donnees/semaine-vue.ts";
import type { DonneesProfil } from "../../donnees/types.ts";
import { ajouterJours, type Jour } from "../../placement/index.ts";
import { fr } from "../../textes/fr.ts";
import { enMinutes } from "./Horaire.tsx";

const t = fr.semaine;

export type ChoixJournee = "cours" | "temps" | "fatigue" | "saute";
/** « conflit » : un cours touche la séance. « detail » : la personne a demandé depuis le détail. */
export type ModeReplacement = "temps" | "fatigue" | "conflit" | "detail";

/** Les quatre choix de « Ma journée a changé » (brief, section 5.6), chacun en une touche. */
export function PanneauJournee({
  seanceDuJour,
  onChoix,
  onFermer,
}: {
  seanceDuJour: SeanceVue | null;
  onChoix: (choix: ChoixJournee) => void;
  onFermer: () => void;
}) {
  const c = t.journee.choix;
  const sansSeance = seanceDuJour === null;
  return (
    <section className="bloc-ecran panneau-imprevu" aria-labelledby="titre-journee">
      <Texte variante="titre3" balise="h2" id="titre-journee">
        {t.journee.titre}
      </Texte>
      <div className="bloc-ecran">
        <Bouton
          variante="secondaire"
          onClick={() => {
            onChoix("cours");
          }}
        >
          {c.cours}
        </Bouton>
        <Bouton
          variante="secondaire"
          desactive={sansSeance}
          onClick={() => {
            onChoix("temps");
          }}
        >
          {c.temps}
        </Bouton>
        <Bouton
          variante="secondaire"
          desactive={sansSeance}
          onClick={() => {
            onChoix("fatigue");
          }}
        >
          {c.fatigue}
        </Bouton>
        <Bouton
          variante="secondaire"
          desactive={sansSeance}
          onClick={() => {
            onChoix("saute");
          }}
        >
          {c.saute}
        </Bouton>
      </div>
      {sansSeance ? (
        <Texte variante="legende" secondaire>
          {t.journee.aucuneSeance}
        </Texte>
      ) : null}
      <Bouton variante="secondaire" onClick={onFermer}>
        {t.journee.fermer}
      </Bouton>
    </section>
  );
}

/**
 * Un cours a bougé, pour cette semaine seulement. La personne choisit le cours, le jour et les
 * heures ; le cours répété garde sa place les autres semaines.
 */
export function PanneauCours({
  vue,
  lundi,
  principal,
  onEnregistrer,
  onAnnuler,
}: {
  vue: VueSemaine;
  lundi: Jour;
  /** Faux quand un autre bouton principal est déjà à l'écran. */
  principal: boolean;
  onEnregistrer: (evenementId: string, deplacement: DeplacementDeCours) => void;
  onAnnuler: () => void;
}) {
  const cours = vue.evenements;
  const premier = cours[0];
  const [evenementId, setEvenementId] = useState(premier?.id ?? "");
  const choisi = cours.find((e) => e.id === evenementId) ?? premier;
  const [jour, setJour] = useState<string | null>(null);
  const [debut, setDebut] = useState<string | null>(null);
  const [fin, setFin] = useState<string | null>(null);

  if (choisi === undefined) {
    return (
      <section className="bloc-ecran panneau-imprevu" aria-labelledby="titre-cours">
        <Texte variante="titre3" balise="h2" id="titre-cours">
          {t.cours.titre}
        </Texte>
        <Texte variante="corps">{t.cours.aucun}</Texte>
        <Bouton variante="secondaire" onClick={onAnnuler}>
          {t.cours.annuler}
        </Bouton>
      </section>
    );
  }

  const jourOrigine = ajouterJours(lundi, choisi.jourIndex);
  const jourCourant = jour ?? jourOrigine;
  const debutCourant = debut ?? formaterHeure(choisi.debutMinute);
  const finCourante = fin ?? formaterHeure(choisi.finMinute);
  const debutMinute = enMinutes(debutCourant);
  const finMinute = enMinutes(finCourante);
  const erreurFin = debutMinute !== null && finMinute !== null && finMinute <= debutMinute ? t.cours.erreurFin : null;
  const valide = debutMinute !== null && finMinute !== null && erreurFin === null;

  const optionsCours = cours.map((e) => ({
    valeur: e.id,
    libelle: `${e.titre === "" ? fr.horaire.titreParDefaut : e.titre}, ${fr.composants.jours[e.jourIndex] ?? ""} ${formaterHeure(e.debutMinute)}`,
  }));
  const optionsJours = fr.composants.jours.map((_, i) => ({
    valeur: ajouterJours(lundi, i),
    libelle: formaterJourLong(ajouterJours(lundi, i), fr.composants.jours),
  }));

  const enregistrer = (): void => {
    if (debutMinute === null || finMinute === null || erreurFin !== null) return;
    onEnregistrer(choisi.id, {
      jourOrigine,
      jourCible: jourCourant,
      debutMinute,
      finMinute,
    });
  };

  return (
    <form
      className="formulaire panneau-imprevu"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        enregistrer();
      }}
    >
      <Texte variante="titre3" balise="h2" id="titre-cours">
        {t.cours.titre}
      </Texte>
      <Selection
        libelle={t.cours.choix}
        valeur={choisi.id}
        options={optionsCours}
        onChange={(e) => {
          setEvenementId(e.target.value);
          setJour(null);
          setDebut(null);
          setFin(null);
        }}
      />
      <Texte variante="legende" secondaire>
        {t.cours.nouveau}
      </Texte>
      <Selection
        libelle={t.cours.jour}
        valeur={jourCourant}
        options={optionsJours}
        onChange={(e) => {
          setJour(e.target.value);
        }}
      />
      <Champ
        libelle={t.cours.debut}
        type="time"
        pas={300}
        valeur={debutCourant}
        {...(debutMinute === null ? { erreur: t.cours.erreurHeure } : {})}
        onChange={(e) => {
          setDebut(e.target.value);
        }}
      />
      <Champ
        libelle={t.cours.fin}
        type="time"
        pas={300}
        valeur={finCourante}
        {...(finMinute === null ? { erreur: t.cours.erreurHeure } : erreurFin === null ? {} : { erreur: erreurFin })}
        onChange={(e) => {
          setFin(e.target.value);
        }}
      />
      <div className="rangee-boutons">
        <Bouton variante={principal ? "principal" : "secondaire"} type="submit" desactive={!valide}>
          {t.cours.enregistrer}
        </Bouton>
        <Bouton variante="secondaire" onClick={onAnnuler}>
          {t.cours.annuler}
        </Bouton>
      </div>
    </form>
  );
}

const QUAND: Record<ModeReplacement, Quand> = {
  temps: "des-demain",
  fatigue: "des-demain",
  conflit: "maintenant",
  detail: "maintenant",
};

/**
 * Les places proposées pour une séance, la meilleure d'abord, puis deux autres derrière
 * « Voir une autre option ». S'il n'y en a aucune : « Pas de place cette semaine. On reprend lundi. »
 */
export function PanneauReplacement({
  donnees,
  lundi,
  maintenant,
  seance,
  mode,
  principal,
  onChoisir,
  onLaisser,
}: {
  donnees: DonneesProfil;
  lundi: Jour;
  maintenant: number;
  seance: SeanceVue;
  mode: ModeReplacement;
  principal: boolean;
  onChoisir: (option: OptionDeReplacement) => void;
  onLaisser: () => void;
}) {
  const [rang, setRang] = useState(0);
  const resultat = useMemo(
    () => optionsDeReplacement(donnees, lundi, maintenant, seance, QUAND[mode]),
    [donnees, lundi, maintenant, seance, mode],
  );
  const secoursAujourdhui = useMemo(
    () => (mode === "fatigue" ? optionsDeReplacement(donnees, lundi, maintenant, seance, "aujourdhui-secours") : null),
    [donnees, lundi, maintenant, seance, mode],
  );
  const option = resultat.options[rang % Math.max(1, resultat.options.length)];
  const secoursPremier = secoursAujourdhui?.options[0];

  return (
    <section className="bloc-ecran panneau-imprevu" aria-labelledby="titre-replacement">
      <Texte variante="titre3" balise="h2" id="titre-replacement">
        {t.replacement.titre(seance.sportNom)}
      </Texte>
      <Texte variante="legende" secondaire>
        {t.replacement.notes[mode === "detail" ? "conflit" : mode]}
      </Texte>

      {option === undefined ? (
        <Texte variante="corps">{t.replacement.aucune}</Texte>
      ) : (
        <div className="bloc-ecran" aria-live="polite">
          <Texte variante="legende" secondaire>
            {resultat.options.length > 1 ? t.replacement.option(rang + 1, resultat.options.length) : t.replacement.meilleure}
          </Texte>
          <Texte variante="corpsFort" chiffres>
            {t.replacement.place(formaterJourLong(option.jour, fr.composants.jours), formaterHeure(option.debutMinute))}
          </Texte>
          {option.secours ? (
            <Texte variante="legende" secondaire>
              {t.replacement.blocSecours}
            </Texte>
          ) : null}
        </div>
      )}

      <div className="rangee-boutons">
        {option === undefined ? null : (
          <Bouton
            variante={principal ? "principal" : "secondaire"}
            onClick={() => {
              onChoisir(option);
            }}
          >
            {t.replacement.choisir}
          </Bouton>
        )}
        {resultat.options.length > 1 ? (
          <Bouton
            variante="secondaire"
            onClick={() => {
              setRang((r) => (r + 1) % resultat.options.length);
            }}
          >
            {t.replacement.autre}
          </Bouton>
        ) : null}
        {secoursPremier === undefined ? null : (
          <Bouton
            variante="secondaire"
            onClick={() => {
              onChoisir(secoursPremier);
            }}
          >
            {t.replacement.secours}
          </Bouton>
        )}
        <Bouton variante="secondaire" onClick={onLaisser}>
          {t.replacement.laisser}
        </Bouton>
      </div>
      {secoursPremier === undefined ? null : (
        <Texte variante="legende" secondaire>
          {t.replacement.secoursNote}
        </Texte>
      )}
    </section>
  );
}
