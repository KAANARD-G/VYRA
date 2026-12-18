/**
 * L'interface commune de la synchronisation. Les écrans ne connaissent qu'elle : la réalisation par
 * Netlify (copies chiffrées en ligne) peut un jour être remplacée par iCloud dans l'application iPhone,
 * sans toucher aux écrans.
 */

export interface AppareilRelie {
  readonly id: string;
  readonly nom: string;
  readonly ajouteLe: number;
  /** Vrai pour l'appareil sur lequel on regarde. */
  readonly cetAppareil: boolean;
  /** Vrai tant que la personne n'a pas vu qu'il vient d'être relié. */
  readonly nouveau: boolean;
}

export type RaisonErreur = "reseau" | "refuse" | "trop-gros" | "illisible" | "desactive";

export type EtatSynchro =
  | { readonly statut: "non-disponible" }
  | { readonly statut: "non-relie" }
  | {
      readonly statut: "relie";
      readonly appareils: readonly AppareilRelie[];
      /** Heure de la dernière mise à jour réussie, ou `null` si elle n'a pas encore eu lieu. */
      readonly derniereMiseAJour: number | null;
      readonly enCours: boolean;
      readonly erreur: RaisonErreur | null;
      readonly ordinateurPartage: boolean;
    };

export interface Synchro {
  readonly etat: () => EtatSynchro;
  readonly abonner: (rappel: () => void) => () => void;
  /** Met à jour maintenant : lit les autres copies, fusionne, écrit la sienne. Ne lève jamais d'erreur. */
  readonly synchroniser: () => Promise<void>;
  /** Retire un appareil : nouveau secret, ancienne copie supprimée. */
  readonly retirer: (idAppareil: string) => Promise<boolean>;
  /** Arrête la synchronisation sur cet appareil, la copie en ligne reste. */
  readonly arreter: () => void;
  /** Supprime la copie en ligne, puis arrête. */
  readonly supprimerLaCopie: () => Promise<boolean>;
}
