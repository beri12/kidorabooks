import { runMigrations } from "../db/index.js";
await runMigrations();
console.log("Migrations applied.");
process.exit(0);
