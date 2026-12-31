import { createHmac } from "node:crypto";

/**
 * What the website shows to prove a request came from it. On Vercel both services share the project's
 * settings, so without INTERNAL_API_KEY it is derived from the database address, which is already secret.
 * Keep in step with apps/web/src/lib/api.ts.
 */
export const internalKey = () => process.env.INTERNAL_API_KEY
  || (process.env.VERCEL && process.env.DATABASE_URL ? createHmac("sha256", process.env.DATABASE_URL).update("kidora internal key").digest("hex") : undefined);
