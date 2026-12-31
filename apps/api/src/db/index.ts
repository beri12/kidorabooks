import path from "node:path";
import fs from "node:fs";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema.js";
import { directUrl } from "./url.js";

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Anything that can run queries. Inside a transaction always pass `tx`, never the pool. */
export type Executor = Db | Tx;

const migrationsFolder = path.join(import.meta.dirname, "../../drizzle");

/** `dataDir` undefined = in-memory (tests). */
export async function createEmbeddedDb(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  if (dataDir) fs.mkdirSync(dataDir, { recursive: true });
  const db = drizzle(new PGlite(dataDir), { schema });
  await migrate(db, { migrationsFolder });
  // Both drivers share drizzle's Postgres query builder; only the result envelope of raw execute differs.
  return db as unknown as Db;
}

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: url, max: 10 });
    // Hosted databases drop idle connections (Neon sleeps after 5 minutes). Unhandled, that would stop the API.
    pool.on("error", (e) => console.warn("Idle database connection closed:", e.message));
    if (process.env.VERCEL) {
      const { attachDatabasePool } = await import("@vercel/functions");
      attachDatabasePool(pool); // closes idle connections before Vercel pauses the function
    }
    return drizzle(pool, { schema });
  }
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_EMBEDDED_DB !== "1") {
    throw new Error("DATABASE_URL is required in production");
  }
  console.warn("DATABASE_URL is not set: using the embedded development Postgres in apps/api/.data");
  return createEmbeddedDb(path.join(import.meta.dirname, "../../.data/pg"));
}

let current: Promise<Db> | undefined;
/** One connection pool per process. */
export function getDb(): Promise<Db> {
  current ??= connect().catch((e) => {
    current = undefined;
    throw e;
  });
  return current;
}

export async function runMigrations() {
  const url = process.env.DATABASE_URL;
  if (!url) return void (await getDb());
  const { Pool } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const pool = new Pool({ connectionString: directUrl(url) });
  await migrate(drizzle(pool), { migrationsFolder });
  await pool.end();
}
