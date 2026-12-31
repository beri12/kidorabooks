import { Controller, Headers, HttpCode, Inject, Injectable, Logger, Post } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { timingSafeEqual } from "node:crypto";
import { purgeSessions } from "./auth/sessions.js";
import { DB } from "./common/db.module.js";
import { AppError } from "./common/errors.js";
import type { Db } from "./db/index.js";
import { reconcileGatewayPayments } from "./domain/gateway.js";
import { rateLimit } from "./domain/rate-limit.js";
import { expireUnpaidOrders } from "./domain/orders.js";

/** Vercel stops the process between requests, so its scheduler calls JobsController instead. */
const disabled = !!process.env.VERCEL;

/** Safe to run on several API instances at once: each change locks its order first. */
@Injectable()
export class Jobs {
  private log = new Logger("Jobs");
  constructor(@Inject(DB) private db: Db) {}

  /** Payments first, so money that did arrive saves its order from expiring. */
  @Cron("*/10 * * * *", { waitForCompletion: true, disabled })
  async releaseUnpaid() {
    try {
      const settled = await reconcileGatewayPayments(this.db), expired = await expireUnpaidOrders(this.db);
      if (settled || expired) this.log.log(`${settled} payments settled, ${expired} unpaid orders released`);
    } catch (e) { this.log.error(e); }
  }

  @Cron("17 3 * * *", { disabled })
  async purge() { await purgeSessions(this.db).catch((e: unknown) => this.log.error(e)); }
}

/**
 * For hosts without a process that keeps running. With CRON_SECRET set, only its holder may call this.
 * Without it, it is open on Vercel and closed elsewhere: the work only releases orders that are already
 * overdue, takes no input, and runs at most once in 10 minutes however often it is called.
 */
@Controller("jobs")
export class JobsController {
  constructor(@Inject(Jobs) private jobs: Jobs, @Inject(DB) private db: Db) {}

  @Post("run") @HttpCode(200)
  async run(@Headers("authorization") sent = "") {
    const secret = process.env.CRON_SECRET;
    if (secret) {
      const a = Buffer.from(sent), b = Buffer.from(`Bearer ${secret}`);
      if (a.length !== b.length || !timingSafeEqual(a, b)) throw new AppError("notFound");
    } else {
      if (!process.env.VERCEL) throw new AppError("notFound");
      await rateLimit(this.db, "jobs", 1, 600);
    }
    await this.jobs.releaseUnpaid();
    await this.jobs.purge();
    return { ok: true };
  }
}
