import { useEffect, useRef, useState } from "react";

import { Bouton } from "../../composants/Bouton.tsx";
import { Champ } from "../../composants/Champ.tsx";
import { CodeQr } from "../../composants/CodeQr.tsx";
import { Texte } from "../../composants/Texte.tsx";
import { marque } from "../../personnaliser.ts";
import { choisirOrdinateurPartage, estOrdinateurPartage } from "../../plateforme/partage.ts";
import type { LiaisonAffichee, LiaisonRejointe, RaisonDeLiaison, ResultatSecours, VueLiaison } from "../../synchro/synchro.ts";
import { fr } from "../../textes/fr.ts";
import { useDonnees } from "../donnees-react.tsx";
import { lien } from "../routes.ts";
import { useSynchro } from "../synchro-react.tsx";
import { codeDepuisTexte, lienDeLiaison, tempsRestant } from "./relier-calcul.ts";

const t = fr.relier;
/** Toutes les deux secondes et demie : assez vite pour la personne qui compare deux écrans, assez lent pour le serveur. */
const PAS_MS = 2500;

type Mode = "choix" | "afficher" | "saisir";

/** Les phases après lesquelles il n'y a plus rien à attendre. */
const finie = (phase: VueLiaison["phase"]): boolean => phase !== "attente" && phase !== "verification" && phase !== "reseau";
const MESSAGE_DE_FIN = ["refusee", "expiree", "detruite", "alerte"] as const;

/** Interroge l'autre appareil de temps en temps, jusqu'à une fin. S'arrête toute seule quand l'écran se ferme. */
function useInterrogation(interroger: (() => Promise<VueLiaison>) | null, surVue: (v: VueLiaison) => void, actif: boolean): void {
  const rappel = useRef(surVue);
  useEffect(() => {
    rappel.current = surVue;
  });
  useEffect(() => {
    if (interroger === null || !actif) return;
    let vivant = true;
    let minuteur: number | undefined;
    const boucle = async (): Promise<void> => {
      const v = await interroger();
      if (!vivant) return;
      rappel.current(v);
      if (!finie(v.phase)) minuteur = window.setTimeout(() => void boucle(), PAS_MS);
    };
    minuteur = window.setTimeout(() => void boucle(), 0);
    return () => {
      vivant = false;
      window.clearTimeout(minuteur);
    };
  }, [interroger, actif]);
}

function MessageDeFin({ phase }: { phase: VueLiaison["phase"] }) {
  const message = (MESSAGE_DE_FIN as readonly string[]).includes(phase) ? t.phases[phase as (typeof MESSAGE_DE_FIN)[number]] : null;
  return message === null ? null : (
    <p className="alerte texte-corps" role="alert">
      {message}
    </p>
  );
}

function CodeDeVerification({ code }: { code: string }) {
  return (
    <div className="code-verification">
      <Texte variante="legende" secondaire>
        {t.verifier.code}
      </Texte>
      <Texte variante="chiffreM" chiffres className="code-verification-chiffres">
        {code}
      </Texte>
    </div>
  );
}

// ---------- cet appareil est déjà relié : il affiche un code ----------

