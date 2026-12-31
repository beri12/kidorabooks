import "server-only";
import { unstable_rethrow } from "next/navigation";
import { DEFAULT_LOCALE, isLocale } from "@kidora/shared";
import { ApiFailure } from "./api";

export type ActionResult = { ok?: boolean; error?: string } | null;

/** Turns the API's refusals into an error code the page can translate; logs anything else. */
export async function attempt(fn: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e); // redirects travel as exceptions
    if (e instanceof ApiFailure) return { error: e.code };
    console.error("[action]", e);
    return { error: "generic" };
  }
}

export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const localeOf = (f: FormData) => { const l = str(f, "locale"); return isLocale(l) ? l : DEFAULT_LOCALE; };
/** An id goes into an API path, so it must not be able to change that path. */
export const seg = (f: FormData, k: string) => encodeURIComponent(str(f, k)) || "-";
/** Text fields as JSON. "$…" names belong to Next.js. */
export const fields = (f: FormData) => Object.fromEntries([...f].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")));
/** The same fields plus any photo that was actually chosen. */
export function multipart(f: FormData) {
  const out = new FormData();
  for (const [k, v] of f) if (!k.startsWith("$") && (typeof v === "string" || v.size > 0)) out.append(k, v);
  return out;
}
