import { useEffect, useRef, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { comparerProfils, ecrireExport, lireExport, TAILLE_MAX_EXPORT_OCTETS, type RaisonRefus } from "../../donnees/valider.ts";
import type { ChoixTheme, DonneesProfil } from "../../donnees/types.ts";
import { marque } from "../../personnaliser.ts";
import { FichierTropGros, lireFichierTexte, telechargerFichier } from "../../plateforme/fichiers.ts";
import { demanderStockagePersistant } from "../../plateforme/stockage.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { useMaintenant } from "../maintenant.ts";
import { useSynchro } from "../synchro-react.tsx";
import { lien } from "../routes.ts";
import { RelierSection } from "./RelierSection.tsx";

const t = fr.profil;
const CHOIX_THEME: readonly ChoixTheme[] = ["systeme", "sombre", "clair"];

interface Apercu {
  readonly donnees: DonneesProfil;
}

export function Profil() {
  const { etat, magasin } = useDonnees();
  const { etat: liaison, synchro } = useSynchro();
  const maintenant = useMaintenant();
  const { donnees } = etat;
  const [annonce, setAnnonce] = useState("");
  const [refus, setRefus] = useState<{ raison: RaisonRefus; detail?: string } | null>(null);
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [nouveau, setNouveau] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const entree = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Demande au navigateur de garder les données : les profils vivent seulement sur cet appareil.
    void demanderStockagePersistant();
  }, []);

  const exporter = (): void => {
    const maintenant = Date.now();
    const suivant = { ...donnees, derniereSauvegarde: maintenant };
    magasin.modifier(() => suivant);
    telechargerFichier(`profil${marque.extensionExport}`, ecrireExport(suivant, maintenant), "application/json");
    setAnnonce(t.sauvegarde.exporte);
  };

  const choisirFichier = async (fichier: File | undefined): Promise<void> => {
    setRefus(null);
    setApercu(null);
    setAnnonce("");
    if (fichier === undefined) return;
    try {
      const contenu = await lireFichierTexte(fichier, TAILLE_MAX_EXPORT_OCTETS);
      const lecture = lireExport(contenu);
      if (lecture.ok) setApercu({ donnees: lecture.donnees });
      else setRefus({ raison: lecture.raison, ...(lecture.detail === undefined ? {} : { detail: lecture.detail }) });
    } catch (erreur) {
      setRefus({ raison: erreur instanceof FichierTropGros ? "trop-gros" : "illisible" });
    }
    if (entree.current !== null) entree.current.value = "";
  };

  const remplacer = (): void => {
    if (apercu === null) return;
    magasin.remplacer(apercu.donnees);
    setApercu(null);
    setAnnonce(t.sauvegarde.reussi);
  };

  const comparaison = apercu === null ? null : comparerProfils(donnees, apercu.donnees);
  const derniere =
    donnees.derniereSauvegarde === null
      ? t.sauvegarde.jamais
      : new Intl.DateTimeFormat(marque.langue, { dateStyle: "long", timeZone: marque.fuseau }).format(donnees.derniereSauvegarde);
  const jours = donnees.derniereSauvegarde === null ? Infinity : (maintenant - donnees.derniereSauvegarde) / 86_400_000;
  const conseilMensuel = donnees.evenements.length > 0 && jours > 30;

  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.reste}
        </Texte>
      </header>

      {etat.enregistre ? null : (
        <p className="alerte texte-corps" role="alert">
          {fr.app.stockageRefuse}
        </p>
      )}

      <section className="bloc-ecran" aria-labelledby="titre-horaire">
        <Texte variante="titre2" balise="h2" id="titre-horaire">
          {t.horaire}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.horaireAide}
        </Texte>
        <a className="bouton bouton-principal" href={lien("horaire")}>
          <span>{fr.app.versHoraire}</span>
        </a>
        <a className="bouton bouton-secondaire" href={lien("importer")}>
          <span>{t.importerCalendrier}</span>
        </a>
        <Texte variante="legende" secondaire>
          {t.importerCalendrierAide}
        </Texte>
      </section>

      <section className="bloc-ecran">
        <Champ
          libelle={t.prenom}
          aide={t.prenomAide}
          valeur={donnees.prenom ?? ""}
          longueurMax={40}
          autoComplete="off"
          onChange={(e) => {
            const valeur = e.target.value;
            magasin.modifier((d) => ({ ...d, prenom: valeur === "" ? null : valeur }));
          }}
        />
      </section>

      <section className="bloc-ecran" aria-labelledby="titre-theme">
        <Texte variante="titre2" balise="h2" id="titre-theme">
          {t.theme.titre}
        </Texte>
        <div className="rangee-boutons" role="group" aria-labelledby="titre-theme">
          {CHOIX_THEME.map((choix) => (
            <Bouton
              key={choix}
              variante="secondaire"
              appuye={donnees.theme === choix}
              onClick={() => {
                magasin.modifier((d) => ({ ...d, theme: choix }));
              }}
            >
              {t.theme[choix]}
            </Bouton>
          ))}
        </div>
      </section>

      <RelierSection />

      <section className="bloc-ecran" aria-labelledby="titre-profils">
        <Texte variante="titre2" balise="h2" id="titre-profils">
          {t.profils.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.profils.note}
        </Texte>
        <ul className="liste" aria-label={t.profils.titre}>
          {etat.profils.map((p) => {
            const actif = p.id === etat.profilId;
            const nom = p.prenom ?? t.profils.sansNom;
            return (
              <li key={p.id} className="ligne-item">
                <div className="ligne ligne-profil">
                  <span className="ligne-texte">
                    <span className="ligne-titre texte-corps-fort">{nom}</span>
                    {actif ? <span className="texte-legende secondaire">{t.profils.actif}</span> : null}
                  </span>
                  {actif ? null : (
                    <Bouton
                      variante="secondaire"
                      onClick={() => {
                        magasin.changerDeProfil(p.id);
                        setAnnonce("");
                      }}
                    >
                      {`${t.profils.utiliser} : ${nom}`}
                    </Bouton>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        {nouveau === null ? (
          <Bouton
            variante="secondaire"
            onClick={() => {
              setNouveau("");
            }}
          >
            {t.profils.ajouter}
          </Bouton>
        ) : (
          <form
            className="formulaire"
            onSubmit={(e) => {
              e.preventDefault();
              magasin.creerProfil(nouveau.trim() === "" ? null : nouveau.trim());
              setNouveau(null);
            }}
          >
            <Champ
              libelle={t.profils.nouveauPrenom}
              valeur={nouveau}
              longueurMax={40}
              autoComplete="off"
              onChange={(e) => {
                setNouveau(e.target.value);
              }}
            />
            <Bouton type="submit" variante="secondaire">
              {t.profils.creer}
            </Bouton>
          </form>
        )}

        {etat.profils.length > 1 ? (
          aSupprimer === etat.profilId ? (
            <>
              <p className="alerte texte-corps">{t.profils.avertissement}</p>
              <div className="rangee-boutons">
                <Bouton
                  variante="supprimer"
                  onClick={() => {
                    // Un profil relié quitte d'abord la liste des appareils des autres : son secret part avec lui.
                    const fin = liaison.statut === "non-relie" ? Promise.resolve() : synchro.arreter();
                    void fin.then(() => {
                      magasin.supprimerProfil(etat.profilId);
                      setASupprimer(null);
                    });
                  }}
                >
                  {t.profils.confirmer}
                </Bouton>
                <Bouton
                  variante="secondaire"
                  onClick={() => {
                    setASupprimer(null);
                  }}
                >
                  {t.sauvegarde.annuler}
                </Bouton>
              </div>
            </>
          ) : (
            <Bouton
              variante="supprimer"
              onClick={() => {
                setASupprimer(etat.profilId);
              }}
            >
              {t.profils.supprimer}
            </Bouton>
          )
        ) : null}
      </section>

      <section className="bloc-ecran" aria-labelledby="titre-sauvegarde">
        <Texte variante="titre2" balise="h2" id="titre-sauvegarde">
          {t.sauvegarde.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.sauvegarde.note}
        </Texte>
        <Texte variante="legende" secondaire>
          {`${t.sauvegarde.derniere} : ${derniere}`}
        </Texte>
        {conseilMensuel ? (
          <Texte variante="corps" secondaire>
            {t.sauvegarde.conseil}
          </Texte>
        ) : null}
        <Bouton variante="secondaire" onClick={exporter}>
          {t.sauvegarde.exporter}
        </Bouton>

        <input
          ref={entree}
          id="fichier-profil"
          className="visuellement-cache"
          type="file"
          accept={`${marque.extensionExport},application/json,.json`}
          tabIndex={-1}
          aria-label={t.sauvegarde.importer}
          onChange={(e) => {
            void choisirFichier(e.target.files?.[0]);
          }}
        />
        <Bouton
          variante="secondaire"
          onClick={() => {
            entree.current?.click();
          }}
        >
          {t.sauvegarde.importer}
        </Bouton>
        <Texte variante="legende" secondaire>
          {t.sauvegarde.importerAide}
        </Texte>

        {refus === null ? null : (
          <p className="alerte texte-corps" role="alert">
            {t.sauvegarde.refus[refus.raison]}
            {refus.detail === undefined ? "" : ` (${refus.detail})`}
          </p>
        )}

        {apercu === null || comparaison === null ? null : (
          <div className="formulaire" role="region" aria-label={t.sauvegarde.apercuTitre}>
            <Texte variante="titre3" balise="h3">
              {t.sauvegarde.apercuTitre}
            </Texte>
            <ul className="apercu-changements">
              {(
                [
                  [t.sauvegarde.cours, comparaison.evenements],
                  [t.sauvegarde.sports, comparaison.sports],
                  [t.sauvegarde.seances, comparaison.seances],
                ] as const
              ).map(([nom, c]) => (
                <li key={nom} className="texte-corps chiffres">
                  {`${nom} : ${String(c.avant)} → ${String(c.apres)}`}
                </li>
              ))}
            </ul>
            <Texte variante="legende" secondaire>
              {t.sauvegarde.copieNote}
            </Texte>
            <Bouton onClick={remplacer}>{t.sauvegarde.remplacer}</Bouton>
            <Bouton
              variante="secondaire"
              onClick={() => {
                setApercu(null);
              }}
            >
              {t.sauvegarde.annuler}
            </Bouton>
          </div>
        )}

        {magasin.aUneCopie() ? (
          <Bouton
            variante="secondaire"
            onClick={() => {
              magasin.restaurerCopie();
              setAnnonce(t.sauvegarde.restaure);
            }}
          >
            {t.sauvegarde.restaurer}
          </Bouton>
        ) : null}

        <p className="annonce texte-legende" role="status" aria-live="polite">
          {annonce}
        </p>
      </section>

      <footer className="bloc-ecran">
        <Texte variante="legende" secondaire>
          {`${t.apropos.version} ${__VERSION__}`}
        </Texte>
        <a className="texte-corps lien-bloc" href={marque.lienCode}>
          {t.apropos.code}
        </a>
      </footer>
    </main>
  );
}
