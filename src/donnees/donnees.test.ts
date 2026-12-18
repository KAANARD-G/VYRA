import { describe, expect, it } from "vitest";

import { marque } from "../personnaliser.ts";
import { stockageEnMemoire } from "../plateforme/stockage.ts";
import { ajouterJours, versHeureLocale } from "../placement/index.ts";
import { creerDepot } from "./depot.ts";
import { developperEvenements, evenementsDeLaSemaine, jourDansLaSemaine } from "./evenements.ts";
import { evenementsExemple, sportsExemple } from "./exemple.ts";
import { creerMagasin } from "./magasin.ts";
import { donneesVides, VERSION_FORMAT, type DonneesProfil, type EvenementStocke } from "./types.ts";
import { comparerProfils, ecrireExport, lireExport, TAILLE_MAX_EXPORT_OCTETS, verifierDonnees } from "./valider.ts";

const hebdo = (jourIndex: number, debut: number, fin: number, extra: Partial<EvenementStocke> = {}): EvenementStocke => ({
  id: "e1",
  type: "cours",
  titre: "Cours A",
  repetition: "hebdomadaire",
  jourIndex,
  date: null,
  debutMinute: debut,
  finMinute: fin,
  depuis: null,
  jusquau: null,
  exceptions: [],
  source: "saisie",
  idOrigine: null,
  ...extra,
});

const profilComplet = (): DonneesProfil => ({
  ...donneesVides(),
  prenom: "Alex",
  theme: "clair",
  evenements: evenementsExemple(),
  sports: sportsExemple(),
  seances: [{ id: "s1", sportId: "exemple-course", numero: 1, jour: "2027-03-02", debutMinute: 735, finMinute: 800, etat: "acceptee", deplaceDepuis: { jour: "2027-03-01", debutMinute: 735 } }],
  reglages: { trajetEtDoucheMinutes: 30, fenetreSemaine: { debut: 420, fin: 1290 }, revisionParExamenMinutes: 120 },
  vacances: [{ debut: "2027-04-05", fin: "2027-04-16" }],
  derniereSauvegarde: 1_800_000_000_000,
});

describe("développer les événements", () => {
  it("un cours répété revient chaque semaine au même jour", () => {
    const e = hebdo(1, 495, 600);
    expect(jourDansLaSemaine(e, "2027-03-01")).toBe("2027-03-02");
    expect(jourDansLaSemaine(e, "2027-03-08")).toBe("2027-03-09");
  });

  it("un cours à 08:15 reste à 08:15 après le changement d'heure (28 mars 2027)", () => {
    const e = hebdo(0, 495, 600);
    for (const lundi of ["2027-03-22", "2027-03-29"]) {
      const [concret] = developperEvenements([e], lundi);
      expect(concret).toBeDefined();
      const local = versHeureLocale(concret?.debut ?? 0);
      expect(local.jour).toBe(lundi);
      expect(local.minute).toBe(495);
    }
  });

  it("respecte les exceptions, le début et la fin de la répétition", () => {
    expect(jourDansLaSemaine(hebdo(0, 495, 600, { exceptions: ["2027-03-08"] }), "2027-03-08")).toBeNull();
    expect(jourDansLaSemaine(hebdo(0, 495, 600, { depuis: "2027-03-15" }), "2027-03-08")).toBeNull();
    expect(jourDansLaSemaine(hebdo(0, 495, 600, { jusquau: "2027-03-07" }), "2027-03-08")).toBeNull();
    expect(jourDansLaSemaine(hebdo(0, 495, 600, { jusquau: "2027-03-08" }), "2027-03-08")).toBe("2027-03-08");
  });

  it("un événement unique n'apparaît que dans sa semaine", () => {
    const e = hebdo(0, 540, 660, { repetition: "aucune", date: "2027-03-10", type: "examen" });
    expect(developperEvenements([e], "2027-03-08")).toHaveLength(1);
    expect(developperEvenements([e], "2027-03-01")).toHaveLength(0);
    expect(developperEvenements([e], "2027-03-15")).toHaveLength(0);
    expect(evenementsDeLaSemaine([e], "2027-03-08")[0]?.jourIndex).toBe(2);
  });

  it("un événement unique sans date n'apparaît nulle part", () => {
    expect(developperEvenements([hebdo(0, 540, 660, { repetition: "aucune", date: null })], "2027-03-08")).toEqual([]);
  });
});

type ProfilBrut = Record<string, unknown>;

/** Le profil d'exemple tel qu'il serait lu dans un fichier : un objet sans type, qu'on peut abîmer. */
function profilBrut(): ProfilBrut {
  return JSON.parse(JSON.stringify(profilComplet())) as ProfilBrut;
}

function premierEvenement(profil: ProfilBrut): Record<string, unknown> {
  const liste = profil.evenements;
  const premier = Array.isArray(liste) ? (liste[0] as Record<string, unknown> | undefined) : undefined;
  if (premier === undefined) throw new Error("Le profil d'exemple n'a pas d'événement.");
  return premier;
}

