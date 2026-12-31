import { getDb } from "../db/index.js";
import { DEMO_PASSWORD, DEMO_PHONES, seedDemo, seedDemoActivity, seedReference } from "../db/seed.js";
import { isLocalDatabase } from "../db/url.js";

const demo = process.argv.includes("--demo");
if (demo && !isLocalDatabase(process.env.DATABASE_URL)) {
  console.error("\nDATABASE_URL is a hosted database. The demo shop is not loaded there: its admin password is public.\nUse `npm run db:seed` for the basic data, then `npm run admin:create`.\n");
  process.exit(1);
}
const db = await getDb();
await seedReference(db);
console.log("Reference data ready.");
if (demo) {
  await seedDemo(db);
  await seedDemoActivity(db);
  console.log(`Demo data ready. Password for every demo account: ${DEMO_PASSWORD}`, DEMO_PHONES);
}
process.exit(0);
