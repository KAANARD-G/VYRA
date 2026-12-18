import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { SYNCHRO } from "./config.ts";
import {
  aplatir,
  appliquer,
  changementsLocaux,
  egaux,
  enCarte,
  enTableau,
  fusionner,
  gagne,
  integrer,
  type Element,
  type Elements,
  type EtatLocal,
} from "./elements.ts";
import { horlogeNeuve } from "./horloge.ts";
import { evenementsExemple, sportsExemple } from "../donnees/exemple.ts";
import { donneesVides, type DonneesProfil, type SeanceStockee } from "../donnees/types.ts";

const MINUTE = 60_000;
const HEURE = 60 * MINUTE;
const JOUR = 24 * HEURE;
const T0 = Date.UTC(2027, 2, 15, 8, 0);

const seance = (id: string, jour: string, debut = 12 * 60): SeanceStockee => ({
  id,
  sportId: "exemple-course",
  numero: 1,
  jour,
  debutMinute: debut,
  finMinute: debut + 75,
  etat: "acceptee",
  deplaceDepuis: null,
});

const profilComplet = (): DonneesProfil => ({
  ...donneesVides(),
  prenom: "Léa",
  evenements: evenementsExemple(),
  sports: sportsExemple(),
  seances: [seance("s1", "2027-03-16"), seance("s2", "2027-03-18", 18 * 60)],
  reglages: { trajetEtDoucheMinutes: 25 },
  vacances: [{ debut: "2027-04-05", fin: "2027-04-16" }],
  allegements: [{ lundi: "2027-03-22", minimum: 1 }],
  bilanVuLe: "2027-03-14",
});

/** Un appareil de test : son profil, ce qu'il sait de la synchronisation, et un décalage d'horloge. */
interface Appareil {
  readonly id: string;
  donnees: DonneesProfil;
  etat: EtatLocal;
  decalage: number;
}

function appareil(id: string, donnees: DonneesProfil, decalage = 0): Appareil {
  return { id, donnees, etat: { appareil: id, elements: new Map(), horloge: horlogeNeuve() }, decalage };
}

/** Ce que l'appareil écrit en ligne : tous les éléments qu'il connaît. */
const copieDe = (a: Appareil): readonly Element[] => enTableau(a.etat.elements);

/** `a` lit les copies de `autres`, fusionne, garde le résultat. Renvoie vrai si sa copie a changé. */
function tour(a: Appareil, autres: readonly Appareil[], maintenant: number): boolean {
  const r = integrer(a.etat, a.donnees, autres.map(copieDe), maintenant + a.decalage);
  if (!r.ok) throw new Error("fusion refusée");
  a.etat = r.etat;
  a.donnees = r.donnees;
  return r.aEcrire;
}

/** Tous lisent tous, jusqu'à ce que plus rien ne change. */
function converger(appareils: readonly Appareil[], maintenant: number): void {
  for (let i = 0; i < 6; i++) {
    let change = false;
    for (const a of appareils) {
      if (
        tour(
          a,
          appareils.filter((b) => b !== a),
          maintenant + i * MINUTE,
        )
      )
        change = true;
    }
    if (!change) return;
  }
  throw new Error("la fusion ne converge pas");
}

const seanceDe = (a: Appareil, id: string): SeanceStockee | undefined => a.donnees.seances.find((s) => s.id === id);

