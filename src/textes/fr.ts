/**
 * Tous les textes de l'interface, en français, avec tutoiement.
 * Phrases courtes (moins de douze mots), sans point d'exclamation, sans jargon.
 * Pour traduire : copie ce fichier (par exemple en.ts) et garde les mêmes clés.
 */

import { marque } from "../personnaliser.ts";

export const fr = {
  commun: {
    sansJavaScript: "Cette application a besoin de JavaScript pour fonctionner.",
  },
  site: {
    titreDocument: `${marque.nom}, le sport qui suit tes études`,
    description:
      "Place ton sport dans les trous de ton horaire. Quand un cours bouge, tu as une autre place. Gratuit, sans compte, code ouvert.",
    accueilLibelle: `${marque.nom}, accueil`,
    promesse: "Ta semaine change. Ton sport s’adapte.",
    accroche: `${marque.nom} place ton sport dans les trous de ton horaire. Quand un cours bouge, elle propose une autre place.`,
    statut: "L’application n’est pas encore prête. Le code est déjà ouvert.",
    lienCode: "Voir le code sur GitHub",
    description2: "Le sport qui suit tes études.",
    licence: "Logiciel libre sous licence MIT, fourni sans garantie.",
  },
  app: {
    titreDocument: `${marque.nom}, ta semaine`,
    titre: "L’application arrive.",
    socle: "Ton horaire et tes séances s’afficheront ici.",
  },
} as const;
