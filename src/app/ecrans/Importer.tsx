import { useRef, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Case } from "../../composants/Case.tsx";
import { formaterHeure, formaterJourCourt, formaterJourLong } from "../../composants/format.ts";
import { Selection } from "../../composants/Selection.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { appliquerImport, bilanDeLImport, choixParDefaut, type ChoixImport, type ChoixJournee } from "../../import/fusion.ts";
import {
  lireICS,
  TAILLE_MAX_ICS_OCTETS,
  type EvenementImporte,
  type LectureICS,
  type RaisonRefusICS,
  type ResultatICS,
} from "../../import/ics.ts";
import { FichierTropGros, lireFichierOctets, lireFichierTexte } from "../../plateforme/fichiers.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { lien } from "../routes.ts";

const t = fr.importer;
/** On montre ces lignes au plus : le reste est compté. */
const LIGNES_VISIBLES = 10;
const estUnPDF = (f: File): boolean => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");

const estUneImage = (f: File): boolean => /^image\/(png|jpeg|webp)$/.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name);

/** Une image est lue par un moteur de reconnaissance de texte, chargé seulement ici : il pèse environ 5 Mo. */
async function lireUneImage(fichier: File): Promise<ResultatICS> {
  const ocr = await import("../../import/ocr.ts");
  return ocr.lireImage(await lireFichierOctets(fichier, ocr.TAILLE_MAX_IMAGE_OCTETS));
}

/** Un PDF est lu par pdf.js, chargé seulement ici : il pèse lourd et ne sert qu'à cet écran. */
async function lireUnPDF(fichier: File): Promise<ResultatICS> {
  const pdf = await import("../../import/pdf.ts");
  return pdf.lirePDF(await lireFichierOctets(fichier, pdf.TAILLE_MAX_PDF_OCTETS));
}

const CHOIX_JOURNEE: readonly ChoixJournee[] = ["ignorer", "vacances", "examen"];

function ligneDe(e: EvenementImporte): string {
  const { evenement } = e;
  const titre = evenement.titre === "" ? fr.horaire.titreParDefaut : evenement.titre;
  const heures = t.heures(formaterHeure(evenement.debutMinute), formaterHeure(evenement.finMinute));
  if (evenement.repetition === "hebdomadaire") {
    const jour = fr.composants.jours[evenement.jourIndex] ?? "";
    const fin = evenement.jusquau === null ? "" : `, ${t.jusquau(formaterJourCourt(evenement.jusquau))}`;
    return `${titre}, ${jour} ${heures}, ${t.chaqueSemaine}${fin}`;
  }
  return `${titre}, ${evenement.date === null ? "" : formaterJourLong(evenement.date, fr.composants.jours)} ${heures}`;
}