describe("découpage du profil en éléments", () => {
  it("garde le thème et les dates locales hors de la synchronisation", () => {
    const profil = { ...profilComplet(), theme: "sombre" as const, derniereSauvegarde: 5, horaireMisAJourLe: 6 };
    const cles = [...aplatir(profil).keys()];
    for (const cle of cles) expect(cle).toMatch(/^(prenom|reglages|vacances|ordreSports|bilan|evenement:|sport:|seance:|allegement:)/);
    expect(cles.join()).not.toMatch(/theme|sauvegarde|horaire|lien|calendrier/i);
  });

  it("donne le même texte pour deux profils égaux, quel que soit l'ordre des champs", () => {
    const a = profilComplet();
    const b: DonneesProfil = JSON.parse(JSON.stringify(a)) as DonneesProfil;
    expect([...aplatir(a)].sort()).toEqual([...aplatir(b)].sort());
  });

  it("ne produit rien quand rien n'a changé", () => {
    const profil = profilComplet();
    const premier = changementsLocaux(profil, new Map(), "A", horlogeNeuve(), T0);
    const connus = enCarte(premier.elements);
    const second = changementsLocaux(profil, connus, "A", premier.horloge, T0 + MINUTE);
    expect(second.elements).toEqual([]);
  });

  it("ne produit qu'un élément pour ce qui a changé, et une pierre tombale pour ce qui a disparu", () => {
    const profil = profilComplet();
    const premier = changementsLocaux(profil, new Map(), "A", horlogeNeuve(), T0);
    const connus = enCarte(premier.elements);
    const change: DonneesProfil = { ...profil, seances: [seance("s1", "2027-03-17")] };
    const { elements } = changementsLocaux(change, connus, "A", premier.horloge, T0 + MINUTE);
    expect(elements.map((e) => [e.cle, e.valeur === null ? "supprime" : "modifie"]).sort()).toEqual([
      ["seance:s1", "modifie"],
      ["seance:s2", "supprime"],
    ]);
  });

  it("donne des horodatages qui ne reculent jamais, même quand l'heure de l'appareil recule", () => {
    const profil = profilComplet();
    const premier = changementsLocaux(profil, new Map(), "A", horlogeNeuve(), T0);
    const connus = enCarte(premier.elements);
    const apres = changementsLocaux({ ...profil, prenom: "Max" }, connus, "A", premier.horloge, T0 - HEURE);
    const t0 = Math.max(...premier.elements.map((e) => e.t));
    expect(apres.elements).toHaveLength(1);
    expect(apres.elements[0]?.t).toBeGreaterThan(t0);
  });
});