function AfficherUnCode({ dejaRelie }: { dejaRelie: boolean }) {
  const { synchro } = useSynchro();
  const [liaison, setLiaison] = useState<LiaisonAffichee | null>(null);
  const [vue, setVue] = useState<VueLiaison>({ phase: "attente" });
  const [raison, setRaison] = useState<RaisonDeLiaison | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [masque, setMasque] = useState(false);
  const [reste, setReste] = useState(0);
  const courante = useRef<LiaisonAffichee | null>(null);
  const phase = useRef<VueLiaison["phase"]>("attente");

  useEffect(() => {
    phase.current = vue.phase;
  }, [vue.phase]);

  const demarrer = async (): Promise<void> => {
    setOccupe(true);
    setRaison(null);
    setVue({ phase: "attente" });
    setMasque(false);
    const r = await synchro.demarrerLiaison();
    setOccupe(false);
    if (!r.ok) {
      setRaison(r.raison);
      return;
    }
    courante.current = r.liaison;
    setLiaison(r.liaison);
  };

  useInterrogation(liaison === null ? null : liaison.interroger, setVue, liaison !== null && !finie(vue.phase));

  // Le code disparaît de l'écran quand l'application passe en arrière-plan : il ne reste pas dans un aperçu de tâche.
  useEffect(() => {
    const masquer = (): void => {
      if (document.visibilityState === "hidden") setMasque(true);
    };
    document.addEventListener("visibilitychange", masquer);
    return () => {
      document.removeEventListener("visibilitychange", masquer);
    };
  }, []);

  useEffect(() => {
    if (liaison === null || vue.phase !== "attente") return;
    const maj = (): void => {
      setReste(Math.max(0, liaison.expireLe - Date.now()));
    };
    maj();
    const horloge = window.setInterval(maj, 1000);
    return () => {
      window.clearInterval(horloge);
    };
  }, [liaison, vue.phase]);

  // Quitter l'écran détruit le code tout de suite, sauf s'il a déjà servi.
  useEffect(
    () => () => {
      if (courante.current !== null && !finie(phase.current)) void courante.current.annuler();
    },
    [],
  );

  const accepter = async (): Promise<void> => {
    if (liaison === null) return;
    setOccupe(true);
    const ok = await liaison.accepter();
    setOccupe(false);
    if (ok) setVue({ phase: "attente" });
    else setVue({ phase: "reseau" });
  };

  const refuser = async (): Promise<void> => {
    if (liaison === null) return;
    await liaison.refuser();
    setVue({ phase: "refusee" });
  };

  const annuler = async (): Promise<void> => {
    if (liaison !== null) await liaison.annuler();
    courante.current = null;
    setLiaison(null);
    setVue({ phase: "attente" });
  };

  if (liaison === null || finie(vue.phase)) {
    const termine = vue.phase === "terminee";
    return (
      <section className="bloc-ecran" aria-labelledby="titre-afficher">
        <Texte variante="titre2" balise="h2" id="titre-afficher">
          {termine ? fr.relier.termine.titre : t.afficher.titre}
        </Texte>
        {termine ? (
          <>
            <Texte variante="corps" secondaire>
              {fr.relier.termine.texte}
            </Texte>
            <a className="bouton bouton-principal" href={lien("profil")}>
              <span>{fr.relier.termine.action}</span>
            </a>
          </>
        ) : (
          <>
            <MessageDeFin phase={vue.phase} />
            {raison === null ? null : (
              <p className="alerte texte-corps" role="alert">
                {t.raisons[raison]}
              </p>
            )}
            <Texte variante="corps" secondaire>
              {t.afficher.aide}
            </Texte>
            {dejaRelie ? null : (
              <Texte variante="legende" secondaire>
                {t.afficher.copieEnLigne}
              </Texte>
            )}
            <Bouton chargement={occupe} onClick={() => void demarrer()}>
              {liaison === null ? t.afficher.bouton : t.afficher.nouveau}
            </Bouton>
          </>
        )}
      </section>
    );
  }

  if (vue.phase === "verification") {
    return (
      <section className="bloc-ecran" aria-labelledby="titre-verifier">
        <Texte variante="titre2" balise="h2" id="titre-verifier">
          {t.verifier.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.verifier.aide}
        </Texte>
        <CodeDeVerification code={vue.code} />
        <div className="rangee-boutons">
          <Bouton chargement={occupe} onClick={() => void accepter()}>
            {t.verifier.relier}
          </Bouton>
          <Bouton variante="secondaire" desactive={occupe} onClick={() => void refuser()}>
            {t.verifier.refuser}
          </Bouton>
        </div>
      </section>
    );
  }

  return (
    <section className="bloc-ecran" aria-labelledby="titre-code">
      <Texte variante="titre2" balise="h2" id="titre-code">
        {t.afficher.titre}
      </Texte>
      <p className="avertissement texte-corps-fort">{t.attention}</p>
      {masque ? (
        <>
          <Texte variante="corps" secondaire>
            {t.afficher.masque}
          </Texte>
          <Bouton
            variante="secondaire"
            onClick={() => {
              setMasque(false);
            }}
          >
            {t.afficher.remontrer}
          </Bouton>
        </>
      ) : (
        <>
          <Texte variante="corps" secondaire>
            {t.afficher.consigne}
          </Texte>
          <div className="panneau-qr">
            <CodeQr contenu={lienDeLiaison(window.location.origin, import.meta.env.BASE_URL, liaison.code)} libelle={t.afficher.qr} />
          </div>
          <div className="code-liaison">
            <Texte variante="legende" secondaire>
              {t.afficher.texte}
            </Texte>
            <Texte variante="corpsFort" chiffres className="code-liaison-texte">
              {liaison.code}
            </Texte>
          </div>
        </>
      )}
      <Texte variante="legende" secondaire>
        {t.afficher.appareilPhoto}
      </Texte>
      <Texte variante="legende" secondaire>
        {t.afficher.unSeulUsage}
      </Texte>
      <p className="texte-corps chiffres" role="timer" aria-live="off">
        {t.afficher.expire(tempsRestant(reste))}
      </p>
      <Bouton variante="secondaire" onClick={() => void annuler()}>
        {t.afficher.annuler}
      </Bouton>
    </section>
  );
}

// ---------- cet appareil est neuf : il lit ou recopie un code ----------

