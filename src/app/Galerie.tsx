import { useEffect, useState, type ReactNode } from "react";

import { Bouton } from "../composants/Bouton.tsx";
import { Champ } from "../composants/Champ.tsx";
import { Icone, NOMS_ICONES } from "../composants/Icone.tsx";
import { Liste, Ligne } from "../composants/Ligne.tsx";
import { Semaine, type BlocSemaine } from "../composants/Semaine.tsx";
import { Texte } from "../composants/Texte.tsx";
import { Trace, type PointDonnee } from "../composants/Trace.tsx";
import { fr } from "../textes/fr.ts";
import { galerie as t } from "../textes/galerie.ts";
import type { NomTexte } from "../theme/theme.ts";
import "./galerie.css";

/*
 * Galerie des composants : sert à valider le style dans les deux thèmes, sur mobile et ordinateur.
 * Toutes les données ci-dessous sont inventées. Cette page n'est pas publiée en production.
 */

const h = (heures: number, minutes = 0) => heures * 60 + minutes;

const cours = (jourIndex: number, debut: number, fin: number): BlocSemaine => ({
  jourIndex,
  debutMinute: debut,
  finMinute: fin,
  type: "cours",
  titre: t.semaine.cours,
});

const COURS: BlocSemaine[] = [
  cours(0, h(8, 15), h(10)),
  cours(0, h(10, 15), h(12)),
  cours(1, h(8, 15), h(10)),
  cours(1, h(13, 15), h(15)),
  cours(2, h(10, 15), h(12)),
  cours(3, h(8, 15), h(12)),
  cours(3, h(14, 15), h(16)),
  cours(4, h(9, 15), h(12)),
];

const EXAMENS: BlocSemaine[] = [
  { jourIndex: 2, debutMinute: h(9), finMinute: h(11), type: "examen", titre: t.semaine.examen },
  { jourIndex: 4, debutMinute: h(14), finMinute: h(16), type: "examen", titre: t.semaine.examen },
];

/** Pendant les examens, les cours des jours d'examen n'ont plus lieu. */
const COURS_HORS_EXAMENS: BlocSemaine[] = COURS.filter((c) => !EXAMENS.some((e) => e.jourIndex === c.jourIndex));

const SPORT_MARDI: BlocSemaine = { jourIndex: 1, debutMinute: h(12), finMinute: h(13, 15), type: "sport", titre: t.semaine.sport };
const SPORT_JEUDI: BlocSemaine = { jourIndex: 3, debutMinute: h(17), finMinute: h(18, 15), type: "sport", titre: t.semaine.sport };
const SPORT_SAMEDI: BlocSemaine = { jourIndex: 5, debutMinute: h(10), finMinute: h(11, 15), type: "sport", titre: t.semaine.sport };

const PROPOSITION: BlocSemaine[] = [
  { jourIndex: 3, debutMinute: h(12, 15), finMinute: h(13, 30), type: "proposition", titre: t.semaine.proposition1 },
  { jourIndex: 4, debutMinute: h(12), finMinute: h(13, 15), type: "conflit", titre: t.semaine.conflit },
];

const semaines = (...places: (number | null)[]): PointDonnee[] =>
  places.map((placeMinutes, i) => ({ libelle: String(12 + i), placeMinutes }));

const STYLES_TEXTE: readonly NomTexte[] = [
  "chiffreXL",
  "chiffreM",
  "titre1",
  "titre2",
  "titre3",
  "corps",
  "corpsFort",
  "legende",
  "onglet",
];

type ChoixTheme = "systeme" | "sombre" | "clair";

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="galerie-section">
      <Texte variante="titre2" balise="h2">
        {titre}
      </Texte>
      {children}
    </section>
  );
}

