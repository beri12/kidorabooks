/** Entry point of `npm run dev`. */
// The first file to set a name wins. `neon env pull` writes .env.local when there is no .env.
try { process.loadEnvFile("../../.env.local"); } catch { /* optional */ }
try { process.loadEnvFile("../../.env"); } catch { /* no .env yet: run on the defaults */ }
process.env.NODE_ENV ??= "development";
await import("./main.js");
export {};
