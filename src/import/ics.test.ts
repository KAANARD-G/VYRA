import { describe, expect, it } from "vitest";

import { lireICS, MAX_EVENEMENTS_IMPORTES, normaliserTexte, ressembleAUnExamen, TAILLE_MAX_ICS_OCTETS, type LectureICS } from "./ics.ts";

// Tous les calendriers de ce fichier sont inventés.
const MAINTENANT = Date.UTC(2027, 2, 15, 7, 0);

const ZURICH = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Zurich",
  "BEGIN:STANDARD",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "END:STANDARD",
  "BEGIN:DAYLIGHT",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "END:DAYLIGHT",
  "END:VTIMEZONE",
].join("\r\n");

const calendrier = (...evenements: string[]): string =>
  ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Exemple inventé//FR", ZURICH, ...evenements, "END:VCALENDAR", ""].join("\r\n");

const evenement = (...lignes: string[]): string => ["BEGIN:VEVENT", "DTSTAMP:20270101T000000Z", ...lignes, "END:VEVENT"].join("\r\n");

function lire(texte: string): LectureICS {
  const r = lireICS(texte, MAINTENANT);
  if (!r.ok) throw new Error(`Refusé : ${r.raison}`);
  return r;
}

describe("lireICS : un cours chaque semaine", () => {
  const texte = calendrier(
    evenement(
      "UID:cours-a@exemple.invalide",
      "DTSTART;TZID=Europe/Zurich:20270315T081500",
      "DTEND;TZID=Europe/Zurich:20270315T100000",
      "RRULE:FREQ=WEEKLY;UNTIL=20270620T215959Z",
      "EXDATE;TZID=Europe/Zurich:20270329T081500",
      "SUMMARY:Cours A",
    ),
    evenement(
      "UID:cours-a@exemple.invalide",
      "RECURRENCE-ID;TZID=Europe/Zurich:20270322T081500",
      "DTSTART;TZID=Europe/Zurich:20270323T140000",
      "DTEND;TZID=Europe/Zurich:20270323T153000",
      "SUMMARY:Cours A (déplacé)",
    ),
  );

  it("reste un seul événement répété, à la même heure locale", () => {
    const { evenements } = lire(texte);
    const serie = evenements.find((e) => e.evenement.repetition === "hebdomadaire")?.evenement;
    expect(serie).toMatchObject({ type: "cours", titre: "Cours A", jourIndex: 0, debutMinute: 8 * 60 + 15, finMinute: 10 * 60, depuis: "2027-03-15", jusquau: "2027-06-20", source: "ics" });
  });

  it("garde les jours supprimés et déplacés comme exceptions, et crée l'événement déplacé", () => {
    const { evenements } = lire(texte);
    const serie = evenements.find((e) => e.evenement.repetition === "hebdomadaire")?.evenement;
    expect(serie?.exceptions).toEqual(["2027-03-22", "2027-03-29"]);
    const deplace = evenements.find((e) => e.evenement.repetition === "aucune")?.evenement;
    expect(deplace).toMatchObject({ titre: "Cours A (déplacé)", date: "2027-03-23", jourIndex: 1, debutMinute: 14 * 60, finMinute: 15 * 60 + 30 });
  });

  it("donne les mêmes identifiants à chaque lecture, et garde l'identifiant d'origine", () => {
    const a = lire(texte).evenements.map((e) => e.evenement.id);
    const b = lire(texte).evenements.map((e) => e.evenement.id);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(a.length);
    expect(lire(texte).evenements[0]?.evenement.idOrigine).toBe("cours-a@exemple.invalide");
  });
});

