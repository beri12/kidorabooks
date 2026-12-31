import { and, desc, eq, gt } from "drizzle-orm";
import { orders, payments } from "../db/schema.js";
import type { Db } from "../db/index.js";
import { getProviderRow, isOffered, PROVIDERS } from "../payments/registry.js";
import { AppError } from "../common/errors.js";
import { toDecimalString, type ProviderCode } from "@kidora/shared";
import { applyGatewayResult, createPayment, type Order, type Payment } from "./orders.js";

const appUrl = () => (process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")).replace(/\/$/, "");

/** Creates a fresh payment attempt and returns where to send the customer. */
export async function startGatewayPayment(db: Db, order: Order, isAdmin: boolean): Promise<string> {
  const p = PROVIDERS[order.paymentProvider as ProviderCode];
  const row = await getProviderRow(db, order.paymentProvider);
  if (order.status !== "pending_payment" || !p?.start || !row) throw new AppError("notAllowed");
  if (!isOffered(p, row, { currency: order.currency, country: "ET", isAdmin })) throw new AppError("paymentUnavailable");
  const [payment] = await createPayment(db, order, p.mode());
  try {
    const { url } = await p.start({
      reference: payment!.reference, amount: toDecimalString(order.total, order.currency), currency: order.currency,
      title: `Kidora Books ${order.code}`,
      returnUrl: `${appUrl()}/${order.locale}/orders/${order.code}?t=${order.accessToken}`,
      notifyUrl: `${appUrl()}/api/payments/${p.code}/notify`,
    });
    return url;
  } catch (e) {
    console.error(`[payments] ${p.code} start failed for ${order.code}:`, e);
    await db.update(payments).set({ status: "failed" }).where(eq(payments.id, payment!.id));
    throw new AppError("gateway");
  }
}

/** Never trusts a callback's own claim: always asks the gateway. */
export async function verifyPayment(db: Db, payment: Payment) {
  const p = PROVIDERS[payment.provider as ProviderCode];
  if (!p?.verify) return "pending" as const;
  return applyGatewayResult(db, payment, await p.verify(payment.reference));
}

export async function checkOrderPayments(db: Db, orderId: string) {
  const open = await db.select().from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.status, "pending"))).orderBy(desc(payments.createdAt)).limit(5);
  let paid = false;
  for (const p of open) paid = (await verifyPayment(db, p)) === "paid" || paid;
  return paid;
}

/** Catches payments whose callback never reached us. Run from cron, before expiry. */
export async function reconcileGatewayPayments(db: Db) {
  const open = await db.select({ payment: payments }).from(payments).innerJoin(orders, eq(orders.id, payments.orderId))
    .where(and(eq(payments.status, "pending"), eq(payments.provider, "telebirr"), gt(payments.createdAt, new Date(Date.now() - 72 * 3600_000)))).limit(100);
  let settled = 0;
  for (const { payment } of open) {
    try { if ((await verifyPayment(db, payment)) === "paid") settled++; } catch (e) { console.error("[payments] reconcile", payment.reference, e); }
  }
  return settled;
}