export function Importer() {
  const { etat, magasin } = useDonnees();
  const [lecture, setLecture] = useState<LectureICS | null>(null);
  const [choix, setChoix] = useState<ChoixImport | null>(null);
  const [refus, setRefus] = useState<RaisonRefusICS | null>(null);
  const [enregistres, setEnregistres] = useState<number | null>(null);
  const [enCours, setEnCours] = useState<false | "fichier" | "image">(false);
  const entree = useRef<HTMLInputElement>(null);

  const choisirFichier = async (fichier: File | undefined): Promise<void> => {
    setRefus(null);
    setLecture(null);
    setChoix(null);
    setEnregistres(null);
    if (fichier === undefined) return;
    try {
      setEnCours(estUneImage(fichier) ? "image" : "fichier");
      const resultat = estUneImage(fichier)
        ? await lireUneImage(fichier)
        : estUnPDF(fichier)
          ? await lireUnPDF(fichier)
          : lireICS(await lireFichierTexte(fichier, TAILLE_MAX_ICS_OCTETS), Date.now());
      if (resultat.ok) {
        setLecture(resultat);
        setChoix(choixParDefaut(resultat));
      } else {
        setRefus(resultat.raison);
      }
    } catch (erreur) {
      setRefus(erreur instanceof FichierTropGros ? "trop-gros" : "illisible");
    }
    setEnCours(false);
    if (entree.current !== null) entree.current.value = "";
  };

  const bilan = lecture !== null && choix !== null ? bilanDeLImport(etat.donnees, lecture, choix) : null;

  const enregistrer = (): void => {
    if (lecture === null || choix === null || bilan === null) return;
    magasin.modifier((d) => appliquerImport(d, lecture, choix));
    setEnregistres(bilan.aEnregistrer);
    setLecture(null);
    setChoix(null);
  };

  const basculerExamen = (id: string, coche: boolean): void => {
    setChoix((c) => {
      if (c === null) return c;
      const examens = new Set(c.examens);
      if (coche) examens.add(id);
      else examens.delete(id);
      return { ...c, examens };
    });
  };

  const changerJournee = (id: string, valeur: ChoixJournee): void => {
    setChoix((c) => (c === null ? c : { ...c, journees: new Map(c.journees).set(id, valeur) }));
  };

  const suggeres = lecture?.evenements.filter((e) => e.examenSuggere) ?? [];
  const aRegler = lecture?.journeesEntieres.slice(0, LIGNES_VISIBLES) ?? [];
  const journeesCachees = lecture === null ? 0 : Math.max(0, lecture.journeesEntieres.length - LIGNES_VISIBLES);

  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <a className="lien-retour texte-corps-fort" href={lien("profil")}>
          {t.retour}
        </a>
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
      </header>

      <section className="bloc-ecran" aria-labelledby="titre-fichier">
        <Texte variante="titre3" balise="h2" id="titre-fichier">
          {t.intro}
        </Texte>
        <input
          ref={entree}
          id="fichier-ics"
          className="visuellement-cache"
          type="file"
          accept=".ics,text/calendar,.pdf,application/pdf,image/png,image/jpeg,image/webp"
          tabIndex={-1}
          aria-label={t.fichier}
          onChange={(e) => {
            void choisirFichier(e.target.files?.[0]);
          }}
        />
        <Bouton
          key={lecture === null && enregistres === null ? "choisir" : "autre"}
          variante={lecture === null && enregistres === null ? "principal" : "secondaire"}
          onClick={() => {
            entree.current?.click();
          }}
        >
          {lecture === null && enregistres === null ? t.choisir : t.autreFichier}
        </Bouton>
        {enCours ? (
          <p className="texte-corps" role="status">
            {enCours === "image" ? t.lectureImage : t.lecture}
          </p>
        ) : null}
        {refus === null ? null : (
          <p className="alerte texte-corps" role="alert">
            {t.refus[refus]}
          </p>
        )}
      </section>

      {lecture === null || choix === null || bilan === null ? null : (
        <>
          <section className="bloc-ecran" aria-labelledby="titre-apercu">
            <Texte variante="titre2" balise="h2" id="titre-apercu">
              {t.apercu}
            </Texte>
            <Texte variante="corpsFort">{t.resume(bilan.aEnregistrer)}</Texte>
            {bilan.remplaces > 0 ? <Texte variante="corps">{t.remplace(bilan.remplaces)}</Texte> : null}
            {bilan.gardes > 0 ? <Texte variante="corps">{t.garde(bilan.gardes)}</Texte> : null}
            <ul className="liste-import" aria-label={t.liste}>
              {lecture.evenements.slice(0, LIGNES_VISIBLES).map((e) => (
                <li key={e.evenement.id} className="texte-corps">
                  {ligneDe(e)}
                </li>
              ))}
            </ul>
            {lecture.evenements.length > LIGNES_VISIBLES ? (
              <Texte variante="legende" secondaire>
                {t.autres(lecture.evenements.length - LIGNES_VISIBLES)}
              </Texte>
            ) : null}
            {lecture.avertissements.map((a) => (
              <Texte key={a.code} variante="legende" secondaire>
                {t.avertissements[a.code](a.nombre)}
              </Texte>
            ))}
          </section>

          {suggeres.length === 0 ? null : (
            <section className="bloc-ecran" aria-labelledby="titre-examens">
              <Texte variante="titre3" balise="h2" id="titre-examens">
                {t.examens.titre}
              </Texte>
              <Texte variante="legende" secondaire>
                {t.examens.aide}
              </Texte>
              {suggeres.slice(0, LIGNES_VISIBLES * 2).map((e) => (
                <Case
                  key={e.evenement.id}
                  libelle={ligneDe(e)}
                  coche={choix.examens.has(e.evenement.id)}
                  onChange={(ev) => {
                    basculerExamen(e.evenement.id, ev.target.checked);
                  }}
                />
              ))}
            </section>
          )}

          {aRegler.length === 0 ? null : (
            <section className="bloc-ecran" aria-labelledby="titre-journees">
              <Texte variante="titre3" balise="h2" id="titre-journees">
                {t.journees.titre}
              </Texte>
              <Texte variante="legende" secondaire>
                {t.journees.aide}
              </Texte>
              {aRegler.map((j) => (
                <Selection
                  key={j.id}
                  libelle={`${j.titre === "" ? fr.horaire.titreParDefaut : j.titre}, ${t.journees.du(formaterJourCourt(j.debut), formaterJourCourt(j.fin))}`}
                  valeur={choix.journees.get(j.id) ?? "ignorer"}
                  options={CHOIX_JOURNEE.map((v) => ({ valeur: v, libelle: t.journees.choix[v] }))}
                  onChange={(ev) => {
                    changerJournee(j.id, ev.target.value as ChoixJournee);
                  }}
                />
              ))}
              {journeesCachees > 0 ? (
                <Texte variante="legende" secondaire>
                  {t.journees.autres(journeesCachees)}
                </Texte>
              ) : null}
            </section>
          )}

          <div className="bloc-ecran">
            <Bouton onClick={enregistrer} desactive={bilan.aEnregistrer === 0 && bilan.vacances === 0}>
              {t.enregistrer(bilan.aEnregistrer)}
            </Bouton>
            <a className="bouton bouton-secondaire" href={lien("profil")}>
              <span>{t.annuler}</span>
            </a>
          </div>
        </>
      )}

      {enregistres === null ? null : (
        <section className="bloc-ecran" aria-labelledby="titre-fait">
          <Texte variante="titre2" balise="h2" id="titre-fait">
            <span role="status">{t.fait(enregistres)}</span>
          </Texte>
          <Texte variante="corps" secondaire>
            {t.note}
          </Texte>
          <a className="bouton bouton-principal" href={lien("semaine")}>
            <span>{t.voirSemaine}</span>
          </a>
          <a className="bouton bouton-secondaire" href={lien("horaire")}>
            <span>{t.voirHoraire}</span>
          </a>
        </section>
      )}
    </main>
  );
}
