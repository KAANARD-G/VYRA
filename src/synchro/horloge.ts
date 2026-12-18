/**
 * Horloge logique hybride : un horodatage qui suit l'heure de l'appareil, mais qui ne recule jamais
 * devant une modification déjà lue. Un téléphone dont l'heure est en retard ne perd donc pas une
 * modification faite après avoir lu celle d'un autre appareil.
 */

import { SYNCHRO } from "./config.ts";

export interface Horloge {
  /** Le plus grand horodatage vu ou donné jusqu'ici. */
  readonly dernier: number;
}

export const horlogeNeuve = (): Horloge => ({ dernier: 0 });

/** Un horodatage trop loin dans le futur est ramené à la limite, pour qu'une horloge folle ne bloque pas les autres. */
export const limiterAvance = (t: number, maintenant: number): number => Math.min(t, Math.trunc(maintenant) + SYNCHRO.avanceMaxMs);

/**
 * Donne un horodatage pour une modification faite maintenant, plus grand que tous ceux qu'on a vus. Si l'horloge de
 * l'appareil a été très en avance puis remise à l'heure, le passé lointain qu'elle a laissé ne compte plus.
 */
export function frapper(horloge: Horloge, maintenant: number): { readonly t: number; readonly horloge: Horloge } {
  const t = Math.max(Math.trunc(maintenant), limiterAvance(horloge.dernier, maintenant) + 1);
  return { t, horloge: { dernier: t } };
}

/** À appeler pour chaque horodatage lu chez un autre appareil. */
export function observer(horloge: Horloge, tVu: number, maintenant: number): Horloge {
  return { dernier: Math.max(horloge.dernier, limiterAvance(tVu, maintenant)) };
}
