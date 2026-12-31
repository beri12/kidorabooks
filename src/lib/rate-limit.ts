import { sql } from "drizzle-orm";
import { rateLimits } from "@/db/schema";
import type { Executor } from "@/db";
import { AppError } from "./errors";

/** Fixed window, stored in Postgres so it holds across server instances. */
export async function rateLimit(db: Executor, key: string, max: number, windowSeconds: number) {
  const reset = sql`now() + make_interval(secs => ${windowSeconds})`;
  const [row] = await db.insert(rateLimits).values({ key, count: 1, resetAt: reset })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} < now() then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} < now() then ${reset} else ${rateLimits.resetAt} end`,
      },
    }).returning();
  if (row!.count > max) throw new AppError("rateLimited");
}
