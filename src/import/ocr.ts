/**
 * Lecture d'une image d'horaire sur l'appareil. Le moteur de reconnaissance de texte (tesseract.js, Apache-2.0) tourne
 * dans le navigateur, avec des fichiers servis par le site lui-même : rien n'est envoyé, rien n'est chargé ailleurs.
 *
 * Il pèse environ 5 Mo (le moteur, en WebAssembly, et le français) : il n'est chargé qu'au moment où la personne
 * choisit une image. `image-lecture.ts` en tire les cours.
 */

import type { ResultatICS } from "./ics.ts";
import { lireImageHoraire, type Boite, type ImageGris, type MotReconnu } from "./image-lecture.ts";

export const TAILLE_MAX_IMAGE_OCTETS = 12 * 1024 * 1024;
/** On agrandit une petite image jusqu'à cette largeur : le petit texte se lit mal. */
const LARGEUR_CIBLE = 2400;
const COTE_MAX = 4000;
const AGRANDISSEMENT_MAX = 3;
const MARGE_TRAIT = 5;
const MARGE_BLANCHE = 16;

/** Un petit programme WebAssembly qui utilise une instruction SIMD : si le navigateur le refuse, il ne lira pas l'image. */
const TEST_SIMD = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11,
]);

export function lectureDImageDisponible(): boolean {
  try {
    return typeof WebAssembly === "object" && WebAssembly.validate(TEST_SIMD);
  } catch {
    return false;
  }
}

function nouveauCanvas(largeur: number, hauteur: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(largeur));
  canvas.height = Math.max(1, Math.round(hauteur));
  return canvas;
}

/** Une image choisie (PNG, JPEG, WebP) dessinée à une taille qui se lit bien. */
export async function canvasDepuisImage(octets: Uint8Array): Promise<HTMLCanvasElement | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([octets.slice()]));
  } catch {
    return null;
  }
  try {
    const echelle = Math.min(
      Math.max(LARGEUR_CIBLE / bitmap.width, 1),
      AGRANDISSEMENT_MAX,
      COTE_MAX / bitmap.width,
      COTE_MAX / bitmap.height,
    );
    const canvas = nouveauCanvas(bitmap.width * echelle, bitmap.height * echelle);
    const dessin = canvas.getContext("2d");
    if (dessin === null) return null;
    dessin.fillStyle = "white";
    dessin.fillRect(0, 0, canvas.width, canvas.height);
    dessin.imageSmoothingQuality = "high";
    dessin.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

/** Les pixels en niveaux de gris : 0 noir, 255 blanc. */
function enGris(canvas: HTMLCanvasElement): ImageGris | null {
  const dessin = canvas.getContext("2d", { willReadFrequently: true });
  if (dessin === null) return null;
  const { data } = dessin.getImageData(0, 0, canvas.width, canvas.height);
  const gris = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0; i < gris.length; i++) {
    gris[i] = 0.299 * (data[i * 4] ?? 255) + 0.587 * (data[i * 4 + 1] ?? 255) + 0.114 * (data[i * 4 + 2] ?? 255);
  }
  return { largeur: canvas.width, hauteur: canvas.height, donnees: gris };
}

/** Le gris qui revient le plus souvent dans un morceau d'image : le fond de la case. */
function fondDe(gris: Uint8ClampedArray): number {
  const compte = new Uint32Array(256);
  for (const v of gris) compte[v] = (compte[v] ?? 0) + 1;
  let meilleur = 255;
  let nombre = 0;
  compte.forEach((n, v) => {
    if (n > nombre) {
      nombre = n;
      meilleur = v;
    }
  });
  return meilleur;
}

/**
 * Une case, sans ses bords, prête à lire : le fond devient blanc (une case colorée se lit mal) et une marge blanche
 * l'entoure, comme sur une page.
 */
function rogner(canvas: HTMLCanvasElement, boite: Boite): HTMLCanvasElement {
  // Le trait autour de la case fait quelques pixels : on le laisse, sans couper les lettres, qui touchent presque le bord.
  const margeX = Math.max(MARGE_TRAIT, 0.012 * boite.largeur);
  const margeY = Math.max(MARGE_TRAIT, 0.03 * boite.hauteur);
  const largeur = Math.max(1, Math.round(boite.largeur - 2 * margeX));
  const hauteur = Math.max(1, Math.round(boite.hauteur - 2 * margeY));
  const coupe = nouveauCanvas(largeur + 2 * MARGE_BLANCHE, hauteur + 2 * MARGE_BLANCHE);
  const dessin = coupe.getContext("2d", { willReadFrequently: true });
  if (dessin === null) return coupe;
  dessin.fillStyle = "white";
  dessin.fillRect(0, 0, coupe.width, coupe.height);
  dessin.drawImage(canvas, boite.x + margeX, boite.y + margeY, largeur, hauteur, MARGE_BLANCHE, MARGE_BLANCHE, largeur, hauteur);
  const pixels = dessin.getImageData(MARGE_BLANCHE, MARGE_BLANCHE, largeur, hauteur);
  const gris = new Uint8ClampedArray(largeur * hauteur);
  for (let i = 0; i < gris.length; i++) {
    gris[i] = 0.299 * (pixels.data[i * 4] ?? 255) + 0.587 * (pixels.data[i * 4 + 1] ?? 255) + 0.114 * (pixels.data[i * 4 + 2] ?? 255);
  }
  const fond = Math.max(1, fondDe(gris));
  for (let i = 0; i < gris.length; i++) {
    const v = Math.min(255, ((gris[i] ?? 255) * 255) / fond);
    pixels.data[i * 4] = v;
    pixels.data[i * 4 + 1] = v;
    pixels.data[i * 4 + 2] = v;
    pixels.data[i * 4 + 3] = 255;
  }
  dessin.putImageData(pixels, MARGE_BLANCHE, MARGE_BLANCHE);
  return coupe;
}

