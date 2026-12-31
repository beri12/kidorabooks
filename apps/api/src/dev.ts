/** Entry point of `npm run dev`. */
try { process.loadEnvFile("../../.env"); } catch { /* no .env yet: run on the defaults */ }
process.env.NODE_ENV ??= "development";
await import("./main.js");
export {};
