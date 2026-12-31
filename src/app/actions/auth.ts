"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/config";
import { attempt, clientIp, str, type ActionResult } from "@/lib/action";
import { endSession, startSession } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { hashPassword, verifyPassword } from "@/lib/password";
import { normalizePhone } from "@/lib/phone";
import { rateLimit } from "@/lib/rate-limit";

const locale = (f: FormData) => { const l = str(f, "locale"); return isLocale(l) ? l : DEFAULT_LOCALE; };
/** Same-site paths only, so ?next= can't send people elsewhere. */
const nextPath = (f: FormData) => { const n = str(f, "next", 500); return /^\/(am|en)(\/[^\\]*)?$/.test(n) && !n.includes("//") ? n : `/${locale(f)}/account`; };

export async function login(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const phone = normalizePhone(str(f, "phone"));
    if (!phone) throw new AppError("phone");
    const db = await getDb();
    await rateLimit(db, `login:${phone}`, 8, 900);
    await rateLimit(db, `login-ip:${await clientIp()}`, 40, 900);
    const [u] = await db.select().from(users).where(eq(users.phone, phone));
    const ok = await verifyPassword(String(f.get("password") ?? ""), u?.passwordHash ?? "00:" + "00".repeat(64));
    if (!u || !ok) throw new AppError("credentials");
    await startSession(u.id);
    redirect(nextPath(f));
  });
}

export async function register(_: ActionResult, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const name = str(f, "name", 80);
    const phone = normalizePhone(str(f, "phone"));
    const password = String(f.get("password") ?? "");
    if (name.length < 2) throw new AppError("name");
    if (!phone) throw new AppError("phone");
    if (password.length < 8 || password.length > 200) throw new AppError("password");
    const db = await getDb();
    await rateLimit(db, `register-ip:${await clientIp()}`, 20, 3600);
    const [u] = await db.insert(users).values({ name, phone, passwordHash: await hashPassword(password), locale: locale(f) })
      .onConflictDoNothing({ target: users.phone }).returning();
    if (!u) throw new AppError("phoneTaken");
    await startSession(u.id);
    redirect(nextPath(f));
  });
}

export async function logout(f: FormData) {
  await endSession();
  redirect(`/${locale(f)}`);
}
