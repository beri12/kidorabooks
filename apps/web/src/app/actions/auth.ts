"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { SessionGrant } from "@kidora/shared";
import { attempt, fields, localeOf, str, type ActionResult } from "@/lib/action";
import { api, SESSION } from "@/lib/api";

/** Same-site paths only, so ?next= can't send people elsewhere. */
const nextPath = (f: FormData) => { const n = str(f, "next"); return n.length < 500 && /^\/(am|en)(\/[^\\]*)?$/.test(n) && !n.includes("//") ? n : `/${localeOf(f)}/account`; };

async function enter(path: string, f: FormData) {
  const s = await api<SessionGrant>(path, { method: "POST", body: { ...fields(f), password: String(f.get("password") ?? "") } });
  (await cookies()).set(SESSION, s.token, { httpOnly: true, sameSite: "lax", path: "/", expires: new Date(s.expiresAt), secure: !!process.env.VERCEL || (process.env.APP_URL ?? "").startsWith("https://") });
  redirect(nextPath(f));
}
export async function login(_: ActionResult, f: FormData): Promise<ActionResult> { return attempt(() => enter("/auth/login", f)); }
export async function register(_: ActionResult, f: FormData): Promise<ActionResult> { return attempt(() => enter("/auth/register", f)); }

export async function logout(f: FormData) {
  await api("/auth/logout", { method: "POST" }).catch((e: unknown) => console.error("[logout]", e));
  (await cookies()).delete(SESSION);
  redirect(`/${localeOf(f)}`);
}
