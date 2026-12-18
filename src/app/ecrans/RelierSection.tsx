import { useEffect, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { marque } from "../../personnaliser.ts";
import { effacerEtQuitter } from "../../plateforme/partage.ts";
import { fr } from "../../textes/fr.ts";
import { lien } from "../routes.ts";
import { useSynchro } from "../synchro-react.tsx";

const t = fr.profil.relier;

const date = (ms: number): string => new Intl.DateTimeFormat(marque.langue, { dateStyle: "long", timeZone: marque.fuseau }).format(ms);
const dateHeure = (ms: number): string =>
  new Intl.DateTimeFormat(marque.langue, { dateStyle: "short", timeStyle: "short", timeZone: marque.fuseau }).format(ms);

/** La section « Relier mes appareils » de l'écran Profil. Rien ne s'y passe tant que la personne ne relie rien. */
export function RelierSection() {
  const { etat, synchro } = useSynchro();
  const [aRetirer, setARetirer] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [echec, setEchec] = useState<string | null>(null);
  const [secours, setSecours] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState(false);

  // Le code de secours donne accès à tout : il ne reste pas affiché quand l'application passe en arrière-plan.
  useEffect(() => {
    const masquer = (): void => {
      if (document.visibilityState === "hidden") setSecours(null);
    };
    document.addEventListener("visibilitychange", masquer);
    return () => {
      document.removeEventListener("visibilitychange", masquer);
    };
  }, []);

  const relie = etat.statut === "relie";
  // Ouvrir le Profil, c'est ouvrir la liste des appareils : elle se met à jour tout de suite.
  useEffect(() => {
    if (relie) void synchro.synchroniser();
  }, [relie, synchro]);

  if (etat.statut === "non-disponible") return null;

  if (etat.statut === "non-relie") {
    return (
      <section className="bloc-ecran" aria-labelledby="titre-relier">
        <Texte variante="titre2" balise="h2" id="titre-relier">
          {t.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.aide}
        </Texte>
        <Texte variante="legende" secondaire>
          {t.facultatif}
        </Texte>
        <Texte variante="legende" secondaire>
          {t.chiffre}
        </Texte>
        <a className="bouton bouton-secondaire" href={lien("relier")}>
          <span>{t.commencer}</span>
        </a>
      </section>
    );
  }

  if (etat.statut === "retire") {
    return (
      <section className="bloc-ecran" aria-labelledby="titre-relier">
        <Texte variante="titre2" balise="h2" id="titre-relier">
          {t.titre}
        </Texte>
        <p className="alerte texte-corps-fort" role="alert">
          {t.retire.titre}
        </p>
        <Texte variante="corps" secondaire>
          {t.retire.texte}
        </Texte>
        <Bouton
          variante="secondaire"
          onClick={() => {
            void synchro.arreter();
          }}
        >
          {t.retire.action}
        </Bouton>
      </section>
    );
  }

  const nouveaux = etat.appareils.filter((a) => a.nouveau);

  const retirer = async (id: string): Promise<void> => {
    setOccupe(true);
    setEchec(null);
    const ok = await synchro.retirer(id);
    setOccupe(false);
    if (ok) setARetirer(null);
    else setEchec(t.retirerEchec);
  };

  const supprimer = async (): Promise<void> => {
    setOccupe(true);
    setEchec(null);
    const ok = await synchro.supprimerLaCopie();
    setOccupe(false);
    if (ok) setASupprimer(false);
    else setEchec(t.supprimerEchec);
  };

  const quitter = async (): Promise<void> => {
    setOccupe(true);
    await synchro.arreter();
    effacerEtQuitter();
  };

  return (
    <section className="bloc-ecran" aria-labelledby="titre-relier">
      <Texte variante="titre2" balise="h2" id="titre-relier">
        {t.titre}
      </Texte>
      <Texte variante="corps" secondaire>
        {t.chiffre}
      </Texte>

      <div className="annonce-synchro" role="status" aria-live="polite">
        <Texte variante="corps">
          {`${t.derniereMiseAJour} : ${etat.derniereMiseAJour === null ? t.pasEncore : dateHeure(etat.derniereMiseAJour)}`}
        </Texte>
        {etat.enCours ? (
          <Texte variante="legende" secondaire>
            {t.enCours}
          </Texte>
        ) : null}
      </div>
      {etat.erreur === null ? null : (
        <p className="alerte texte-corps" role="alert">
          {t.erreur[etat.erreur]}
        </p>
      )}
      <Bouton
        variante="secondaire"
        chargement={etat.enCours}
        onClick={() => {
          void synchro.synchroniser();
        }}
      >
        {t.maintenant}
      </Bouton>

      {nouveaux.length === 0 ? null : (
        <div className="avertissement" role="status">
          <Texte variante="corpsFort">{t.nouveauAide}</Texte>
          <Bouton variante="secondaire" onClick={synchro.marquerVus}>
            {t.vu}
          </Bouton>
        </div>
      )}

      <Texte variante="titre3" balise="h3" id="titre-appareils">
        {t.appareils}
      </Texte>
      <ul className="liste" aria-labelledby="titre-appareils">
        {etat.appareils.map((a) => (
          <li key={a.id} className="ligne-item">
            <div className="ligne ligne-profil">
              <span className="ligne-texte">
                <span className="ligne-titre texte-corps-fort">{a.cetAppareil ? `${a.nom}, ${t.cetAppareil.toLowerCase()}` : a.nom}</span>
                <span className="texte-legende secondaire">{`${t.reliele} ${date(a.ajouteLe)}`}</span>
                {a.nouveau ? <span className="texte-legende appareil-nouveau">{t.nouveau}</span> : null}
              </span>
              {a.cetAppareil ? null : (
                <Bouton
                  variante="secondaire"
                  desactive={occupe}
                  libelle={`${t.retirer} : ${a.nom}`}
                  onClick={() => {
                    setEchec(null);
                    setARetirer(a.id);
                  }}
                >
                  {t.retirer}
                </Bouton>
              )}
            </div>
          </li>
        ))}
      </ul>

      {aRetirer === null ? null : (
        <div className="formulaire" role="region" aria-label={t.retirerTitre}>
          <Texte variante="titre3" balise="h3">
            {t.retirerTitre}
          </Texte>
          <Texte variante="corps" secondaire>
            {t.retirerExplication}
          </Texte>
          <div className="rangee-boutons">
            <Bouton variante="supprimer" chargement={occupe} onClick={() => void retirer(aRetirer)}>
              {t.retirerConfirmer}
            </Bouton>
            <Bouton
              variante="secondaire"
              desactive={occupe}
              onClick={() => {
                setARetirer(null);
              }}
            >
              {t.annuler}
            </Bouton>
          </div>
        </div>
      )}

      <a className="bouton bouton-secondaire" href={lien("relier")}>
        <span>{t.autre}</span>
      </a>

      <Texte variante="titre3" balise="h3" id="titre-secours-profil">
        {t.secours.titre}
      </Texte>
      {secours === null ? (
        <>
          <Texte variante="corps" secondaire>
            {t.secours.explication}
          </Texte>
          <Bouton
            variante="secondaire"
            onClick={() => {
              void synchro.codeDeSecours().then(setSecours);
            }}
          >
            {t.secours.afficher}
          </Bouton>
        </>
      ) : (
        <>
          <p className="alerte texte-corps">{t.secours.explication}</p>
          <p className="code-liaison-texte texte-corps-fort chiffres">{secours}</p>
          <Texte variante="legende" secondaire>
            {t.secours.note}
          </Texte>
          <Bouton
            variante="secondaire"
            onClick={() => {
              setSecours(null);
            }}
          >
            {t.secours.masquer}
          </Bouton>
        </>
      )}

      {etat.ordinateurPartage ? (
        <>
          <Texte variante="corps" secondaire>
            {t.partage.etat}
          </Texte>
          <Bouton variante="secondaire" chargement={occupe} onClick={() => void quitter()}>
            {t.partage.quitter}
          </Bouton>
        </>
      ) : null}

      <Texte variante="legende" secondaire>
        {t.regle}
      </Texte>

      {echec === null ? null : (
        <p className="alerte texte-corps" role="alert">
          {echec}
        </p>
      )}

      <Texte variante="corps" secondaire>
        {t.arreterAide}
      </Texte>
      <Bouton
        variante="secondaire"
        desactive={occupe}
        onClick={() => {
          void synchro.arreter();
        }}
      >
        {t.arreter}
      </Bouton>

      {aSupprimer ? (
        <div className="formulaire" role="region" aria-label={t.supprimer}>
          <Texte variante="corps" secondaire>
            {t.supprimerAide}
          </Texte>
          <div className="rangee-boutons">
            <Bouton variante="supprimer" chargement={occupe} onClick={() => void supprimer()}>
              {t.supprimerConfirmer}
            </Bouton>
            <Bouton
              variante="secondaire"
              desactive={occupe}
              onClick={() => {
                setASupprimer(false);
              }}
            >
              {t.annuler}
            </Bouton>
          </div>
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
    </section>
  );
}
