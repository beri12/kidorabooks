import { createHash } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import type { SessionGrant } from "@kidora/shared";
import { sellers, sessions, users } from "../db/schema.js";
import type { Db } from "../db/index.js";
import { randomToken } from "../domain/ids.js";

const DAYS = 30;
/** The database holds only the hash, so a leaked backup can't be used to sign in. */
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function startSession(db: Db, userId: string): Promise<SessionGrant> {
  const token = randomToken(), expiresAt = new Date(Date.now() + DAYS * 86400_000);
  await db.insert(sessions).values({ tokenHash: hash(token), userId, expiresAt });
  return { token, expiresAt: expiresAt.toISOString() };
}
export const endSession = (db: Db, token: string) => db.delete(sessions).where(eq(sessions.tokenHash, hash(token)));
export const purgeSessions = (db: Db) => db.delete(sessions).where(lt(sessions.expiresAt, new Date()));

export async function findViewer(db: Db, token: string) {
  const [row] = await db.select({ id: users.id, name: users.name, phone: users.phone, role: users.role, seller: sellers })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId)).leftJoin(sellers, eq(sellers.userId, users.id))
    .where(and(eq(sessions.tokenHash, hash(token)), gt(sessions.expiresAt, new Date())));
  return row ?? null;
}
export type Viewer = NonNullable<Awaited<ReturnType<typeof findViewer>>>;
