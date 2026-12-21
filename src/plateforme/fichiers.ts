/** Fichiers : enregistrer un export sur l'appareil, lire un fichier choisi par la personne. */

/** Déclenche le téléchargement d'un fichier texte. Rien ne quitte l'appareil. */
export function telechargerFichier(nom: string, contenu: string, type: string): void {
  const blob = new Blob([contenu], { type });
  const adresse = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = adresse;
  lien.download = nom;
  lien.rel = "noopener";
  document.body.append(lien);
  lien.click();
  lien.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(adresse);
  }, 0);
}

export class FichierTropGros extends Error {
  readonly octets: number;

  constructor(octets: number) {
    super("Fichier trop gros");
    this.octets = octets;
  }
}

/** Lit un fichier texte, après avoir vérifié sa taille : un fichier inconnu peut être énorme. */
export async function lireFichierTexte(fichier: File, maxOctets: number): Promise<string> {
  if (fichier.size > maxOctets) throw new FichierTropGros(fichier.size);
  return fichier.text();
}

/** Lit un fichier en octets (un PDF), après avoir vérifié sa taille. */
export async function lireFichierOctets(fichier: File, maxOctets: number): Promise<Uint8Array> {
  if (fichier.size > maxOctets) throw new FichierTropGros(fichier.size);
  return new Uint8Array(await fichier.arrayBuffer());
}

/** Identifiant aléatoire pour un profil ou un événement. */
export function nouvelIdentifiant(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
