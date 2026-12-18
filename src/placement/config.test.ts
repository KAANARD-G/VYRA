/**
 * Les constantes du placement sont celles du brief (section 5.1 à 5.7). Si ce test échoue,
 * quelqu'un a changé une constante : il faut l'accord de la personne, pas un test plus tolérant.
 */

import { describe, expect, it } from "vitest";

import { CONFIG, REGLAGES_PAR_DEFAUT } from "./config.ts";
import { momentDe } from "./creneaux.ts";

const heure = (h: number, m = 0) => h * 60 + m;

describe("constantes du brief", () => {
  it("5.1 : trajet, pas, marge, fenêtres, pause de midi, séances par jour, révision", () => {
    expect(CONFIG.trajetEtDoucheMinutes).toBe(40);
    expect(CONFIG.pasDeRechercheMinutes).toBe(15);
    expect(CONFIG.margeApresEvenementMinutes).toBe(15);
    expect(CONFIG.fenetreSemaine).toEqual({ debut: heure(7), fin: heure(21, 30) });
    expect(CONFIG.fenetreWeekEnd).toEqual({ debut: heure(9), fin: heure(21, 30) });
    expect(CONFIG.pauseDeMidi).toEqual({ debut: heure(11, 30), fin: heure(14), libreMinutes: 20 });
    expect(CONFIG.seancesParJourMax).toBe(1);
    expect(CONFIG.revisionParExamenMinutes).toBe(180);
  });

  it("5.1 : les moments commencent à 11:00, 14:00 et 17:00", () => {
    expect(momentDe(heure(10, 59))).toBe("matin");
    expect(momentDe(heure(11))).toBe("midi");
    expect(momentDe(heure(13, 59))).toBe("midi");
    expect(momentDe(heure(14))).toBe("apres-midi");
    expect(momentDe(heure(16, 59))).toBe("apres-midi");
    expect(momentDe(heure(17))).toBe("soir");
  });

  it("5.2 : un créneau commence au moins 30 minutes après maintenant", () => {
    expect(CONFIG.delaiApresMaintenantMinutes).toBe(30);
  });

  it("5.3 : les coûts", () => {
    expect(CONFIG.couts).toMatchObject({
      momentNonPrefere: 3,
      seuilDeChargeMinutes: 360,
      parHeureAuDessusDuSeuil: 1,
      examenLeMemeJour: 4,
      examenLeLendemainEnSoiree: 2,
      blocTardif: 1,
      debutBlocTardif: heure(19),
      paireDeJours: 2,
    });
  });

  it("5.5 : pas de 15 minutes pour les débuts, 5 pour les longueurs, écart de 30", () => {
    expect(CONFIG.place).toEqual({ pasDeDebutMinutes: 15, pasDeLongueurMinutes: 5, ecartEtatMinutes: 30 });
  });

  it("5.6 : deux alternatives, séance de secours de 20 minutes dans un bloc de 30", () => {
    expect(CONFIG.replacement.alternatives).toBe(2);
    expect(CONFIG.replacement.secours).toEqual({ dureeMinutes: 20, blocMinutes: 30 });
  });

  it("5.7 : mode examens proposé dès deux examens, minimum de 0 à 3, retour sur deux semaines", () => {
    expect(CONFIG.modeExamens).toEqual({ examensPourProposer: 2, minimumDeSeancesMax: 3, semainesDeRetour: 2 });
  });

  it("les réglages par défaut reprennent ces constantes", () => {
    expect(REGLAGES_PAR_DEFAUT.trajetEtDoucheMinutes).toBe(40);
    expect(REGLAGES_PAR_DEFAUT.revisionParExamenMinutes).toBe(180);
  });
});
