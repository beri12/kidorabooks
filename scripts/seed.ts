import { getDb } from "@/db";
import { DEMO_PASSWORD, DEMO_PHONES, seedDemo, seedReference } from "@/db/seed";

const db = await getDb();
await seedReference(db);
console.log("Reference data ready.");
if (process.argv.includes("--demo")) {
  await seedDemo(db);
  console.log(`Demo data ready. Password for every demo account: ${DEMO_PASSWORD}`, DEMO_PHONES);
}
process.exit(0);