function SaisirUnCode({ codeInitial }: { codeInitial: string | null }) {
  const { synchro } = useSynchro();
  const { etat: donnees } = useDonnees();
  const [code, setCode] = useState(codeInitial ?? "");
  const [etape, setEtape] = useState<"saisie" | "confirmation" | "liaison">("saisie");
  const [liaison, setLiaison] = useState<LiaisonRejointe | null>(null);
  const [vue, setVue] = useState<VueLiaison>({ phase: "attente" });
  const [raison, setRaison] = useState<RaisonDeLiaison | null>(null);
  const [occupe, setOccupe] = useState(false);
  const liaisonCourante = useRef<LiaisonRejointe | null>(null);

  const d = donnees.donnees;
  const aDesDonnees = d.evenements.length + d.sports.length + d.seances.length > 0;

  const rejoindre = async (): Promise<void> => {
    setOccupe(true);
    setRaison(null);
    const r = await synchro.rejoindre(code);
    setOccupe(false);
    if (!r.ok) {
      setRaison(r.raison);
      setEtape("saisie");
      return;
    }
    liaisonCourante.current = r.liaison;
    setLiaison(r.liaison);
    setVue({ phase: "attente" });
    setEtape("liaison");
  };

  useInterrogation(liaison === null ? null : liaison.interroger, setVue, etape === "liaison" && !finie(vue.phase));

  useEffect(
    () => () => {
      liaisonCourante.current?.annuler();
    },
    [],
  );

  if (etape === "liaison") {
    const termine = vue.phase === "terminee";
    return (
      <section className="bloc-ecran" aria-labelledby="titre-saisir">
        <Texte variante="titre2" balise="h2" id="titre-saisir">
          {termine ? fr.relier.termine.titre : t.saisir.titre}
        </Texte>
        {termine ? (
          <>
            <Texte variante="corps" secondaire>
              {fr.relier.termine.texte}
            </Texte>
            <a className="bouton bouton-principal" href={lien("profil")}>
              <span>{fr.relier.termine.action}</span>
            </a>
          </>
        ) : vue.phase === "verification" ? (
          <>
            <Texte variante="corps" secondaire>
              {t.saisir.attenteCode}
            </Texte>
            <CodeDeVerification code={vue.code} />
            <div role="status">
              <Texte variante="corps" secondaire>
                {t.saisir.attenteAccord}
              </Texte>
            </div>
          </>
        ) : finie(vue.phase) ? (
          <>
            <MessageDeFin phase={vue.phase} />
            <Bouton
              variante="secondaire"
              onClick={() => {
                setEtape("saisie");
                setLiaison(null);
                setCode("");
              }}
            >
              {t.saisir.titre}
            </Bouton>
          </>
        ) : (
          <div role="status">
            <Texte variante="corps" secondaire>
              {t.saisir.attenteAccord}
            </Texte>
          </div>
        )}
      </section>
    );
  }

  if (etape === "confirmation") {
    return (
      <section className="bloc-ecran" aria-labelledby="titre-donnees">
        <Texte variante="titre2" balise="h2" id="titre-donnees">
          {t.donnees.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {t.donnees.texte}
        </Texte>
        <div className="rangee-boutons">
          <Bouton chargement={occupe} onClick={() => void rejoindre()}>
            {t.donnees.confirmer}
          </Bouton>
          <Bouton
            variante="secondaire"
            desactive={occupe}
            onClick={() => {
              setEtape("saisie");
            }}
          >
            {t.donnees.annuler}
          </Bouton>
        </div>
      </section>
    );
  }

  return (
    <section className="bloc-ecran" aria-labelledby="titre-saisir">
      <Texte variante="titre2" balise="h2" id="titre-saisir">
        {t.saisir.titre}
      </Texte>
      <Texte variante="corps" secondaire>
        {t.saisir.aide}
      </Texte>
      <form
        className="formulaire-simple"
        onSubmit={(e) => {
          e.preventDefault();
          if (aDesDonnees) setEtape("confirmation");
          else void rejoindre();
        }}
      >
        <Champ
          libelle={t.saisir.champ}
          aide={t.saisir.champAide}
          valeur={code}
          autoComplete="off"
          longueurMax={80}
          {...(raison === null ? {} : { erreur: t.raisons[raison] })}
          onChange={(e) => {
            setCode(codeDepuisTexte(e.target.value));
            setRaison(null);
          }}
        />
        <Bouton type="submit" chargement={occupe} desactive={code.trim() === ""}>
          {t.saisir.continuer}
        </Bouton>
      </form>
    </section>
  );
}

// ---------- code de secours, ordinateur partagé ----------

function CodeDeSecours() {
  const { synchro } = useSynchro();
  const [ouvert, setOuvert] = useState(false);
  const [texte, setTexte] = useState("");
  const [resultat, setResultat] = useState<ResultatSecours | null>(null);
  const [occupe, setOccupe] = useState(false);

  const retrouver = async (): Promise<void> => {
    setOccupe(true);
    setResultat(await synchro.restaurerDepuisSecours(texte));
    setOccupe(false);
  };

  return (
    <section className="bloc-ecran" aria-labelledby="titre-secours">
      <Texte variante="titre2" balise="h2" id="titre-secours">
        {t.secours.titre}
      </Texte>
      <Texte variante="corps" secondaire>
        {t.secours.aide}
      </Texte>
      {ouvert ? (
        <form
          className="formulaire-simple"
          onSubmit={(e) => {
            e.preventDefault();
            void retrouver();
          }}
        >
          <Champ
            libelle={t.secours.champ}
            valeur={texte}
            autoComplete="off"
            longueurMax={80}
            {...(resultat === null || resultat === "ok" ? {} : { erreur: t.secours.refus[resultat] })}
            onChange={(e) => {
              setTexte(e.target.value);
              setResultat(null);
            }}
          />
          <Bouton type="submit" variante="secondaire" chargement={occupe} desactive={texte.trim() === ""}>
            {t.secours.bouton}
          </Bouton>
          {resultat === "ok" ? (
            <p className="texte-corps" role="status">
              {t.secours.reussi}
            </p>
          ) : null}
        </form>
      ) : (
        <Bouton
          variante="secondaire"
          onClick={() => {
            setOuvert(true);
          }}
        >
          {t.secours.titre}
        </Bouton>
      )}
    </section>
  );
}

function OrdinateurPartage() {
  const actif = estOrdinateurPartage(marque.cleStockage);
  return (
    <section className="bloc-ecran" aria-labelledby="titre-partage">
      <Texte variante="titre2" balise="h2" id="titre-partage">
        {t.partage.titre}
      </Texte>
      <Texte variante="corps" secondaire>
        {t.partage.aide}
      </Texte>
      <Texte variante="legende" secondaire>
        {t.partage.note}
      </Texte>
      <Bouton
        variante="secondaire"
        onClick={() => {
          choisirOrdinateurPartage(marque.cleStockage, !actif);
        }}
      >
        {actif ? t.partage.couper : t.partage.activer}
      </Bouton>
    </section>
  );
}

// ---------- l'écran ----------

export function Relier({ codeInitial }: { codeInitial: string | null }) {
  const { etat } = useSynchro();
  const relie = etat.statut === "relie";
  const [mode, setMode] = useState<Mode>(relie ? "afficher" : codeInitial === null ? "choix" : "saisir");
  // Le code d'un lien ne reste pas dans l'adresse : il est lu une fois, puis retiré de l'historique.
  const [code] = useState(codeInitial);
  useEffect(() => {
    if (code !== null) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/relier`);
  }, [code]);

  return (
    <main className="colonne ecran">
      <header className="ecran-entete">
        <Texte variante="titre1" balise="h1">
          {t.titre}
        </Texte>
        <Texte variante="corps" secondaire>
          {etat.statut === "non-disponible" ? t.indisponible : t.intro}
        </Texte>
      </header>

      {etat.statut === "non-disponible" ? null : etat.statut === "retire" ? (
        <p className="alerte texte-corps" role="alert">
          {t.raisons.retire}
        </p>
      ) : mode === "afficher" ? (
        <AfficherUnCode dejaRelie={relie} />
      ) : mode === "saisir" ? (
        <SaisirUnCode codeInitial={code} />
      ) : (
        <>
          <section className="bloc-ecran" aria-labelledby="titre-choix-afficher">
            <Texte variante="titre2" balise="h2" id="titre-choix-afficher">
              {t.afficher.titre}
            </Texte>
            <Texte variante="corps" secondaire>
              {t.afficher.aide}
            </Texte>
            <Bouton
              variante="secondaire"
              onClick={() => {
                setMode("afficher");
              }}
            >
              {t.afficher.bouton}
            </Bouton>
          </section>
          <section className="bloc-ecran" aria-labelledby="titre-choix-saisir">
            <Texte variante="titre2" balise="h2" id="titre-choix-saisir">
              {t.saisir.titre}
            </Texte>
            <Texte variante="corps" secondaire>
              {t.saisir.aide}
            </Texte>
            <Bouton
              variante="secondaire"
              onClick={() => {
                setMode("saisir");
              }}
            >
              {t.saisir.titre}
            </Bouton>
          </section>
          <CodeDeSecours />
          <OrdinateurPartage />
        </>
      )}

      <footer className="bloc-ecran">
        <a className="texte-corps lien-bloc" href={lien("profil")}>
          {t.retour}
        </a>
      </footer>
    </main>
  );
}