describe("deux appareils", () => {
  it("un appareil neuf reçoit tout, sans effacer les réglages de l'autre", () => {
    const e = appareil("E", profilComplet());
    const n = appareil("N", donneesVides());
    tour(e, [], T0);
    converger([e, n], T0 + MINUTE);
    expect(n.donnees.prenom).toBe("Léa");
    expect(n.donnees.reglages).toEqual({ trajetEtDoucheMinutes: 25 });
    expect(n.donnees.evenements).toHaveLength(8);
    expect(n.donnees.sports.map((s) => s.id)).toEqual(["exemple-course", "exemple-muscu", "exemple-natation"]);
    expect(n.donnees.seances).toHaveLength(2);
    expect(n.donnees.vacances).toHaveLength(1);
    expect(n.donnees.bilanVuLe).toBe("2027-03-14");
    expect(e.donnees.prenom).toBe("Léa");
  });

  it("un appareil neuf avec ses propres données les ajoute à celles de l'autre", () => {
    const e = appareil("E", profilComplet());
    const n = appareil("N", { ...donneesVides(), seances: [seance("n1", "2027-03-19")] });
    tour(e, [], T0);
    converger([e, n], T0 + MINUTE);
    expect(e.donnees.seances.map((s) => s.id).sort()).toEqual(["n1", "s1", "s2"]);
    expect(n.donnees.seances.map((s) => s.id).sort()).toEqual(["n1", "s1", "s2"]);
  });

  it("garde le thème de chaque appareil", () => {
    const e = appareil("E", { ...profilComplet(), theme: "sombre" });
    const n = appareil("N", { ...donneesVides(), theme: "clair" });
    converger([e, n], T0);
    expect(e.donnees.theme).toBe("sombre");
    expect(n.donnees.theme).toBe("clair");
  });

  it("deux appareils hors ligne déplacent la même séance : la plus récente gagne, partout, dans tous les ordres", () => {
    const base = profilComplet();
    for (const ordre of ["AB", "BA"]) {
      const a = appareil("A", base);
      const b = appareil("B", base);
      converger([a, b], T0);
      // Hors ligne : A déplace à 10:00, B déplace à 20:00, B un peu plus tard.
      a.donnees = { ...a.donnees, seances: a.donnees.seances.map((s) => (s.id === "s1" ? seance("s1", "2027-03-17", 10 * 60) : s)) };
      b.donnees = { ...b.donnees, seances: b.donnees.seances.map((s) => (s.id === "s1" ? seance("s1", "2027-03-19", 20 * 60) : s)) };
      tour(a, [], T0 + HEURE);
      tour(b, [], T0 + 2 * HEURE);
      const [premier, second] = ordre === "AB" ? [a, b] : [b, a];
      tour(premier, [second], T0 + 3 * HEURE);
      tour(second, [premier], T0 + 3 * HEURE);
      converger([a, b], T0 + 4 * HEURE);
      expect(seanceDe(a, "s1")).toEqual(seance("s1", "2027-03-19", 20 * 60));
      expect(seanceDe(b, "s1")).toEqual(seanceDe(a, "s1"));
    }
  });

  it("deux appareils modifient deux séances différentes : les deux modifications restent", () => {
    const base = profilComplet();
    const a = appareil("A", base);
    const b = appareil("B", base);
    converger([a, b], T0);
    a.donnees = { ...a.donnees, seances: a.donnees.seances.map((s) => (s.id === "s1" ? { ...s, etat: "faite" as const } : s)) };
    b.donnees = { ...b.donnees, seances: b.donnees.seances.map((s) => (s.id === "s2" ? { ...s, etat: "sautee" as const } : s)) };
    converger([a, b], T0 + HEURE);
    expect(seanceDe(b, "s1")?.etat).toBe("faite");
    expect(seanceDe(a, "s2")?.etat).toBe("sautee");
  });

  it("un appareil supprime, l'autre modifie après : la modification gagne", () => {
    const base = profilComplet();
    const a = appareil("A", base);
    const b = appareil("B", base);
    converger([a, b], T0);
    a.donnees = { ...a.donnees, seances: a.donnees.seances.filter((s) => s.id !== "s1") };
    tour(a, [], T0 + HEURE);
    b.donnees = { ...b.donnees, seances: b.donnees.seances.map((s) => (s.id === "s1" ? { ...s, etat: "faite" as const } : s)) };
    tour(b, [], T0 + 2 * HEURE);
    converger([a, b], T0 + 3 * HEURE);
    expect(seanceDe(a, "s1")?.etat).toBe("faite");
    expect(seanceDe(b, "s1")?.etat).toBe("faite");
  });

  it("un appareil supprime après la modification de l'autre : la suppression gagne et reste", () => {
    const base = profilComplet();
    const a = appareil("A", base);
    const b = appareil("B", base);
    converger([a, b], T0);
    b.donnees = { ...b.donnees, seances: b.donnees.seances.map((s) => (s.id === "s1" ? { ...s, etat: "faite" as const } : s)) };
    tour(b, [], T0 + HEURE);
    a.donnees = { ...a.donnees, seances: a.donnees.seances.filter((s) => s.id !== "s1") };
    tour(a, [], T0 + 2 * HEURE);
    converger([a, b], T0 + 3 * HEURE);
    expect(seanceDe(a, "s1")).toBeUndefined();
    expect(seanceDe(b, "s1")).toBeUndefined();
    // La suppression est conservée : un tour de plus ne la fait pas revenir.
    converger([a, b], T0 + DAYS(30));
    expect(seanceDe(b, "s1")).toBeUndefined();
  });

  it("une horloge en retard ne fait pas perdre une modification faite après avoir lu celle de l'autre", () => {
    const base = profilComplet();
    const a = appareil("A", base);
    const retard = appareil("B", base, -HEURE);
    converger([a, retard], T0);
    a.donnees = { ...a.donnees, prenom: "Alex" };
    tour(a, [], T0 + 2 * HEURE);
    // B lit la modification de A, puis change le prénom ; son horloge retarde d'une heure.
    tour(retard, [a], T0 + 2 * HEURE);
    expect(retard.donnees.prenom).toBe("Alex");
    retard.donnees = { ...retard.donnees, prenom: "Camille" };
    tour(retard, [], T0 + 2 * HEURE + MINUTE);
    converger([a, retard], T0 + 3 * HEURE);
    expect(a.donnees.prenom).toBe("Camille");
    expect(retard.donnees.prenom).toBe("Camille");
  });

  it("une horloge très en avance ne bloque pas les autres appareils une fois remise à l'heure", () => {
    const base = profilComplet();
    const a = appareil("A", base);
    const fou = appareil("F", base, 400 * JOUR);
    // Tant que l'horloge est fausse, l'appareil qui la suit l'emporte et A réécrit sa copie à chaque tour : c'est la
    // limite connue. Rien n'est abîmé, et ce que A garde est ramené à 24 heures dans le futur.
    tour(a, [fou], T0);
    tour(fou, [a], T0);
    fou.donnees = { ...fou.donnees, prenom: "Zoé" };
    tour(fou, [], T0 + HEURE);
    tour(a, [fou], T0 + 2 * HEURE);
    expect(a.donnees.prenom).toBe("Zoé");
    for (const e of a.etat.elements.values()) expect(e.t).toBeLessThanOrEqual(T0 + 2 * HEURE + SYNCHRO.avanceMaxMs);
    // La personne remet l'heure : tout se calme, et la modification d'un autre appareil, faite après, l'emporte.
    fou.decalage = 0;
    converger([a, fou], T0 + 3 * HEURE);
    a.donnees = { ...a.donnees, prenom: "Alex" };
    converger([a, fou], T0 + 4 * HEURE);
    expect(fou.donnees.prenom).toBe("Alex");
    fou.donnees = { ...fou.donnees, prenom: "Camille" };
    converger([a, fou], T0 + 5 * HEURE);
    expect(a.donnees.prenom).toBe("Camille");
  });

  it("devient stable : un tour de plus ne change plus rien, ni le profil, ni la copie", () => {
    const e = appareil("E", profilComplet());
    const n = appareil("N", { ...donneesVides(), seances: [seance("n1", "2027-03-19")] });
    converger([e, n], T0);
    const avantE = JSON.stringify(e.donnees);
    const avantN = JSON.stringify(n.donnees);
    for (const a of [e, n]) {
      const r = integrer(a.etat, a.donnees, [copieDe(a === e ? n : e)], T0 + DAYS(1));
      expect(r.ok).toBe(true);
      expect(r.ok && r.aEcrire).toBe(false);
    }
    expect(JSON.stringify(e.donnees)).toBe(avantE);
    expect(JSON.stringify(n.donnees)).toBe(avantN);
  });

  it("garde une modification faite pendant que le réseau répondait", () => {
    const e = appareil("E", profilComplet());
    const n = appareil("N", donneesVides());
    tour(e, [], T0);
    const copies = [copieDe(e)];
    // Le calcul se fait sur le profil le plus récent : la séance ajoutée entre-temps n'est pas perdue.
    const recent: DonneesProfil = { ...n.donnees, seances: [seance("tard", "2027-03-20")] };
    const r = integrer(n.etat, recent, copies, T0 + MINUTE);
    expect(r.ok && r.donnees.seances.map((s) => s.id).sort()).toEqual(["s1", "s2", "tard"]);
  });

  it("un élément abîmé dans une copie fait refuser la fusion, sans rien changer", () => {
    const n = appareil("N", { ...donneesVides(), prenom: "Max" });
    const abime: Element = { cle: "seance:x", valeur: '{"id":"x","jour":"pas un jour"}', t: T0, appareil: "E" };
    expect(integrer(n.etat, n.donnees, [[abime]], T0).ok).toBe(false);
    const illisible: Element = { cle: "seance:y", valeur: "{pas du json", t: T0, appareil: "E" };
    expect(integrer(n.etat, n.donnees, [[illisible]], T0).ok).toBe(false);
    expect(n.donnees.prenom).toBe("Max");
  });
});

