import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { purgeSessions } from "./auth/sessions.js";
import { DB } from "./common/db.module.js";
import type { Db } from "./db/index.js";
import { reconcileGatewayPayments } from "./domain/gateway.js";
import { expireUnpaidOrders } from "./domain/orders.js";

/** Safe to run on several API instances at once: each change locks its order first. */
@Injectable()
export class Jobs {
  private log = new Logger("Jobs");
  constructor(@Inject(DB) private db: Db) {}

  /** Payments first, so money that did arrive saves its order from expiring. */
  @Cron("*/10 * * * *", { waitForCompletion: true })
  async releaseUnpaid() {
    try {
      const settled = await reconcileGatewayPayments(this.db), expired = await expireUnpaidOrders(this.db);
      if (settled || expired) this.log.log(`${settled} payments settled, ${expired} unpaid orders released`);
    } catch (e) { this.log.error(e); }
  }

  @Cron("17 3 * * *")
  async purge() { await purgeSessions(this.db).catch((e: unknown) => this.log.error(e)); }
}
