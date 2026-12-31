import "server-only";
import { createHmac } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ApiError, Category, Me } from "@kidora/shared";

export const SESSION = "kb_session";
export const apiUrl = () => (process.env.API_URL || "http://localhost:4000").replace(/\/$/, "");

/** Keep in step with apps/api/src/common/internal-key.ts, which explains it. */
const internalKey = () => process.env.INTERNAL_API_KEY
  || (process.env.VERCEL && process.env.DATABASE_URL ? createHmac("sha256", process.env.DATABASE_URL).update("kidora internal key").digest("hex") : undefined);

/** The API said no. `code` is a key of the `errors` dictionary. */
export class ApiFailure extends Error {
  constructor(public code: string, public status: number) { super(`API ${status}: ${code}`); }
}
type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: FormData | object; orderToken?: string };

/** Every read and write goes through here. The website holds no database connection of its own. */
export async function api<T>(path: string, { method = "GET", body, orderToken }: Options = {}): Promise<T> {
  const [jar, incoming] = await Promise.all([cookies(), headers()]);
  const token = jar.get(SESSION)?.value, form = body instanceof FormData;
  const h: Record<string, string> = { "x-client-ip": incoming.get("x-forwarded-for")?.split(",")[0]?.trim() || "local" };
  const key = internalKey();
  if (key) h["x-internal-key"] = key;
  if (token) h.authorization = `Bearer ${token}`;
  if (orderToken) h["x-order-token"] = orderToken;
  if (body && !form) h["content-type"] = "application/json";
  const res = await fetch(`${apiUrl()}/api${path}`, { method, headers: h, body: form ? body : body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new ApiFailure(((await res.json().catch(() => null)) as ApiError | null)?.error ?? "generic", res.status);
  return res.json() as Promise<T>;
}

/** For pages: something that isn't there is a 404 page, not a crash. */
export const page = <T,>(path: string, o?: Options) => api<T>(path, o).catch((e: unknown): never => {
  if (e instanceof ApiFailure && e.status === 404) notFound();
  throw e;
});

/** Both are asked for once per request, however many components need them. */
export const getMe = cache(async () => ((await cookies()).get(SESSION) ? (await api<{ me: Me | null }>("/auth/me")).me : null));
export const getCategories = cache(() => api<Category[]>("/categories"));

export async function requirePage(locale: string, next: string, role?: "admin") {
  const v = await getMe();
  if (!v) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}${next}`)}`);
  if (role === "admin" && v.role !== "admin") redirect(`/${locale}`);
  return v;
}
