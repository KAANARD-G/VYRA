/**
 * Propriétés vérifiées sur des horaires tirés au hasard (brief, section 5.8).
 * Si fast-check trouve un contre-exemple, il affiche la graine : on corrige le code.
 */

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { construireContexte } from "./contexte.ts";
import { LUNDI, avantLaSemaine } from "./horaires-de-test.ts";
import { placeDeLaSemaine } from "./place.ts";
import { choisirSemaine } from "./semaine.ts";
import { ajouterJours, instantLocal } from "./temps.ts";
import type { EntreeSemaine, Evenement, SeanceFixe, Sport, TypeEvenement } from "./types.ts";
import { MOMENTS } from "./types.ts";
import { verifierCreneau } from "./verifier.ts";

const NOMBRE_DE_TIRAGES = 200;

/** Vérifie une propriété synchrone sur des tirages au hasard. */
function verifierPropriete(propriete: Parameters<typeof fc.assert>[0]): void {
  void fc.assert(propriete, { numRuns: NOMBRE_DE_TIRAGES });
}

interface EvenementTire {
  readonly jour: number;
  readonly debut: number;
  readonly duree: number;
  readonly type: TypeEvenement;
}

const evenementTire = fc.record({
  jour: fc.integer({ min: 0, max: 6 }),
  debut: fc.integer({ min: 72, max: 264 }).map((n) => n * 5), // de 06:00 à 22:00
  duree: fc.integer({ min: 6, max: 48 }).map((n) => n * 5), // de 30 min à 4 h
  type: fc.constantFrom<TypeEvenement>("cours", "examen", "travail", "perso"),
});

const momentsTires = fc.subarray([...MOMENTS]);

const sportsTires = fc
  .array(
    fc.record({
      duree: fc.integer({ min: 4, max: 18 }).map((n) => n * 5),
      fois: fc.integer({ min: 1, max: 3 }),
      preferes: momentsTires,
      interdits: momentsTires,
    }),
    { minLength: 1, maxLength: 3 },
  )
  .map((liste): Sport[] =>
    liste.map((s, i) => ({
      id: `sport-${i}`,
      nom: `Sport ${i}`,
      dureeMinutes: s.duree,
      fois: s.fois,
      momentsPreferes: s.preferes,
      // Un sport dont tous les moments sont interdits n'a aucune place : on garde au moins un moment ouvert.
      momentsInterdits: s.interdits.filter((m) => m !== s.preferes[0] && m !== "soir"),
    })),
  );

function evenements(tires: readonly EvenementTire[]): Evenement[] {
  return tires.map((e, i) => {
    const jour = ajouterJours(LUNDI, e.jour);
    return {
      id: `tire-${i}`,
      type: e.type,
      debut: instantLocal(jour, e.debut),
      fin: instantLocal(jour, Math.min(e.debut + e.duree, 1439)),
    };
  });
}

const horairesTires = fc.array(evenementTire, { maxLength: 24 });

function entreeTiree(tires: readonly EvenementTire[], sports: readonly Sport[], seancesFixes: readonly SeanceFixe[] = []): EntreeSemaine {
  return { maintenant: avantLaSemaine(), lundi: LUNDI, evenements: evenements(tires), sports, seancesFixes };
}

describe("propriétés du placement", () => {
  it("aucun bloc ne chevauche un événement et la marge de 15 minutes est respectée", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, (tires, sports) => {
        const entree = entreeTiree(tires, sports);
        for (const seance of choisirSemaine(entree).seances) {
          // Chaque séance placée passe la vérification complète de la section 5.2.
          expect(verifierCreneau(entree, seance.sportId, seance.jour, seance.debutMinute)).toEqual({ possible: true, motif: null });
          // Contrôle indépendant du code du placement, à partir des événements tirés au sort.
          for (const e of tires.filter((t) => t.jour === seance.jourIndex)) {
            const finEvenement = Math.min(e.debut + e.duree, 1439);
            expect(e.debut < seance.finMinute && seance.debutMinute < finEvenement).toBe(false);
            if (finEvenement <= seance.debutMinute) {
              expect(seance.debutMinute - finEvenement).toBeGreaterThanOrEqual(15);
            }
          }
        }
      }),
    );
  });

  it("jamais deux séances le même jour", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, (tires, sports) => {
        const jours = choisirSemaine(entreeTiree(tires, sports)).seances.map((s) => s.jourIndex);
        expect(new Set(jours).size).toBe(jours.length);
      }),
    );
  });

  it("chaque séance demandée est soit placée, soit signalée", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, (tires, sports) => {
        const resultat = choisirSemaine(entreeTiree(tires, sports));
        const demandees = sports.reduce((somme, sport) => somme + sport.fois, 0);
        expect(resultat.seances.length + resultat.sansPlace.length).toBe(demandees);
        const noms = [...resultat.seances, ...resultat.sansPlace].map((s) => `${s.sportId}#${s.numero}`);
        expect(new Set(noms).size).toBe(demandees);
      }),
    );
  });

  it("aucune séance acceptée ne bouge : les nouvelles séances évitent leurs jours", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, fc.nat({ max: 3 }), (tires, sports, combien) => {
        const premiere = choisirSemaine(entreeTiree(tires, sports));
        const acceptees = premiere.seances.slice(0, combien);
        const fixes: SeanceFixe[] = acceptees.map((s) => ({ sportId: s.sportId, jour: s.jour, debutMinute: s.debutMinute, finMinute: s.finMinute }));
        const seconde = choisirSemaine(entreeTiree(tires, sports, fixes));

        const joursFixes = new Set(acceptees.map((s) => s.jourIndex));
        for (const seance of seconde.seances) expect(joursFixes.has(seance.jourIndex)).toBe(false);
        const demandees = sports.reduce((somme, sport) => somme + sport.fois, 0);
        expect(seconde.seances.length + seconde.sansPlace.length).toBe(demandees - acceptees.length);
        // Les séances fixes ne sont jamais rendues : elles ne peuvent donc pas avoir été déplacées.
        const rendues = new Set(seconde.seances.map((s) => `${s.sportId}#${s.numero}`));
        for (const fixe of acceptees) expect(rendues.has(`${fixe.sportId}#${fixe.numero}`)).toBe(false);
      }),
    );
  });

  it("ajouter un cours n'augmente jamais la place", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, evenementTire, (tires, sports, supplementaire) => {
        const avant = placeDeLaSemaine(entreeTiree(tires, sports));
        const apres = placeDeLaSemaine(entreeTiree([...tires, { ...supplementaire, type: "cours" }], sports));
        expect(avant.connu && apres.connu).toBe(true);
        if (avant.connu && apres.connu) {
          expect(apres.placeMinutes).toBeLessThanOrEqual(avant.placeMinutes);
        }
      }),
    );
  });

  it("mêmes entrées, même résultat", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, (tires, sports) => {
        const entree = entreeTiree(tires, sports);
        expect(choisirSemaine(entree)).toEqual(choisirSemaine(entree));
        expect(placeDeLaSemaine(entree)).toEqual(placeDeLaSemaine(entree));
      }),
    );
  });

  it("le contexte garde les événements triés, sans chevauchement", () => {
    verifierPropriete(
      fc.property(horairesTires, sportsTires, (tires, sports) => {
        const { occupe } = construireContexte(entreeTiree(tires, sports));
        occupe.forEach((intervalle, i) => {
          expect(intervalle.fin).toBeGreaterThan(intervalle.debut);
          const suivant = occupe[i + 1];
          if (suivant !== undefined) expect(suivant.debut).toBeGreaterThan(intervalle.fin);
        });
      }),
    );
  });
});
