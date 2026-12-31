import type { NestExpressApplication } from "@nestjs/platform-express";

/** Shared by the real server and the tests. Create the app with `rawBody: true`. */
export function setup(app: NestExpressApplication) {
  app.setGlobalPrefix("api");
  app.disable("x-powered-by");
  app.useBodyParser("json", { limit: "100kb", type: ["application/json", "text/plain"] }); // some gateways post JSON as text
  app.enableShutdownHooks();
  return app;
}