function DAYS(n: number): number {
  return n * JOUR;
}

describe("sports et listes", () => {
  it("garde l'ordre de priorité des sports d'un appareil à l'autre", () => {
    const sports = [...sportsExemple()].reverse();
    const e = appareil("E", { ...donneesVides(), sports });
    const n = appareil("N", donneesVides());
    converger([e, n], T0);
    expect(n.donnees.sports.map((s) => s.id)).toEqual(sports.map((s) => s.id));
  });

  it("garde l'ordre local des listes et ajoute les nouveautés à la fin", () => {
    const a = appareil("A", { ...donneesVides(), seances: [seance("z", "2027-03-16"), seance("a", "2027-03-17")] });
    const b = appareil("B", { ...donneesVides(), seances: [seance("m", "2027-03-18")] });
    converger([a, b], T0);
    expect(a.donnees.seances.map((s) => s.id)).toEqual(["z", "a", "m"]);
    expect(b.donnees.seances.map((s) => s.id)).toEqual(["m", "a", "z"]);
  });

  it("retire un prénom effacé sur l'autre appareil", () => {
    const a = appareil("A", { ...donneesVides(), prenom: "Léa" });
    const b = appareil("B", donneesVides());
    converger([a, b], T0);
    expect(b.donnees.prenom).toBe("Léa");
    b.donnees = { ...b.donnees, prenom: null };
    converger([a, b], T0 + HEURE);
    expect(a.donnees.prenom).toBeNull();
  });

  it("retire la semaine allégée et le bilan quand l'autre appareil les supprime", () => {
    const a = appareil("A", profilComplet());
    const b = appareil("B", donneesVides());
    converger([a, b], T0);
    expect(b.donnees.allegements).toEqual([{ lundi: "2027-03-22", minimum: 1 }]);
    const { allegements, bilanVuLe, ...sans } = b.donnees;
    expect([allegements, bilanVuLe]).not.toContain(undefined);
    b.donnees = sans;
    converger([a, b], T0 + HEURE);
    expect(a.donnees.allegements).toBeUndefined();
    expect(a.donnees.bilanVuLe).toBeUndefined();
  });

  it("refuse d'appliquer un élément qui rendrait le profil invalide", () => {
    const base = changementsLocaux(profilComplet(), new Map(), "A", horlogeNeuve(), T0);
    const trop = enCarte([...base.elements, { cle: "reglages", valeur: '{"trajetEtDoucheMinutes":"beaucoup"}', t: T0 + 5, appareil: "B" }]);
    expect(() => appliquer(donneesVides(), trop)).toThrow();
  });
});