describe("lireICS : les heures", () => {
  it("convertit l'UTC en heure de Zurich, été comme hiver", () => {
    const { evenements } = lire(
      calendrier(
        evenement("UID:hiver", "DTSTART:20270111T070000Z", "DTEND:20270111T090000Z", "SUMMARY:Hiver"),
        evenement("UID:ete", "DTSTART:20270610T070000Z", "DTEND:20270610T090000Z", "SUMMARY:Été"),
      ),
    );
    const hiver = evenements.find((e) => e.evenement.titre === "Hiver")?.evenement;
    const ete = evenements.find((e) => e.evenement.titre === "Été")?.evenement;
    expect([hiver?.debutMinute, hiver?.finMinute]).toEqual([8 * 60, 10 * 60]);
    expect([ete?.debutMinute, ete?.finMinute]).toEqual([9 * 60, 11 * 60]);
  });

  it("lit une heure sans fuseau comme une heure de Zurich", () => {
    const { evenements } = lire(calendrier(evenement("UID:flottant", "DTSTART:20270315T081500", "DTEND:20270315T100000", "SUMMARY:Flottant")));
    expect(evenements[0]?.evenement).toMatchObject({ debutMinute: 8 * 60 + 15, finMinute: 10 * 60 });
  });

  it("lit un nom de fuseau de Windows comme Zurich", () => {
    const { evenements } = lire(
      calendrier(evenement("UID:windows", "DTSTART;TZID=W. Europe Standard Time:20270315T081500", "DTEND;TZID=W. Europe Standard Time:20270315T100000", "SUMMARY:Windows")),
    );
    expect(evenements[0]?.evenement).toMatchObject({ debutMinute: 8 * 60 + 15, finMinute: 10 * 60 });
  });

  it("un cours du matin garde son heure après le changement d'heure du 28 mars 2027", () => {
    const { evenements } = lire(
      calendrier(evenement("UID:serie", "DTSTART;TZID=Europe/Zurich:20270322T081500", "DTEND;TZID=Europe/Zurich:20270322T100000", "RRULE:FREQ=WEEKLY;COUNT=3", "SUMMARY:Série")),
    );
    expect(evenements).toHaveLength(1);
    expect(evenements[0]?.evenement).toMatchObject({ repetition: "hebdomadaire", debutMinute: 8 * 60 + 15, depuis: "2027-03-22", jusquau: "2027-04-05" });
  });

  it("lit une durée à la place d'une heure de fin", () => {
    const { evenements } = lire(calendrier(evenement("UID:duree", "DTSTART:20270111T070000Z", "DURATION:PT1H30M", "SUMMARY:Durée")));
    expect(evenements[0]?.evenement).toMatchObject({ debutMinute: 8 * 60, finMinute: 9 * 60 + 30 });
  });

  it("ignore un événement sans heure de fin ni durée, et le signale", () => {
    const r = lire(calendrier(evenement("UID:sans-fin", "DTSTART:20270111T070000Z", "SUMMARY:Sans fin"), evenement("UID:ok", "DTSTART:20270111T070000Z", "DTEND:20270111T080000Z", "SUMMARY:Ok")));
    expect(r.evenements).toHaveLength(1);
    expect(r.avertissements).toContainEqual({ code: "duree-nulle", nombre: 1 });
  });

  it("coupe à minuit un événement qui dépasse minuit, et envoie dans les journées un événement de plusieurs jours", () => {
    const r = lire(
      calendrier(
        evenement("UID:nuit", "DTSTART;TZID=Europe/Zurich:20270315T220000", "DTEND;TZID=Europe/Zurich:20270316T010000", "SUMMARY:Nuit"),
        evenement("UID:stage", "DTSTART;TZID=Europe/Zurich:20270315T080000", "DTEND;TZID=Europe/Zurich:20270318T170000", "SUMMARY:Stage"),
      ),
    );
    expect(r.evenements).toHaveLength(1);
    expect(r.evenements[0]?.evenement.finMinute).toBe(24 * 60);
    expect(r.journeesEntieres).toMatchObject([{ titre: "Stage", debut: "2027-03-15", fin: "2027-03-18" }]);
    expect(r.avertissements.map((a) => a.code).sort()).toEqual(["coupe-a-minuit", "plusieurs-jours"]);
  });
});

describe("lireICS : journées entières, examens, annulations", () => {
  it("met les journées entières à part, le dernier jour compris", () => {
    const r = lire(calendrier(evenement("UID:vac", "DTSTART;VALUE=DATE:20270405", "DTEND;VALUE=DATE:20270410", "SUMMARY:Vacances de Pâques")));
    expect(r.evenements).toHaveLength(0);
    expect(r.journeesEntieres).toMatchObject([{ titre: "Vacances de Pâques", debut: "2027-04-05", fin: "2027-04-09" }]);
  });

  it("une journée entière sans fin dure un jour", () => {
    const r = lire(calendrier(evenement("UID:j", "DTSTART;VALUE=DATE:20270405", "SUMMARY:Un jour")));
    expect(r.journeesEntieres).toMatchObject([{ debut: "2027-04-05", fin: "2027-04-05" }]);
  });

  it("propose comme examens les titres avec examen, exam, test, contrôle ou épreuve", () => {
    for (const titre of ["Examen final B", "EXAM de maths", "Test de physique", "Contrôle continu", "Controle", "Épreuve orale", "Examens de juin"]) {
      expect(ressembleAUnExamen(titre), titre).toBe(true);
    }
    for (const titre of ["Cours A", "Contestation", "Latest news", "Protester", "Épreuvette"]) {
      expect(ressembleAUnExamen(titre), titre).toBe(false);
    }
    const r = lire(calendrier(evenement("UID:ex", "DTSTART:20270610T070000Z", "DTEND:20270610T090000Z", "SUMMARY:Examen final B")));
    expect(r.evenements[0]).toMatchObject({ examenSuggere: true, evenement: { type: "examen" } });
  });

  it("saute les événements annulés et le dit", () => {
    const r = lire(
      calendrier(
        evenement("UID:a", "DTSTART:20270111T070000Z", "DTEND:20270111T080000Z", "STATUS:CANCELLED", "SUMMARY:Annulé"),
        evenement("UID:b", "DTSTART:20270111T090000Z", "DTEND:20270111T100000Z", "SUMMARY:Gardé"),
      ),
    );
    expect(r.evenements.map((e) => e.evenement.titre)).toEqual(["Gardé"]);
    expect(r.avertissements).toContainEqual({ code: "annule", nombre: 1 });
  });
});

