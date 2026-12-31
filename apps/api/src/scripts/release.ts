/** Runs during a production deploy on Vercel: updates the tables, and fills a brand-new database once. */
import { getDb, runMigrations } from "../db/index.js";
import { currencies } from "../db/schema.js";
import { seedReference } from "../db/seed.js";

if (process.env.VERCEL_ENV !== "production") {
  console.log("Not a production deploy: the database is left alone.");
} else {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is missing. Connect a Postgres database to this Vercel project, then deploy again.");
  await runMigrations();
  const db = await getDb();
  // Only once: running it again could bring back rows an admin has removed.
  if (!(await db.select().from(currencies).limit(1)).length) await seedReference(db);
  console.log("Database is up to date.");
}
process.exit(0);
