"use client";
import { createContext, useContext } from "react";
import type { Locale } from "@kidora/shared";
import type { Dict } from "@/i18n";

const Ctx = createContext<{ locale: Locale; t: Dict } | null>(null);
export function I18nProvider({ locale, t, children }: { locale: Locale; t: Dict; children: React.ReactNode }) {
  return <Ctx.Provider value={{ locale, t }}>{children}</Ctx.Provider>;
}
export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error("I18nProvider missing");
  return v;
}
/** Error code → sentence in the reader's language. */
export function useErrorText() {
  const { t } = useI18n();
  return (code?: string) => (!code ? "" : code === "stillPending" ? t.order.stillPending : (t.errors as Record<string, string>)[code] ?? t.errors.generic);
}
