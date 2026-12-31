import { runMigrations } from "@/db";
await runMigrations();
console.log("Migrations applied.");
process.exit(0);
