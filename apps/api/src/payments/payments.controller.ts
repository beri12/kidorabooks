import { Controller, Inject, Logger, Param, Post, Req, Res, type RawBodyRequest } from "@nestjs/common";
import { eq } from "drizzle-orm";
import type { Request, Response } from "express";
import type { ProviderCode } from "@kidora/shared";
import { DB } from "../common/db.module.js";
import type { Db } from "../db/index.js";
import { paymentEvents, payments } from "../db/schema.js";
import { verifyPayment } from "../domain/gateway.js";
import { PROVIDERS } from "./registry.js";

@Controller("payments")
export class PaymentsController {
  private log = new Logger("Payments");
  constructor(@Inject(DB) private db: Db) {}

  /** The gateway's callback. The signature covers the exact bytes, so it is checked against the raw body. */
  @Post(":provider/notify")
  async notify(@Param("provider") provider: string, @Req() req: RawBodyRequest<Request>, @Res() res: Response) {
    const reply = (status: number) => void res.status(status).json({ success: status === 200 });
    const p = PROVIDERS[provider as ProviderCode];
    if (!p?.parseCallback || !p.verify) return reply(404);
    const raw = req.rawBody?.toString("utf8") ?? "";
    if (raw.length > 20_000) return reply(413);
    let parsed: { reference: string } | null;
    try { parsed = p.parseCallback(raw); } catch { return reply(503); }
    if (!parsed) {
      this.log.warn(`Rejected an unsigned or invalid ${p.code} callback`);
      return reply(401);
    }
    await this.db.insert(paymentEvents).values({ provider, reference: parsed.reference, payload: JSON.parse(raw) });
    const [payment] = await this.db.select().from(payments).where(eq(payments.reference, parsed.reference));
    if (!payment || payment.provider !== provider) return reply(404);
    try {
      await verifyPayment(this.db, payment);
      return reply(200);
    } catch (e) {
      this.log.error(`Callback verification failed: ${e}`);
      return reply(500); // asks the gateway to retry
    }
  }
}