export function Galerie() {
  const [theme, setTheme] = useState<ChoixTheme>("systeme");
  const [trajet, setTrajet] = useState("20");
  const [debut, setDebut] = useState("25");

  useEffect(() => {
    const racine = document.documentElement;
    if (theme === "systeme") racine.removeAttribute("data-theme");
    else racine.dataset.theme = theme;
    return () => {
      racine.removeAttribute("data-theme");
    };
  }, [theme]);

  return (
    <main className="colonne galerie">
      <header className="galerie-entete">
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.intro}
        </Texte>
        <div className="galerie-theme" role="group" aria-label={t.theme.titre}>
          {(["systeme", "sombre", "clair"] as const).map((choix) => (
            <Bouton
              key={choix}
              variante="secondaire"
              appuye={theme === choix}
              onClick={() => {
                setTheme(choix);
              }}
            >
              {t.theme[choix]}
            </Bouton>
          ))}
        </div>
      </header>

      <Section titre={t.sections.texte}>
        <div className="galerie-texte">
          {STYLES_TEXTE.map((variante) => (
            <div key={variante} className="galerie-echantillon">
              <Texte variante="legende" secondaire>
                {variante}
              </Texte>
              <Texte variante={variante} balise="div">
                {t.texte[variante]}
              </Texte>
            </div>
          ))}
        </div>
      </Section>

      <Section titre={t.sections.boutons}>
        <div className="galerie-pile">
          <Bouton>{t.boutons.principal}</Bouton>
          <Bouton variante="secondaire">{t.boutons.secondaire}</Bouton>
          <Bouton variante="supprimer">{t.boutons.supprimer}</Bouton>
          <Bouton desactive>{t.boutons.desactive}</Bouton>
          <Bouton chargement>{t.boutons.chargement}</Bouton>
          <Bouton variante="secondaire" icone="semaine">
            {t.boutons.avecIcone}
          </Bouton>
        </div>
      </Section>

      <Section titre={t.sections.champs}>
        <div className="galerie-pile">
          <Champ
            libelle={t.champs.libelle}
            valeur={trajet}
            onChange={(e) => {
              setTrajet(e.target.value);
            }}
            aide={t.champs.aide}
            inputMode="numeric"
          />
          <Champ
            libelle={t.champs.erreurLibelle}
            valeur={debut}
            onChange={(e) => {
              setDebut(e.target.value);
            }}
            erreur={t.champs.erreur}
          />
          <Champ libelle={t.champs.desactiveLibelle} valeur="" onChange={() => undefined} desactive />
        </div>
      </Section>

      <Section titre={t.sections.lignes}>
        <Liste libelle={t.lignes.titre}>
          <Ligne icone="course" titre={t.lignes.course} detail={t.lignes.detailCourse} duree="1 h 15" onClick={() => undefined} />
          <Ligne icone="muscu" titre={t.lignes.muscu} detail={t.lignes.detailMuscu} duree="1 h 15" onClick={() => undefined} />
          <Ligne icone="natation" titre={t.lignes.natation} detail={t.lignes.detailNatation} duree="1 h 15" />
        </Liste>
        <Liste libelle={t.lignes.sportsTitre}>
          <Ligne icone="course" titre={t.lignes.course} sousTitre={t.lignes.sousTitreCourse} duree="1 h 15" />
          <Ligne icone="muscu" titre={t.lignes.muscu} sousTitre={t.lignes.sousTitreMuscu} duree="1 h 15" />
        </Liste>
      </Section>

      <Section titre={t.sections.semaine}>
        <Texte variante="legende" secondaire>
          {t.semaine.normal}
        </Texte>
        <Semaine blocs={[...COURS, SPORT_MARDI, SPORT_JEUDI, SPORT_SAMEDI]} aujourdhui={1} titres />
        <Texte variante="legende" secondaire>
          {t.semaine.examens}
        </Texte>
        <Semaine blocs={[...COURS_HORS_EXAMENS, ...EXAMENS, SPORT_SAMEDI]} titres />
        <Texte variante="legende" secondaire>
          {t.semaine.proposition}
        </Texte>
        <Semaine blocs={[...COURS, ...PROPOSITION, SPORT_MARDI]} titres />
      </Section>

      <Section titre={t.sections.trace}>
        <Texte variante="legende" secondaire>
          {t.trace.grand}
        </Texte>
        <Trace points={semaines(480, 450, 400, 150, 300, 420, 500)} besoinMinutes={270} indexCourant={1} note={t.trace.noteGrand} />
        <Texte variante="legende" secondaire>
          {t.trace.petit}
        </Texte>
        <Trace points={semaines(480, 450, 400, 150, 300, 420, 500)} besoinMinutes={270} indexCourant={1} taille="petit" />
        <Texte variante="legende" secondaire>
          {t.trace.juste}
        </Texte>
        <Trace points={semaines(300, 280, 260, 330, 420)} besoinMinutes={270} indexCourant={1} />
        <Texte variante="legende" secondaire>
          {t.trace.incomplet}
        </Texte>
        <Trace points={semaines(400, 380, null, 350, 420)} besoinMinutes={270} indexCourant={0} note={t.trace.noteIncomplet} />
      </Section>

      <Section titre={t.sections.icones}>
        <ul className="galerie-icones">
          {NOMS_ICONES.map((nom) => (
            <li key={nom} className="galerie-icone">
              <Icone nom={nom} />
              <Texte variante="legende" balise="span" secondaire>
                {nom}
              </Texte>
            </li>
          ))}
        </ul>
      </Section>
      <p className="texte-legende secondaire">{fr.composants.semaine.titre}</p>
    </main>
  );
}
