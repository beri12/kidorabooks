import "server-only";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { AppError } from "./errors";

export type ActionResult = { ok?: boolean; error?: string } | null;

/** Turns expected failures into an error code the UI can translate; logs the rest. */
export async function attempt(fn: () => Promise<void>): Promise<ActionResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof AppError) return { error: e.code };
    console.error("[action]", e);
    return { error: "generic" };
  }
}

export const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
export const clientIp = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);
export function uuidField(f: FormData, k: string) {
  const v = str(f, k);
  if (!isUuid(v)) throw new AppError("notFound");
  return v;
}
