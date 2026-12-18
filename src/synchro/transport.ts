/**
 * Ce que le moteur demande au réseau : un appel, une réponse. `plateforme/reseau.ts` en donne la version
 * réelle (`fetch`), les tests une version qui parle directement au serveur, sans réseau.
 * Un statut à 0 veut dire « pas de réseau » : jamais d'exception.
 */

export interface ReponseReseau {
  readonly statut: number;
  readonly corps: Readonly<Record<string, unknown>> | null;
}

export interface OptionsAppel {
  /** Preuve du compte, envoyée en `Authorization: Bearer`. */
  readonly jeton?: string;
  readonly entetes?: Readonly<Record<string, string>>;
  readonly corps?: unknown;
}

export interface Transport {
  appeler(methode: string, chemin: string, options?: OptionsAppel): Promise<ReponseReseau>;
}

export const SANS_RESEAU: ReponseReseau = { statut: 0, corps: null };
