import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Bouton } from "./Bouton.tsx";
import { Champ } from "./Champ.tsx";
import { Icone } from "./Icone.tsx";
import { Liste, Ligne } from "./Ligne.tsx";
import { Semaine } from "./Semaine.tsx";
import { Texte } from "./Texte.tsx";
import { Trace } from "./Trace.tsx";

describe("Texte", () => {
  it("applique la classe du style choisi", () => {
    expect(renderToStaticMarkup(<Texte variante="chiffreXL">4 h</Texte>)).toContain('class="texte-chiffre-xl"');
    expect(renderToStaticMarkup(<Texte variante="corpsFort" secondaire chiffres>x</Texte>)).toContain('class="texte-corps-fort secondaire chiffres"');
  });

  it("choisit la balise sans changer le style", () => {
    expect(renderToStaticMarkup(<Texte variante="titre1" balise="h1">Titre</Texte>)).toMatch(/^<h1 /);
  });
});

describe("Bouton", () => {
  it("est un bouton principal de type button par défaut", () => {
    const html = renderToStaticMarkup(<Bouton>Placer mes séances</Bouton>);
    expect(html).toContain("bouton-principal");
    expect(html).toContain('type="button"');
    expect(html).not.toContain("disabled");
  });

  it("en attente : garde le texte, devient occupé et désactivé", () => {
    const html = renderToStaticMarkup(<Bouton chargement>Placer mes séances</Bouton>);
    expect(html).toContain("Placer mes séances");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("disabled");
    expect(html.match(/bouton-point"/g)).toHaveLength(3);
  });

  it("sait dire qu'il est appuyé", () => {
    expect(renderToStaticMarkup(<Bouton variante="secondaire" appuye>Sombre</Bouton>)).toContain('aria-pressed="true"');
    expect(renderToStaticMarkup(<Bouton variante="secondaire" appuye={false}>Sombre</Bouton>)).toContain('aria-pressed="false"');
  });
});

describe("Champ", () => {
  const surChangement = () => undefined;

  it("relie le libellé au champ", () => {
    const html = renderToStaticMarkup(<Champ libelle="Trajet" valeur="20" onChange={surChangement} />);
    const id = /for="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeDefined();
    expect(html).toContain(`id="${id ?? ""}"`);
  });

  it("annonce l'aide, puis l'erreur à sa place", () => {
    const aide = renderToStaticMarkup(<Champ libelle="Trajet" valeur="" onChange={surChangement} aide="En minutes." />);
    expect(aide).toContain("En minutes.");
    expect(aide).toContain("aria-describedby");
    expect(aide).not.toContain("aria-invalid");

    const erreur = renderToStaticMarkup(<Champ libelle="Trajet" valeur="" onChange={surChangement} aide="En minutes." erreur="Mets un nombre." />);
    expect(erreur).toContain("Mets un nombre.");
    expect(erreur).not.toContain("En minutes.");
    expect(erreur).toContain('aria-invalid="true"');
    expect(erreur).toContain("champ-erreur");
  });
});

describe("Icone", () => {
  it("est décorative sans titre", () => {
    expect(renderToStaticMarkup(<Icone nom="course" />)).toContain('aria-hidden="true"');
  });

  it("devient une image nommée avec un titre", () => {
    const html = renderToStaticMarkup(<Icone nom="semaine" titre="Semaine" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Semaine"');
  });
});

describe("Ligne et Liste", () => {
  it("est une liste, avec une ligne simple ou double", () => {
    const html = renderToStaticMarkup(
      <Liste libelle="Séances">
        <Ligne titre="Course" detail="Mardi, 12:15" duree="1 h 15" />
        <Ligne titre="Muscu" sousTitre="Après les cours" />
      </Liste>,
    );
    expect(html).toContain('aria-label="Séances"');
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html.match(/ligne-double/g)).toHaveLength(1);
  });

  it("devient un bouton seulement quand on peut cliquer", () => {
    expect(renderToStaticMarkup(<Ligne titre="Course" />)).not.toContain("<button");
    expect(renderToStaticMarkup(<Ligne titre="Course" onClick={() => undefined} />)).toContain("<button");
  });
});

describe("Semaine", () => {
  const blocs = [
    { jourIndex: 1, debutMinute: 12 * 60 + 15, finMinute: 13 * 60 + 40, type: "sport", titre: "Course" },
    { jourIndex: 0, debutMinute: 9 * 60, finMinute: 11 * 60, type: "cours", titre: "Cours" },
  ] as const;

  it("lit chaque bloc en toutes lettres", () => {
    const html = renderToStaticMarkup(<Semaine blocs={blocs} />);
    expect(html).toContain("Mardi, course de 12:15 à 13:40");
    expect(html).toContain("Lundi, cours de 09:00 à 11:00");
  });

  it("annonce un conflit et une proposition", () => {
    const html = renderToStaticMarkup(
      <Semaine blocs={[{ jourIndex: 2, debutMinute: 600, finMinute: 660, type: "conflit", titre: "Muscu" }]} />,
    );
    expect(html).toContain("Mercredi, muscu de 10:00 à 11:00, conflit");
  });

  it("a sept jours, du lundi au dimanche, et marque aujourd'hui", () => {
    const html = renderToStaticMarkup(<Semaine blocs={[]} aujourdhui={2} />);
    expect(html.match(/class="semaine-jour( est-aujourdhui)?"/g)).toHaveLength(7);
    expect(html).toContain("Mercredi, aujourd’hui");
  });

  it("ne met aucun texte visible dans les blocs sans l'option titres", () => {
    expect(renderToStaticMarkup(<Semaine blocs={blocs} />)).not.toContain("semaine-bloc-titre");
    expect(renderToStaticMarkup(<Semaine blocs={blocs} titres />)).toContain("semaine-bloc-titre");
  });

  it("devient cliquable seulement avec un gestionnaire", () => {
    expect(renderToStaticMarkup(<Semaine blocs={blocs} />)).not.toContain("<button");
    expect(renderToStaticMarkup(<Semaine blocs={blocs} onBloc={() => undefined} />)).toContain("<button");
  });
});

describe("Trace", () => {
  const points = [
    { libelle: "12", placeMinutes: 480 },
    { libelle: "13", placeMinutes: 150 },
    { libelle: "14", placeMinutes: null },
  ];

  it("colore le point de la semaine selon l'état de la place", () => {
    const large = renderToStaticMarkup(<Trace points={[{ libelle: "12", placeMinutes: 480 }]} besoinMinutes={270} indexCourant={0} />);
    expect(large).toContain("etat-ample");
    const manque = renderToStaticMarkup(<Trace points={[{ libelle: "12", placeMinutes: 100 }]} besoinMinutes={270} indexCourant={0} />);
    expect(manque).toContain("etat-insuffisant");
  });

  it("n'a jamais deux signaux rouges : pas de creux quand la semaine en cours est déjà en rouge", () => {
    const html = renderToStaticMarkup(
      <Trace points={[{ libelle: "12", placeMinutes: 100 }, { libelle: "13", placeMinutes: 50 }]} besoinMinutes={270} indexCourant={0} />,
    );
    expect(html).not.toContain("trace-point-creux");
  });

  it("garde une version écrite avec les semaines inconnues dites comme telles", () => {
    const html = renderToStaticMarkup(<Trace points={points} besoinMinutes={270} indexCourant={0} />);
    expect(html).toContain("Semaine 12 : 8 h de place libre");
    expect(html).toContain("Semaine 14 : Horaire incomplet, place inconnue");
    expect(html).toContain("Besoin : 4 h 30");
  });

  it("n'invente pas de courbe pour une semaine inconnue", () => {
    const html = renderToStaticMarkup(
      <Trace points={[{ libelle: "12", placeMinutes: 400 }, { libelle: "13", placeMinutes: null }, { libelle: "14", placeMinutes: 380 }]} besoinMinutes={270} indexCourant={0} />,
    );
    expect(html.match(/<polyline/g)).toHaveLength(2);
  });
});
