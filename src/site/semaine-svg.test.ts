import { describe, expect, it } from "vitest";

import { dessinSemaine } from "./semaine-svg.ts";

interface Rect {
  readonly classe: string;
  readonly x: number;
  readonly y: number;
  readonly l: number;
  readonly h: number;
}

function rects(svg: string): Rect[] {
  return [...svg.matchAll(/<rect class="([^"]+)" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"\/>/g)].map((m) => ({
    classe: m[1] ?? "",
    x: Number(m[2]),
    y: Number(m[3]),
    l: Number(m[4]),
    h: Number(m[5]),
  }));
}

function un(r: Rect | undefined): Rect {
  if (r === undefined) throw new Error("bloc absent du dessin");
  return r;
}

const recoupe = (a: Rect, b: Rect): boolean => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.h && b.y < a.y + a.h;

describe("le dessin de la semaine de la page d'accueil", () => {
  const svg = dessinSemaine("Une semaine");
  const tous = rects(svg);
  const viewBox = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const largeur = Number(viewBox?.[1]);
  const hauteur = Number(viewBox?.[2]);

  it("se présente comme une image, avec une description, et cache ses lettres aux lecteurs d'écran", () => {
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Une semaine"');
    const textes = svg.match(/<text /g) ?? [];
    expect(textes.length).toBe(7 + 3);
    expect(svg.match(/<text [^>]*aria-hidden="true"/g)?.length).toBe(textes.length);
  });

  it("garde chaque bloc dans la grille", () => {
    expect(tous.length).toBeGreaterThan(8);
    for (const r of tous) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.l).toBeLessThanOrEqual(largeur);
      expect(r.y + r.h).toBeLessThanOrEqual(hauteur);
    }
  });

  it("dans l'état final, la séance ne touche aucun cours et le cours qui a bougé ne touche aucun autre cours", () => {
    const sport = tous.filter((r) => r.classe === "hero-sport");
    const cours = tous.filter((r) => r.classe.startsWith("hero-cours"));
    const mobile = tous.filter((r) => r.classe.includes("hero-cours-mobile"));
    expect(sport).toHaveLength(1);
    expect(mobile).toHaveLength(1);
    for (const c of cours) expect(recoupe(un(sport[0]), c), "séance et cours").toBe(false);
    for (const c of cours) if (c !== mobile[0]) expect(recoupe(un(mobile[0]), c), "cours qui a bougé et autre cours").toBe(false);
  });

  it("au départ, la séance prévue est dans le trou où le cours va arriver : c'est le conflit montré en rouge", () => {
    const conflit = tous.find((r) => r.classe === "hero-conflit");
    const mobile = tous.find((r) => r.classe.includes("hero-cours-mobile"));
    expect(conflit).toBeDefined();
    expect(recoupe(un(conflit), un(mobile))).toBe(true);
    // Le conflit ne recoupe aucun autre cours : avant que le cours arrive, la place était libre.
    for (const c of tous.filter((r) => r.classe === "hero-cours")) expect(recoupe(un(conflit), c)).toBe(false);
  });

  it("ne contient ni couleur ni taille d'écran : tout passe par les classes", () => {
    expect(svg).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(svg).not.toMatch(/\d(px|rem|em)\b/);
    expect(svg).not.toContain("style=");
  });
});