interface MotTesseract {
  readonly text: string;
  readonly confidence: number;
  readonly bbox: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
}

interface BlocTesseract {
  readonly paragraphs: readonly { readonly lines: readonly { readonly words: readonly MotTesseract[] }[] }[];
}

/** Les mots d'une lecture, avec leur place dans l'image entière (`decalageX` et `decalageY` : le coin du morceau lu). */
function motsDe(blocs: readonly BlocTesseract[] | null | undefined, decalageX: number, decalageY: number): MotReconnu[] {
  const mots: MotReconnu[] = [];
  for (const bloc of blocs ?? []) {
    for (const paragraphe of bloc.paragraphs) {
      for (const ligne of paragraphe.lines) {
        for (const mot of ligne.words) {
          mots.push({
            texte: mot.text,
            x: mot.bbox.x0 + decalageX,
            haut: mot.bbox.y0 + decalageY,
            largeur: mot.bbox.x1 - mot.bbox.x0,
            hauteur: mot.bbox.y1 - mot.bbox.y0,
            confiance: mot.confidence,
          });
        }
      }
    }
  }
  return mots;
}

/** Un morceau de l'image, tel quel. */
function decouper(canvas: HTMLCanvasElement, boite: Boite): HTMLCanvasElement {
  const coupe = nouveauCanvas(boite.largeur, boite.hauteur);
  coupe.getContext("2d")?.drawImage(canvas, boite.x, boite.y, boite.largeur, boite.hauteur, 0, 0, coupe.width, coupe.height);
  return coupe;
}

/**
 * Lit une image d'horaire dessinée dans un canvas. Rend `{ ok: false, raison: "image" }` quand le navigateur ne sait
 * pas lancer le moteur, et `aucun-cours` quand l'image n'est pas une grille d'horaire.
 */
export async function lireCanvas(canvas: HTMLCanvasElement): Promise<ResultatICS> {
  if (!lectureDImageDisponible()) return { ok: false, raison: "image" };
  const image = enGris(canvas);
  if (image === null) return { ok: false, raison: "illisible" };

  const { createWorker, PSM } = await import("tesseract.js");
  const base = new URL(import.meta.env.BASE_URL, window.location.href).href;
  const travailleur = await createWorker("fra", 1, {
    workerPath: `${base}ocr/worker.min.js`,
    corePath: `${base}ocr/tesseract-core-simd-lstm.wasm.js`,
    langPath: `${base}ocr/lang`,
    gzip: true,
    workerBlobURL: false,
    cacheMethod: "none",
  });
  try {
    // Première lecture : tous les mots de l'image, dans l'ordre où le moteur les trouve (jours, heures, titres).
    // Le moteur écrit des remarques (« Estimating resolution… ») sur la console : on les envoie nulle part.
    await travailleur.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, debug_file: "/dev/null" });
    const { data } = await travailleur.recognize(canvas, {}, { blocks: true });
    const mots = motsDe(data.blocks, 0, 0);

    // Seconde lecture : chaque case seule, comme un bloc de texte.
    await travailleur.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const resultat = await lireImageHoraire(mots, image, {
      lireCase: async (boite) => {
        const lue = await travailleur.recognize(rogner(canvas, boite), {}, { text: true });
        return lue.data.text.split("\n");
      },
      lireLesHeures: async (bande) => {
        // La colonne des heures : un bloc de lignes, des chiffres et la lettre h seulement.
        await travailleur.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, tessedit_char_whitelist: "0123456789h:. " });
        const lue = await travailleur.recognize(decouper(canvas, bande), {}, { blocks: true });
        await travailleur.setParameters({ tessedit_char_whitelist: "" });
        return motsDe(lue.data.blocks, bande.x, bande.y);
      },
    });
    return resultat.ok ? resultat : { ok: false, raison: resultat.raison };
  } finally {
    await travailleur.terminate();
  }
}

/** Lit une image choisie par la personne (PNG, JPEG, WebP). */
export async function lireImage(octets: Uint8Array): Promise<ResultatICS> {
  const canvas = await canvasDepuisImage(octets);
  if (canvas === null) return { ok: false, raison: "illisible" };
  return lireCanvas(canvas);
}
