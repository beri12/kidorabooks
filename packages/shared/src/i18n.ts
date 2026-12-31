export const LOCALES = ["am", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "am";
export const LOCALE_NAMES: Record<Locale, string> = { am: "አማርኛ", en: "English" };
export const isLocale = (v: string): v is Locale => (LOCALES as readonly string[]).includes(v);

/** Pick the reader's language from a `Translations` map, falling back to English. */
export const tr = (t: { en: string } & Record<string, string | undefined>, l: Locale): string => t[l] || t.en;

export function fmt(s: string, v: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
}

/** Amharic readers get the Ethiopian calendar, e.g. ታኅሣሥ 22 ቀን 2019. */
export function formatDate(date: Date | string, l: Locale) {
  const d = new Date(date);
  return new Intl.DateTimeFormat(l === "am" ? "am-ET-u-ca-ethiopic-nu-latn" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Addis_Ababa",
  }).format(d).replace(/\s*(ERA\d|ዓ\/ም|ዓ\/ዓ)\s*/g, " ").trim();
}
