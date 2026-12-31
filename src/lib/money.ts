import type { Locale } from "@/i18n/config";

/** Minor-unit digits. Mirrors currencies.minor_unit for the currencies the UI formats. */
const MINOR: Record<string, number> = { ETB: 2, USD: 2, KES: 2, DJF: 0 };
const digits = (currency: string) => MINOR[currency] ?? 2;

export function formatMoney(minor: number, currency = "ETB", locale: Locale = "en") {
  const d = digits(currency);
  const n = minor / 10 ** d;
  const num = new Intl.NumberFormat("en-ET", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : d,
    maximumFractionDigits: d,
  }).format(n);
  if (currency === "ETB") return locale === "am" ? `${num} ብር` : `ETB ${num}`;
  return `${currency} ${num}`;
}

/** "1,250.50" → 125050. Returns null for anything that is not a plain non-negative amount. */
export function parseMoney(input: string, currency = "ETB"): number | null {
  const d = digits(currency);
  const m = input.trim().replace(/,/g, "").match(/^(\d{1,10})(?:\.(\d+))?$/);
  if (!m) return null;
  const frac = m[2] ?? "";
  if (frac.length > d) return null;
  return Number(m[1]) * 10 ** d + Number(frac.padEnd(d, "0") || 0);
}

/** Decimal string for payment gateways: 125050 → "1250.50". */
export function toDecimalString(minor: number, currency = "ETB") {
  return (minor / 10 ** digits(currency)).toFixed(digits(currency));
}
