import { and, eq, sql } from "drizzle-orm";
import { ledgerEntries, payouts, sellers, shipments } from "../db/schema.js";
import type { Db, Executor, Tx } from "../db/index.js";
import { AppError } from "../common/errors.js";
import { getSettings } from "./settings.js";

export async function creditShipment(tx: Executor, s: typeof shipments.$inferSelect, currency: string, availableAt: Date) {
  await tx.insert(ledgerEntries).values([
    { sellerId: s.sellerId, kind: "sale", amount: s.itemsTotal, currency, shipmentId: s.id, availableAt },
    { sellerId: s.sellerId, kind: "commission", amount: -s.commissionTotal, currency, shipmentId: s.id, availableAt },
  ]);
}

export async function getBalance(db: Executor, sellerId: string, currency = "ETB") {
  const [r] = await db.select({
    available: sql<string>`coalesce(sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.availableAt} <= now()), 0)`,
    pending: sql<string>`coalesce(sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.availableAt} > now()), 0)`,
    earned: sql<string>`coalesce(sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.kind} in ('sale','commission')), 0)`,
  }).from(ledgerEntries).where(and(eq(ledgerEntries.sellerId, sellerId), eq(ledgerEntries.currency, currency)));
  return { available: Number(r!.available), pending: Number(r!.pending), earned: Number(r!.earned) };
}

export async function requestPayout(db: Db, sellerId: string, amount: number, currency = "ETB") {
  await db.transaction(async (tx) => {
    // Locking the seller row serialises concurrent requests against the same balance.
    const [seller] = await tx.select().from(sellers).where(eq(sellers.id, sellerId)).for("update");
    if (!seller || seller.status !== "approved") throw new AppError("notAllowed");
    const { minPayout } = await getSettings(tx);
    if (amount < minPayout) throw new AppError("payoutTooSmall");
    if (amount > (await getBalance(tx, sellerId, currency)).available) throw new AppError("payoutTooLarge");
    const [p] = await tx.insert(payouts).values({ sellerId, amount, currency, account: seller.payoutAccount }).returning();
    await tx.insert(ledgerEntries).values({ sellerId, kind: "payout", amount: -amount, currency, payoutId: p!.id });
  });
}

async function lockPayout(tx: Tx, id: string) {
  const [p] = await tx.select().from(payouts).where(eq(payouts.id, id)).for("update");
  if (!p) throw new AppError("notFound");
  return p;
}

export async function decidePayout(db: Db, id: string, action: "approve" | "pay" | "reject", text: string) {
  await db.transaction(async (tx) => {
    const p = await lockPayout(tx, id);
    if (action === "approve") {
      if (p.status !== "requested") throw new AppError("notAllowed");
      await tx.update(payouts).set({ status: "approved" }).where(eq(payouts.id, id));
    } else if (action === "pay") {
      if (p.status !== "approved") throw new AppError("notAllowed");
      if (!text) throw new AppError("referenceRequired");
      await tx.update(payouts).set({ status: "paid", reference: text, settledAt: new Date() }).where(eq(payouts.id, id));
    } else {
      if (p.status !== "requested" && p.status !== "approved") throw new AppError("notAllowed");
      await tx.update(payouts).set({ status: "rejected", note: text || null, settledAt: new Date() }).where(eq(payouts.id, id));
      await tx.insert(ledgerEntries).values({ sellerId: p.sellerId, kind: "payout_reversal", amount: p.amount, currency: p.currency, payoutId: id });
    }
  });
}