describe("lireICS : les répétitions", () => {
  it("plusieurs jours par semaine donnent un événement répété par jour, et COUNT fixe le dernier jour", () => {
    const r = lire(
      calendrier(evenement("UID:deux", "DTSTART;TZID=Europe/Zurich:20270315T081500", "DTEND;TZID=Europe/Zurich:20270315T100000", "RRULE:FREQ=WEEKLY;COUNT=4;BYDAY=MO,WE", "SUMMARY:Deux jours")),
    );
    expect(r.evenements.map((e) => [e.evenement.jourIndex, e.evenement.jusquau])).toEqual([
      [0, "2027-03-24"],
      [2, "2027-03-24"],
    ]);
    expect(new Set(r.evenements.map((e) => e.evenement.id)).size).toBe(2);
  });

  it("développe une répétition compliquée jour par jour, et le dit", () => {
    const r = lire(
      calendrier(evenement("UID:quinze", "DTSTART;TZID=Europe/Zurich:20270315T081500", "DTEND;TZID=Europe/Zurich:20270315T100000", "RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=3", "SUMMARY:Tous les quinze jours")),
    );
    expect(r.evenements.map((e) => e.evenement.date)).toEqual(["2027-03-15", "2027-03-29", "2027-04-12"]);
    expect(r.evenements.every((e) => e.evenement.repetition === "aucune" && e.evenement.debutMinute === 8 * 60 + 15)).toBe(true);
    expect(r.avertissements).toContainEqual({ code: "repetition-developpee", nombre: 1 });
  });

  it("n'importe jamais plus que la limite, et le dit", () => {
    const evenements = Array.from({ length: MAX_EVENEMENTS_IMPORTES + 5 }, (_, i) =>
      evenement(`UID:e${String(i)}`, "DTSTART:20270111T070000Z", "DTEND:20270111T080000Z", `SUMMARY:Cours ${String(i)}`),
    );
    const r = lire(calendrier(...evenements));
    expect(r.evenements).toHaveLength(MAX_EVENEMENTS_IMPORTES);
    expect(r.avertissements).toContainEqual({ code: "trop-d-evenements", nombre: 5 });
  });
});

describe("lireICS : textes importés et fichiers refusés", () => {
  it("garde un titre HTML comme du texte, sans caractère de contrôle, et le raccourcit", () => {
    const long = "x".repeat(300);
    const r = lire(
      calendrier(
        evenement("UID:html", "DTSTART:20270111T070000Z", "DTEND:20270111T080000Z", "SUMMARY:<img src=x onerror=alert(1)>"),
        evenement("UID:long", "DTSTART:20270111T090000Z", "DTEND:20270111T100000Z", `SUMMARY:${long}`),
      ),
    );
    expect(r.evenements[0]?.evenement.titre).toBe("<img src=x onerror=alert(1)>");
    expect(r.evenements[1]?.evenement.titre.length).toBe(100);
  });

  it("refuse ce qui n'est pas un calendrier, sans citer son contenu", () => {
    expect(lireICS("", MAINTENANT)).toEqual({ ok: false, raison: "vide" });
    expect(lireICS("   \n  ", MAINTENANT)).toEqual({ ok: false, raison: "vide" });
    expect(lireICS("secret : ceci n'est pas un calendrier", MAINTENANT)).toEqual({ ok: false, raison: "pas-un-calendrier" });
    expect(lireICS("BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", MAINTENANT)).toEqual({ ok: false, raison: "aucun-evenement" });
    expect(lireICS(`BEGIN:VCALENDAR\r\n${"x".repeat(TAILLE_MAX_ICS_OCTETS + 1)}`, MAINTENANT)).toEqual({ ok: false, raison: "trop-gros" });
    const illisible = lireICS("BEGIN:VCALENDAR\r\nceci n'est pas une ligne\r\nEND:VCALENDAR", MAINTENANT);
    expect(illisible).toEqual({ ok: false, raison: "illisible" });
  });

  it("accepte un fichier avec marque d'ordre des octets et des fins de ligne simples", () => {
    const texte = `\uFEFF${calendrier(evenement("UID:bom", "DTSTART:20270111T070000Z", "DTEND:20270111T080000Z", "SUMMARY:Bom")).replaceAll("\r\n", "\n")}`;
    expect(lire(texte).evenements).toHaveLength(1);
  });

  it("normaliserTexte ajoute le fuseau aux heures flottantes, pas aux heures UTC ni aux dates", () => {
    const sortie = normaliserTexte("DTSTART:20270315T081500\nDTEND:20270315T100000Z\nDTSTART;VALUE=DATE:20270405\nEXDATE:20270322T081500,20270329T081500");
    expect(sortie.split("\r\n")).toEqual([
      "DTSTART;TZID=Europe/Zurich:20270315T081500",
      "DTEND:20270315T100000Z",
      "DTSTART;VALUE=DATE:20270405",
      "EXDATE;TZID=Europe/Zurich:20270322T081500,20270329T081500",
    ]);
  });
});