describe("fusion", () => {
  const element = fc.record({
    cle: fc.constantFrom("a", "b", "c", "d"),
    valeur: fc.oneof(fc.constant(null), fc.constantFrom("1", "2", "3")),
    t: fc.integer({ min: 0, max: 2000 }),
    appareil: fc.constantFrom("x", "y", "z"),
  });
  const liste = fc.array(element, { maxLength: 8 });
  // Les horodatages vont de 0 à 2000 : rien n'est oublié ni ramené en arrière, on teste la règle de fusion seule.
  const ENSEMBLE = 5000;

  const carte = (e: readonly Element[]): Elements => fusionner(new Map(), [e], ENSEMBLE);

  it("est commutative : l'ordre dans lequel on lit les copies ne change rien", () => {
    void fc.assert(
      fc.property(liste, liste, (a, b) => {
        expect(egaux(fusionner(new Map(), [a, b], ENSEMBLE), fusionner(new Map(), [b, a], ENSEMBLE))).toBe(true);
      }),
    );
  });

  it("est idempotente : lire deux fois la même copie ne change rien", () => {
    void fc.assert(
      fc.property(liste, liste, (a, b) => {
        const une = fusionner(carte(a), [b], ENSEMBLE);
        const deux = fusionner(une, [b, a], ENSEMBLE);
        expect(egaux(une, deux)).toBe(true);
      }),
    );
  });

  it("est associative : fusionner par morceaux ou d'un coup donne la même chose", () => {
    void fc.assert(
      fc.property(liste, liste, liste, (a, b, c) => {
        const gauche = fusionner(fusionner(carte(a), [b], ENSEMBLE), [c], ENSEMBLE);
        const droite = fusionner(carte(a), [enTableau(fusionner(carte(b), [c], ENSEMBLE))], ENSEMBLE);
        expect(egaux(gauche, droite)).toBe(true);
      }),
    );
  });

  it("garde toujours le plus récent, et un seul élément par clé", () => {
    void fc.assert(
      fc.property(liste, liste, (a, b) => {
        const f = fusionner(new Map(), [a, b], ENSEMBLE);
        for (const e of [...a, ...b]) {
          const garde = f.get(e.cle);
          expect(garde).toBeDefined();
          expect(garde !== undefined && (garde.t > e.t || gagne(garde, e))).toBe(true);
        }
      }),
    );
  });

  it("choisit un gagnant même à égalité parfaite d'horodatage", () => {
    const x: Element = { cle: "k", valeur: "1", t: 5, appareil: "A" };
    const y: Element = { cle: "k", valeur: "2", t: 5, appareil: "B" };
    expect(fusionner(new Map(), [[x], [y]], ENSEMBLE).get("k")).toEqual(y);
    expect(fusionner(new Map(), [[y], [x]], ENSEMBLE).get("k")).toEqual(y);
  });

  it("oublie une suppression après 180 jours, pas avant", () => {
    const tombe: Element = { cle: "seance:s1", valeur: null, t: T0, appareil: "A" };
    expect(fusionner(new Map(), [[tombe]], T0 + 179 * JOUR).has("seance:s1")).toBe(true);
    expect(fusionner(new Map(), [[tombe]], T0 + 181 * JOUR).has("seance:s1")).toBe(false);
    const vivant: Element = { cle: "seance:s2", valeur: "{}", t: T0, appareil: "A" };
    expect(fusionner(new Map(), [[vivant]], T0 + 400 * JOUR).has("seance:s2")).toBe(true);
  });
});
