import { getDb } from "../db/index.js";
import { DEMO_PASSWORD, DEMO_PHONES, seedDemo, seedDemoActivity, seedReference } from "../db/seed.js";

const db = await getDb();
await seedReference(db);
console.log("Reference data ready.");
if (process.argv.includes("--demo")) {
  await seedDemo(db);
  await seedDemoActivity(db);
  console.log(`Demo data ready. Password for every demo account: ${DEMO_PASSWORD}`, DEMO_PHONES);
}
process.exit(0);