describe("export et import", () => {
  it("un profil complet fait l'aller-retour sans rien perdre", () => {
    const profil = profilComplet();
    const lecture = lireExport(ecrireExport(profil, 1_800_000_000_000));
    expect(lecture.ok).toBe(true);
    if (lecture.ok) expect(lecture.donnees).toEqual(profil);
  });

  it("l'export porte le format et la version", () => {
    const json = JSON.parse(ecrireExport(donneesVides(), 0)) as Record<string, unknown>;
    expect(json.format).toBe(marque.formatExport);
    expect(json.version).toBe(VERSION_FORMAT);
  });

  it("refuse ce qui n'est pas du JSON", () => {
    expect(lireExport("pas du json")).toEqual({ ok: false, raison: "illisible" });
  });

  it("refuse un JSON qui n'est pas un export", () => {
    expect(lireExport("{}")).toEqual({ ok: false, raison: "pas-un-profil" });
    expect(lireExport("[1,2]")).toEqual({ ok: false, raison: "pas-un-profil" });
    expect(lireExport(JSON.stringify({ format: "autre", profil: {} }))).toEqual({ ok: false, raison: "pas-un-profil" });
  });

  it("refuse un fichier trop gros", () => {
    const gros = " ".repeat(TAILLE_MAX_EXPORT_OCTETS + 1);
    expect(lireExport(gros)).toEqual({ ok: false, raison: "trop-gros" });
  });

  it("refuse un fichier créé par une version plus récente", () => {
    const futur = { format: marque.formatExport, profil: { ...donneesVides(), version: VERSION_FORMAT + 1 } };
    expect(lireExport(JSON.stringify(futur))).toEqual({ ok: false, raison: "version-trop-recente" });
  });

  it.each([
    ["une heure hors de la journée", (p: ProfilBrut) => { premierEvenement(p).debutMinute = 2000; }],
    ["une fin avant le début", (p: ProfilBrut) => { premierEvenement(p).finMinute = 10; }],
    ["un type inconnu", (p: ProfilBrut) => { premierEvenement(p).type = "pirate"; }],
    ["une date qui n'existe pas", (p: ProfilBrut) => { premierEvenement(p).exceptions = ["2027-02-31"]; }],
    ["un thème inconnu", (p: ProfilBrut) => { p.theme = "violet"; }],
    ["des événements qui ne sont pas une liste", (p: ProfilBrut) => { p.evenements = "oui"; }],
    ["trop d'événements", (p: ProfilBrut) => { p.evenements = Array.from({ length: 5001 }, () => ({})); }],
  ])("refuse %s", (_nom, abimer) => {
    const profil = profilBrut();
    abimer(profil);
    const lecture = lireExport(JSON.stringify({ format: marque.formatExport, profil }));
    expect(lecture.ok).toBe(false);
    if (!lecture.ok) expect(lecture.raison).toBe("invalide");
  });

  it("ne garde que les champs connus et borne les textes", () => {
    const profil = profilBrut();
    profil.pirate = "<script>alert(1)</script>";
    premierEvenement(profil).titre = "x".repeat(500);
    premierEvenement(profil).inconnu = true;
    const lecture = lireExport(JSON.stringify({ format: marque.formatExport, profil }));
    expect(lecture.ok).toBe(true);
    if (lecture.ok) {
      expect(lecture.donnees).not.toHaveProperty("pirate");
      expect(lecture.donnees.evenements[0]).not.toHaveProperty("inconnu");
      expect(lecture.donnees.evenements[0]?.titre).toHaveLength(120);
    }
  });

  it("garde un texte qui ressemble à du HTML tel quel : c'est l'affichage qui l'échappe", () => {
    const profil = { ...profilComplet(), prenom: "<b>Alex</b>" };
    const lecture = lireExport(ecrireExport(profil, 0));
    expect(lecture.ok && lecture.donnees.prenom).toBe("<b>Alex</b>");
  });

  it("un fichier minimal (seulement la version) s'ouvre avec des valeurs vides", () => {
    expect(verifierDonnees({ version: 1 })).toEqual(donneesVides());
  });

  it("compare l'ancien et le nouveau profil", () => {
    const apres = profilComplet();
    expect(comparerProfils(donneesVides(), apres)).toEqual({
      evenements: { avant: 0, apres: 8 },
      sports: { avant: 0, apres: 3 },
      seances: { avant: 0, apres: 1 },
    });
  });
});

