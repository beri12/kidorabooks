import path from "node:path";
import type { NextConfig } from "next";

// One .env at the top of the repository serves both apps. Real environment variables win.
try { process.loadEnvFile(path.join(import.meta.dirname, "../../.env")); } catch { /* none: use the defaults */ }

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
