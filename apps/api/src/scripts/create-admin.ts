// ADMIN_PASSWORD='…' npm run admin:create -- 0911234567 "Full Name"
import { getDb } from "../db/index.js";
import { users } from "../db/schema.js";
import { hashPassword } from "../domain/password.js";
import { normalizePhone } from "@kidora/shared";

const [phoneArg, name] = process.argv.slice(2);
const phone = normalizePhone(phoneArg ?? ""), password = process.env.ADMIN_PASSWORD ?? "";
if (!phone || !name || password.length < 12) {
  console.error(`Usage: ADMIN_PASSWORD='at least 12 characters' npm run admin:create -- 0911234567 "Full Name"`);
  process.exit(1);
}
const db = await getDb();
const passwordHash = await hashPassword(password);
await db.insert(users).values({ phone, name, passwordHash, role: "admin" })
  .onConflictDoUpdate({ target: users.phone, set: { role: "admin", passwordHash } });
console.log(`${phone} is an admin.`);
process.exit(0);
