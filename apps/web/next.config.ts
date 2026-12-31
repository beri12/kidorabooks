import path from "node:path";
import type { NextConfig } from "next";

// The env files at the top of the repository serve both apps. Real environment variables win, then .env.local.
for (const file of [".env.local", ".env"]) {
  try { process.loadEnvFile(path.join(import.meta.dirname, "../..", file)); } catch { /* none: use the defaults */ }
}

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};
export default config;
