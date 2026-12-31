/** Runs during a production deploy on Vercel: updates the tables, and fills a brand-new database once. */
import { getDb, runMigrations } from "../db/index.js";
import { currencies } from "../db/schema.js";
import { seedReference } from "../db/seed.js";

const NEEDED = {
  DATABASE_URL: "connect a Postgres database under Storage",
  INTERNAL_API_KEY: "any long random string",
  CRON_SECRET: "another long random string",
};

if (process.env.VERCEL_ENV !== "production") {
  console.log("Not a production deploy: the database is left alone.");
  process.exit(0);
}
// Without these the site would deploy and then fail for visitors, so stop here and name them all at once.
const missing = Object.entries(NEEDED).filter(([k]) => !process.env[k]);
if (missing.length) {
  console.error(`\nThis Vercel project is missing ${missing.length} setting(s):\n${missing.map(([k, how]) => `  - ${k}: ${how}`).join("\n")}\nAdd them for Production, then redeploy.\n`);
  process.exit(1);
}
if (/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL!)) {
  console.error("\nDATABASE_URL points at localhost. Vercel can't reach a database on your computer: use a hosted one.\n");
  process.exit(1);
}
await runMigrations();
const db = await getDb();
// Only once: running it again could bring back rows an admin has removed.
if (!(await db.select().from(currencies).limit(1)).length) await seedReference(db);
console.log("Database is up to date.");
process.exit(0);
