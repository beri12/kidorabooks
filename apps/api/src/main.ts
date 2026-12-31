import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { internalKey } from "./common/internal-key.js";
import { setup } from "./setup.js";

// Strict unless started through dev.ts: test payments and guessed addresses are only for development.
process.env.NODE_ENV ??= "production";
if (process.env.NODE_ENV === "production" && !internalKey()) {
  // Without it every visitor would share one rate limit.
  throw new Error("INTERNAL_API_KEY is required in production. Set the same value for the API and the website.");
}
const app = setup(await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true }));
const port = Number(process.env.API_PORT || (process.env.VERCEL && process.env.PORT) || 4000);
await app.listen(port);
new Logger("Api").log(`Listening on http://localhost:${port}/api`);