describe("dépôt et profils", () => {
  const nouveauDepot = () => {
    let n = 0;
    return creerDepot(stockageEnMemoire(), () => `profil-${String(++n)}`);
  };

  it("crée un profil au premier lancement", () => {
    const depot = nouveauDepot();
    const id = depot.actifId();
    expect(depot.profils()).toEqual([{ id, prenom: null }]);
    expect(depot.actifId()).toBe(id);
  });

  it("garde des données séparées pour chaque profil", () => {
    const depot = nouveauDepot();
    const a = depot.actifId();
    depot.ecrire(a, { ...donneesVides(), prenom: "A", evenements: evenementsExemple() });
    const b = depot.creerProfil("B");
    expect(depot.actifId()).toBe(b);
    expect(depot.lire(b).evenements).toEqual([]);
    expect(depot.lire(a).evenements).toHaveLength(8);
    depot.changerDeProfil(a);
    expect(depot.actifId()).toBe(a);
  });

  it("supprimer un profil passe au suivant, puis en recrée un si c'était le dernier", () => {
    const depot = nouveauDepot();
    const a = depot.actifId();
    const b = depot.creerProfil("B");
    depot.supprimerProfil(b);
    expect(depot.actifId()).toBe(a);
    depot.supprimerProfil(a);
    expect(depot.profils()).toEqual([]);
    expect(depot.profils()).toHaveLength(0);
    expect(depot.actifId()).not.toBe(a);
  });

  it("des données abîmées ne bloquent pas l'ouverture", () => {
    const stockage = stockageEnMemoire();
    const depot = creerDepot(stockage, () => "p");
    const id = depot.actifId();
    stockage.ecrire(`${marque.cleStockage}:profil:${id}`, "{pas du json");
    expect(depot.lire(id)).toEqual(donneesVides());
  });

  it("remplacer garde une copie qu'on peut remettre", () => {
    const depot = nouveauDepot();
    const id = depot.actifId();
    const avant = { ...donneesVides(), prenom: "Avant" };
    depot.ecrire(id, avant);
    expect(depot.aUneCopie(id)).toBe(false);
    depot.remplacer(id, { ...donneesVides(), prenom: "Après" });
    expect(depot.lire(id).prenom).toBe("Après");
    expect(depot.aUneCopie(id)).toBe(true);
    depot.restaurerCopie(id);
    expect(depot.lire(id).prenom).toBe("Avant");
  });
});

describe("magasin", () => {
  it("notifie les abonnés et écrit sur l'appareil à chaque changement", () => {
    const stockage = stockageEnMemoire();
    const magasin = creerMagasin(creerDepot(stockage, () => "p"));
    let appels = 0;
    const arreter = magasin.abonner(() => {
      appels++;
    });
    magasin.modifier((d) => ({ ...d, prenom: "Alex" }));
    expect(appels).toBe(1);
    expect(magasin.etat().donnees.prenom).toBe("Alex");

    const rouvert = creerMagasin(creerDepot(stockage, () => "p2"));
    expect(rouvert.etat().donnees.prenom).toBe("Alex");

    arreter();
    magasin.modifier((d) => ({ ...d, prenom: "Sam" }));
    expect(appels).toBe(1);
  });

  it("garde la modification en mémoire et le dit quand le navigateur refuse d'écrire", () => {
    const base = stockageEnMemoire();
    let plein = false;
    const stockage = { ...base, ecrire: (cle: string, valeur: string) => (plein ? false : base.ecrire(cle, valeur)) };
    const magasin = creerMagasin(creerDepot(stockage, () => "p"));
    plein = true;
    magasin.modifier((d) => ({ ...d, prenom: "Alex" }));
    expect(magasin.etat().enregistre).toBe(false);
    expect(magasin.etat().donnees.prenom).toBe("Alex");
  });

  it("change de profil, en crée un, supprime l'actif", () => {
    let n = 0;
    const magasin = creerMagasin(creerDepot(stockageEnMemoire(), () => `p${String(++n)}`));
    const premier = magasin.etat().profilId;
    magasin.creerProfil("Sam");
    expect(magasin.etat().profils).toHaveLength(2);
    expect(magasin.etat().donnees.prenom).toBe("Sam");
    magasin.changerDeProfil(premier);
    expect(magasin.etat().profilId).toBe(premier);
    magasin.supprimerProfil(premier);
    expect(magasin.etat().profils).toHaveLength(1);
  });

  it("l'import remplace le profil et laisse une copie à remettre", () => {
    const magasin = creerMagasin(creerDepot(stockageEnMemoire(), () => "p"));
    magasin.modifier((d) => ({ ...d, prenom: "Avant" }));
    magasin.remplacer({ ...donneesVides(), prenom: "Après" });
    expect(magasin.etat().donnees.prenom).toBe("Après");
    expect(magasin.aUneCopie()).toBe(true);
    magasin.restaurerCopie();
    expect(magasin.etat().donnees.prenom).toBe("Avant");
  });
});

describe("sécurité du format", () => {
  it("le premier jour de la semaine suivante s'ajoute bien (sanity)", () => {
    expect(ajouterJours("2027-03-01", 7)).toBe("2027-03-08");
  });
});
