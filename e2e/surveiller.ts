import type { Page } from "@playwright/test";

/**
 * Surveille une page pendant un test : erreurs de console, violations de la règle de sécurité
 * (Content-Security-Policy) et requêtes vers un autre site que le nôtre.
 */
export async function surveiller(page: Page): Promise<{ erreurs: string[]; hotesExternes: string[] }> {
  const erreurs: string[] = [];
  const hotesExternes: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") erreurs.push(m.text());
  });
  page.on("pageerror", (e) => erreurs.push(String(e)));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith("http") && url.hostname !== "127.0.0.1") hotesExternes.push(url.hostname);
  });
  await page.exposeFunction("signalerViolation", (directive: string) => {
    erreurs.push(`Violation de sécurité : ${directive}`);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      const hote = window as unknown as { signalerViolation?: (directive: string) => void };
      hote.signalerViolation?.(e.violatedDirective);
    });
  });
  return { erreurs, hotesExternes };
}
