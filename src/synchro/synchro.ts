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

export type RaisonErreur = "reseau" | "refuse" | "trop-gros" | "illisible" | "desactive" | "supprime";

export type EtatSynchro =
  | { readonly statut: "non-disponible" }
  | { readonly statut: "non-relie" }
  /** Cet appareil a été retiré depuis un autre appareil : il garde ses données, mais ne se met plus à jour. */
  | { readonly statut: "retire" }
  | {
      readonly statut: "relie";
      readonly appareils: readonly AppareilRelie[];
      /** Heure de la dernière mise à jour réussie, ou `null` si elle n'a pas encore eu lieu. */
      readonly derniereMiseAJour: number | null;
      readonly enCours: boolean;
      readonly erreur: RaisonErreur | null;
      readonly ordinateurPartage: boolean;
    };

/** Où en est une liaison, vu de l'un ou de l'autre appareil. */
export type VueLiaison =
  /** Le code est affiché (ou envoyé) : on attend l'autre appareil. */
  | { readonly phase: "attente" }
  /** Les deux appareils affichent ce code : la personne vérifie qu'il est le même. */
  | { readonly phase: "verification"; readonly code: string }
  | { readonly phase: "terminee" }
  | { readonly phase: "refusee" }
  /** Deux minutes sont passées. */
  | { readonly phase: "expiree" }
  /** Cinq essais ratés : il faut un nouveau code. */
  | { readonly phase: "detruite" }
  /** Les clés échangées ne correspondent pas à ce que l'autre appareil avait annoncé : liaison abandonnée. */
  | { readonly phase: "alerte" }
  | { readonly phase: "reseau" };

/** Du côté de l'appareil déjà relié : celui qui affiche le code. */
export interface LiaisonAffichee {
  /** Le code à recopier, par exemple `ABCDEF-GHJKMN-PQRSTV`. */
  readonly code: string;
  /** Le même code, pour le QR code. Il ne contient jamais le secret. */
  readonly expireLe: number;
  readonly interroger: () => Promise<VueLiaison>;
  /** À appeler seulement après avoir vu la phase « verification ». */
  readonly accepter: () => Promise<boolean>;
  readonly refuser: () => Promise<void>;
  /** Détruit le code tout de suite. */
  readonly annuler: () => Promise<void>;
}

/** Du côté du nouvel appareil : celui qui lit ou recopie le code. */
export interface LiaisonRejointe {
  readonly interroger: () => Promise<VueLiaison>;
  readonly annuler: () => void;
}

export type RaisonDeLiaison =
  | "code-invalide"
  | "refuse"
  | "deja-utilise"
  | "expiree"
  | "reseau"
  | "deja-relie"
  | "retire"
  | "desactive";

export type ResultatLiaisonAffichee =
  | { readonly ok: true; readonly liaison: LiaisonAffichee }
  | { readonly ok: false; readonly raison: RaisonDeLiaison };

export type ResultatRejoindre =
  | { readonly ok: true; readonly liaison: LiaisonRejointe }
  | { readonly ok: false; readonly raison: RaisonDeLiaison };

export type ResultatSecours = "ok" | "code-invalide" | "introuvable" | "reseau" | "deja-relie" | "retire" | "desactive";

export interface Synchro {
  readonly etat: () => EtatSynchro;
  readonly abonner: (rappel: () => void) => () => void;
  /** Met à jour maintenant : lit les autres copies, fusionne, écrit la sienne. Ne lève jamais d'erreur. */
  readonly synchroniser: () => Promise<void>;

  /** Affiche un code de liaison. Relie d'abord cet appareil (copie en ligne) s'il ne l'est pas encore. */
  readonly demarrerLiaison: () => Promise<ResultatLiaisonAffichee>;
  /** Lit ou reçoit le code d'un autre appareil. */
  readonly rejoindre: (texte: string) => Promise<ResultatRejoindre>;
  /** Le code de secours (le secret, écrit pour qu'on puisse le noter). `null` si cet appareil n'est pas relié. */
  readonly codeDeSecours: () => Promise<string | null>;
  readonly restaurerDepuisSecours: (texte: string) => Promise<ResultatSecours>;

  /** Retire un appareil : nouveau secret, ancienne copie supprimée. Ne supprime rien sur l'appareil retiré. */
  readonly retirer: (idAppareil: string) => Promise<boolean>;
  readonly marquerVus: () => void;
  /** Arrête sur cet appareil : sa propre copie en ligne est supprimée, celles des autres restent. */
  readonly arreter: () => Promise<void>;
  /** Supprime toute la copie en ligne, puis arrête. Renvoie faux si le réseau a manqué : rien n'a changé. */
  readonly supprimerLaCopie: () => Promise<boolean>;
}
