/** « fondModal » devient « fond-modal » : le nom d'une variable ou d'une classe CSS. */
export function enKebab(nom: string): string {
  return nom.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}
