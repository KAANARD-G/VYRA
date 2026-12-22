/**
 * Lecture d'un PDF d'horaire sur l'appareil. La bibliothèque pdf.js (Apache-2.0) extrait le texte et sa place ;
 * `pdf-lecture.ts` en tire les cours. Rien n'est envoyé : le PDF est lu en mémoire, puis oublié.
 *
 * pdf.js est lourd (environ 1,8 Mo) : il n'est chargé qu'au moment où la personne choisit un PDF.
 */

import type { PDFDocumentProxy } from "pdfjs-dist";

import type { ResultatICS } from "./ics.ts";
import { lireMorceaux, type MorceauTexte } from "./pdf-lecture.ts";

export const TAILLE_MAX_PDF_OCTETS = 8 * 1024 * 1024;
const MAX_PAGES = 20;
const MAX_MORCEAUX = 40_000;

/** Les cinq premiers octets d'un PDF. */
export function ressembleAUnPDF(octets: Uint8Array): boolean {
  const debut = new TextDecoder("latin1").decode(octets.subarray(0, 1024));
  return debut.includes("%PDF-");
}

interface MorceauPdfjs {
  readonly str?: string;
  readonly transform?: readonly number[];
  readonly width?: number;
  readonly height?: number;
}

/** Où se pose le texte dans la vue de la page : produit des deux matrices PDF, limité à la position. */
function positionDansLaVue(vue: readonly number[], texte: readonly number[]): [number, number] {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = vue;
  const [, , , , x = 0, y = 0] = texte;
  return [a * x + c * y + e, b * x + d * y + f];
}

const LARGEUR_PAGE_IMAGE = 2400;

async function lireLaPremierePage(document: PDFDocumentProxy): Promise<ResultatICS> {
  const ocr = await import("./ocr.ts");
  if (!ocr.lectureDImageDisponible()) return { ok: false, raison: "image" };
  const page = await document.getPage(1);
  const vue = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: LARGEUR_PAGE_IMAGE / vue.width });
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return ocr.lireCanvas(canvas);
}

export async function lirePDF(octets: Uint8Array): Promise<ResultatICS> {
  if (octets.length === 0) return { ok: false, raison: "vide" };
  if (!ressembleAUnPDF(octets)) return { ok: false, raison: "pas-un-pdf" };

  const [pdfjs, travailleur] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = travailleur.default;

  const tache = pdfjs.getDocument({
    data: octets.slice(),
    disableFontFace: true,
    useWorkerFetch: false,
    verbosity: 0,
  });
  let document;
  try {
    // La page n'exécute rien venu du PDF : ni script, ni police en ligne, ni chargement extérieur.
    document = await tache.promise;
  } catch (erreur) {
    await tache.destroy();
    const nom = typeof erreur === "object" && erreur !== null && "name" in erreur ? String(erreur.name) : "";
    return { ok: false, raison: nom === "PasswordException" ? "pdf-protege" : "illisible" };
  }

  try {
    const morceaux: MorceauTexte[] = [];
    const pages = Math.min(document.numPages, MAX_PAGES);
    for (let numero = 1; numero <= pages && morceaux.length < MAX_MORCEAUX; numero++) {
      const page = await document.getPage(numero);
      const vue = page.getViewport({ scale: 1 });
      const contenu = await page.getTextContent();
      for (const brut of contenu.items as readonly MorceauPdfjs[]) {
        if (brut.str === undefined || brut.str.trim() === "" || brut.transform === undefined) continue;
        // Dans la vue, l'axe vertical descend : la position est celle qu'on voit à l'écran, même sur une page tournée.
        const [x, haut] = positionDansLaVue(vue.transform, brut.transform);
        const tournee = vue.rotation % 180 !== 0;
        const largeur = Math.abs((tournee ? brut.height : brut.width) ?? 0);
        const hauteur = Math.abs((tournee ? brut.width : brut.height) ?? 0) || 10;
        morceaux.push({ texte: brut.str, x, haut, largeur, hauteur, page: numero });
      }
      page.cleanup();
    }
    const lu = lireMorceaux(morceaux);
    if (lu.ok || lu.raison !== "image") return lu;
    // Un PDF sans texte est une image dans un PDF (une capture d'écran, un scan) : on lit la première page comme une image.
    return await lireLaPremierePage(document);
  } catch {
    return { ok: false, raison: "illisible" };
  } finally {
    await tache.destroy();
  }
}
