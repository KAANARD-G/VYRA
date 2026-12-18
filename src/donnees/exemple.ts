/**
 * Un horaire d'exemple, entièrement inventé, pour « Essayer avec un exemple ».
 * Aucun vrai cours, aucun vrai nom.
 */

import type { Sport } from "../placement/index.ts";
import type { EvenementStocke } from "./types.ts";

const h = (heures: number, minutes = 0) => heures * 60 + minutes;

function cours(id: string, titre: string, jourIndex: number, debut: number, fin: number): EvenementStocke {
  return {
    id: `exemple-${id}`,
    type: "cours",
    titre,
    repetition: "hebdomadaire",
    jourIndex,
    date: null,
    debutMinute: debut,
    finMinute: fin,
    depuis: null,
    jusquau: null,
    exceptions: [],
    source: "exemple",
    idOrigine: null,
  };
}

export function evenementsExemple(): EvenementStocke[] {
  return [
    cours("lun-1", "Cours A", 0, h(8, 15), h(10)),
    cours("lun-2", "Cours B", 0, h(10, 15), h(12)),
    cours("mar-1", "Cours C", 1, h(8, 15), h(10)),
    cours("mar-2", "Cours D", 1, h(13, 15), h(15)),
    cours("mer-1", "Cours E", 2, h(10, 15), h(12)),
    cours("jeu-1", "Cours A", 3, h(8, 15), h(12)),
    cours("jeu-2", "Cours F", 3, h(14, 15), h(16)),
    cours("ven-1", "Cours G", 4, h(9, 15), h(12)),
  ];
}

export function sportsExemple(): Sport[] {
  return [
    { id: "exemple-course", nom: "Course", dureeMinutes: 45, fois: 1, momentsPreferes: ["midi"], momentsInterdits: [] },
    { id: "exemple-muscu", nom: "Muscu", dureeMinutes: 60, fois: 1, momentsPreferes: ["soir"], momentsInterdits: ["matin"] },
    { id: "exemple-natation", nom: "Natation", dureeMinutes: 45, fois: 1, momentsPreferes: [], momentsInterdits: [] },
  ];
}
