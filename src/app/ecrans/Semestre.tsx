import { useMemo, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { formaterDuree, formaterHeure, formaterJourLong, formaterSemaine } from "../../composants/format.ts";
import { Ligne, Liste } from "../../composants/Ligne.tsx";
import { Selection } from "../../composants/Selection.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { Trace } from "../../composants/Trace.tsx";
import { allegerSemaines, minimumsProposes, remettreAuRythmeNormal, seancesParSemaineNormal } from "../../donnees/allegements.ts";
import { vueDuSemestre, type SemaineDuSemestre } from "../../donnees/semestre.ts";
import { rythmeDeRetour } from "../../placement/index.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { useMaintenant } from "../maintenant.ts";
import { lien } from "../routes.ts";

const t = fr.semestre;

function phraseDEtat(etat: keyof typeof t.etats, serrees: number): string {
  if (etat === "des-semaines-serrees") return t.etats["des-semaines-serrees"](serrees);
  return t.etats[etat];
}

function resumeDeLaSemaine(s: SemaineDuSemestre): string {
  const parties: string[] = [];
  if (s.allegee !== null) parties.push(t.serrees.allegee(s.allegee));
  else if (s.retourEnDouceur) parties.push(t.serrees.reprise);
  if (s.etat !== null && s.etat !== "ample") parties.push(t.serrees.etats[s.etat]);
  if (s.nombreExamens > 0) parties.push(t.serrees.examens(s.nombreExamens));
  return `${parties.join(". ")}.`;
}

/** Le semestre : la place libre semaine après semaine, les semaines serrées, les examens et le mode examens. */
export function Semestre() {
  const { etat, magasin } = useDonnees();
  const donnees = etat.donnees;
  const maintenant = useMaintenant();
  const [ouvert, setOuvert] = useState(false);
  const [minimum, setMinimum] = useState(1);
  const [annonce, setAnnonce] = useState("");

  const vue = useMemo(() => vueDuSemestre(donnees, maintenant), [donnees, maintenant]);
  const normal = seancesParSemaineNormal(donnees);
  const minimums = minimumsProposes(donnees);
  const minimumChoisi = Math.min(minimum, normal);

  const enListe = vue.semaines.filter((s) => s.serree || s.modeExamensPropose || s.allegee !== null);
  const nombreSerrees = vue.semaines.filter((s) => s.serree || s.modeExamensPropose).length;
  const allegees = vue.semaines.filter((s) => s.allegee !== null);
  const aSaisir = vue.etat === "sans-horaire" || vue.etat === "sans-sport";

  function confirmer() {
    const lundis = vue.aAlleger;
    magasin.modifier((d) => allegerSemaines(d, lundis, minimumChoisi));
    setAnnonce(t.mode.annonces.allegees(lundis.length));
    setOuvert(false);
  }

  function remettre() {
    const lundis = allegees.map((s) => s.lundi);
    magasin.modifier((d) => remettreAuRythmeNormal(d, lundis));
    setAnnonce(t.mode.annonces.remises);
  }

  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <Texte variante="titre1" balise="h1" className="visuellement-cache">
          {fr.app.onglets.semestre}
        </Texte>
        <Texte variante="titre1" balise="p">
          {phraseDEtat(vue.etat, nombreSerrees)}
        </Texte>
      </header>

      <p className="annonce texte-legende" role="status" aria-live="polite">
        {annonce}
      </p>

      {aSaisir ? (
        <div className="bloc-ecran">
          <a className="bouton bouton-principal" href={lien(vue.etat === "sans-horaire" ? "horaire" : "sports")}>
            <span>{vue.etat === "sans-horaire" ? fr.app.versHoraire : fr.semaine.pourCommencer.choisirSports}</span>
          </a>
        </div>
      ) : (
        <>
          <section className="bloc-ecran" aria-labelledby="titre-trace">
            <Texte variante="titre2" balise="h2" id="titre-trace">
              {t.trace.titre}
            </Texte>
            <Trace
              points={vue.semaines.map((s) => ({ libelle: s.numero, placeMinutes: s.placeMinutes }))}
              besoinMinutes={vue.besoinMinutes}
              indexCourant={vue.indexCourant}
              note={t.trace.note(formaterDuree(vue.besoinMinutes).replaceAll(" ", "\u00a0"))}
            />
          </section>

          <section className="bloc-ecran" aria-labelledby="titre-serrees">
            <Texte variante="titre2" balise="h2" id="titre-serrees">
              {t.serrees.titre}
            </Texte>
            {enListe.length === 0 ? (
              <Texte variante="corps" secondaire>
                {t.serrees.vide}
              </Texte>
            ) : (
              <Liste libelle={t.serrees.titre}>
                {enListe.map((s) => (
                  <Ligne
                    key={s.lundi}
                    titre={t.serrees.semaine(s.numero)}
                    detail={formaterSemaine(s.lundi)}
                    sousTitre={resumeDeLaSemaine(s)}
                    {...(s.placeMinutes === null ? {} : { duree: `${formaterDuree(s.placeMinutes)} ${t.serrees.libre}` })}
                  />
                ))}
              </Liste>
            )}
          </section>

          {vue.aAlleger.length > 0 || allegees.length > 0 ? (
            <section className="bloc-ecran" aria-labelledby="titre-mode">
              <Texte variante="titre2" balise="h2" id="titre-mode">
                {t.mode.titre}
              </Texte>
              <Texte variante="corps" secondaire>
                {t.mode.intro}
              </Texte>
              {vue.aAlleger.length > 0 && !ouvert ? (
                <div>
                  <Bouton
                    key="ouvrir"
                    onClick={() => {
                      setAnnonce("");
                      setOuvert(true);
                    }}
                  >
                    {t.mode.alleger}
                  </Bouton>
                </div>
              ) : null}
              {ouvert ? (
                <div className="formulaire">
                  <Selection
                    libelle={t.mode.garder}
                    valeur={String(minimumChoisi)}
                    options={minimums.map((n) => ({ valeur: String(n), libelle: t.mode.option(n) }))}
                    onChange={(ev) => {
                      setMinimum(Number(ev.target.value));
                    }}
                  />
                  <Texte variante="legende" secondaire>
                    {t.mode.reprise(rythmeDeRetour(normal, minimumChoisi, 1), normal)}
                  </Texte>
                  <div className="rangee-boutons">
                    <Bouton key="confirmer" onClick={confirmer}>
                      {t.mode.confirmer(vue.aAlleger.length)}
                    </Bouton>
                    <Bouton
                      key="annuler"
                      variante="secondaire"
                      onClick={() => {
                        setOuvert(false);
                      }}
                    >
                      {t.mode.annuler}
                    </Bouton>
                  </div>
                </div>
              ) : null}
              {allegees.length > 0 && !ouvert ? (
                <div>
                  <Bouton key="remettre" variante="secondaire" onClick={remettre}>
                    {t.mode.remettre}
                  </Bouton>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="bloc-ecran" aria-labelledby="titre-examens">
            <Texte variante="titre2" balise="h2" id="titre-examens">
              {t.examens.titre}
            </Texte>
            {vue.examens.length === 0 ? (
              <Texte variante="corps" secondaire>
                {t.examens.vide}
              </Texte>
            ) : (
              <Liste libelle={t.examens.titre}>
                {vue.examens.map((e) => (
                  <Ligne
                    key={e.id}
                    titre={e.titre === "" ? fr.horaire.titreParDefaut : e.titre}
                    detail={`${formaterJourLong(e.jour, fr.composants.jours)}, ${formaterHeure(e.debutMinute)}`}
                  />
                ))}
              </Liste>
            )}
          </section>
        </>
      )}
    </main>
  );
}
