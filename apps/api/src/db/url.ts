/** Neon's pooled address runs PgBouncer, which migrations must bypass. Any other address is returned as it is. */
export const directUrl = (url: string) => url.replace(/-pooler(?=\.[^/@]*\.neon\.tech(?:[:/?]|$))/, "");

/** No address means the embedded development database. */
export function isLocalDatabase(url: string | undefined) {
  if (!url) return true;
  try { return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname); } catch { return false; }
}
