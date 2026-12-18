import { useState } from "react";

/**
 * L'instant présent, lu une fois quand l'écran s'ouvre. Le calcul du placement reçoit toujours la
 * date en paramètre : l'horloge n'est lue qu'ici, au bord de l'interface.
 */
export function useMaintenant(): number {
  const [maintenant] = useState(() => Date.now());
  return maintenant;
}
