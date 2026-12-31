import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { sellers, sessions, users } from "@/db/schema";
import { randomToken } from "./ids";
import { AppError } from "./errors";

const COOKIE = "kb_session";
const DAYS = 30;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function startSession(userId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + DAYS * 86400_000);
  await (await getDb()).insert(sessions).values({ tokenHash: hash(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt,
    secure: (process.env.APP_URL ?? "").startsWith("https://"),
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.tokenHash, hash(token)));
  jar.delete(COOKIE);
}

/** Deduplicated per request. */
export const getViewer = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [row] = await db.select({ id: users.id, name: users.name, phone: users.phone, role: users.role, seller: sellers })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId)).leftJoin(sellers, eq(sellers.userId, users.id))
    .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
});
export type Viewer = NonNullable<Awaited<ReturnType<typeof getViewer>>>;

// Pages redirect; actions throw. Every page AND every action must call one of these.
export async function requirePage(locale: string, next: string, role?: "admin") {
  const v = await getViewer();
  if (!v) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}${next}`)}`);
  if (role === "admin" && v.role !== "admin") redirect(`/${locale}`);
  return v;
}
export async function requireUser() {
  const v = await getViewer();
  if (!v) throw new AppError("signIn");
  return v;
}
export async function requireAdmin() {
  const v = await requireUser();
  if (v.role !== "admin") throw new AppError("notAllowed");
  return v;
}
export async function requireSeller() {
  const v = await requireUser();
  if (!v.seller || v.seller.status !== "approved") throw new AppError("sellerNotApproved");
  return { ...v, seller: v.seller };
}
