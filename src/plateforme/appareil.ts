/** Un nom court pour cet appareil, que verront les autres : « iPhone », « Mac »… Rien de plus précis. */

export function nomDeLAppareil(): string {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (ua.includes("iPhone")) return "iPhone";
  if (ua.includes("iPad")) return "iPad";
  if (ua.includes("Android")) return "Android";
  if (/Macintosh|Mac OS X/.test(ua)) return "Mac";
  if (ua.includes("Windows")) return "Windows";
  if (/Linux|X11/.test(ua)) return "Linux";
  return "Appareil";
}
