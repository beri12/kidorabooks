import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import {
  listings, orderEvents, orderItems, orders, payments, sellers, shipments,
} from "../db/schema.js";
import type { Db, Executor, Tx } from "../db/index.js";
import { getProviderRow, isOffered, PROVIDERS } from "../payments/registry.js";
import type { VerifyResult } from "../payments/types.js";
import { activeCommissionRules, resolveCommissionBps } from "./commission.js";
import { loadDelivery, locationLabel } from "./delivery.js";
import { AppError } from "../common/errors.js";
import { randomCode, randomToken } from "./ids.js";
import { creditShipment } from "./ledger.js";
import { commissionAmount, findRate, quoteDelivery, toDecimalString, type ProviderCode, type ShipmentStatus } from "@kidora/shared";
import { getSettings } from "./settings.js";

export type Order = typeof orders.$inferSelect;
export type Payment = typeof payments.$inferSelect;

export type PlaceOrderInput = {
  idempotencyKey: string;
  userId: string | null;
  isAdmin: boolean;
  lines: { listingId: string; quantity: number }[];
  recipientName: string;
  recipientPhone: string; // E.164
  locationId: string;
  addressLine: string;
  landmark: string | null;
  provider: string;
  /** What the customer saw. A mismatch means a price changed under them. */
  expectedTotal: number;
  locale: string;
  currency?: string;
  country?: string;
};

const event = (tx: Executor, orderId: string, kind: string, actorId: string | null = null, note: string | null = null) =>
  tx.insert(orderEvents).values({ orderId, kind, actorId, note });

export async function placeOrder(db: Db, input: PlaceOrderInput): Promise<Order> {
  const currency = input.currency ?? "ETB";
  const country = input.country ?? "ET";
  const [existing] = await db.select().from(orders).where(eq(orders.idempotencyKey, input.idempotencyKey));
  if (existing) return existing;

  const wanted = new Map<string, number>();
  for (const l of input.lines) wanted.set(l.listingId, (wanted.get(l.listingId) ?? 0) + l.quantity);
  if (!wanted.size) throw new AppError("cartEmpty");

  return db.transaction(async (tx) => {
    // Reserve stock. Sorted ids give every transaction the same lock order.
    const lines = [];
    for (const [listingId, quantity] of [...wanted].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const [listing] = await tx.update(listings).set({ stock: sql`${listings.stock} - ${quantity}` })
        .where(and(eq(listings.id, listingId), eq(listings.status, "approved"), eq(listings.currency, currency), gte(listings.stock, quantity)))
        .returning();
      if (!listing) throw new AppError("outOfStock");
      lines.push({ listing, quantity });
    }

    const sellerRows = await tx.select().from(sellers).where(inArray(sellers.id, lines.map((l) => l.listing.sellerId)));
    const sellerById = new Map(sellerRows.map((s) => [s.id, s]));
    if (sellerRows.some((s) => s.status !== "approved")) throw new AppError("outOfStock");

    const { nodes, rates } = await loadDelivery(tx, currency, country);
    // Only leaves are deliverable: "Oromia" alone is not an address.
    if (!nodes.some((n) => n.id === input.locationId) || nodes.some((n) => n.parentId === input.locationId)) throw new AppError("locationInvalid");
    const rate = findRate(input.locationId, nodes, rates);
    if (!rate) throw new AppError("noDelivery");

    const itemsTotal = lines.reduce((n, l) => n + l.listing.price * l.quantity, 0);
    const quote = quoteDelivery(rate, itemsTotal, sellerRows.length);
    const total = itemsTotal + quote.fee;
    if (total !== input.expectedTotal) throw new AppError("priceChanged");

    const provider = PROVIDERS[input.provider as ProviderCode];
    const row = provider && (await getProviderRow(tx, provider.code));
    if (!provider || !row || !isOffered(provider, row, { currency, country, isAdmin: input.isAdmin })) throw new AppError("paymentUnavailable");
    const isCod = provider.kind === "on_delivery";
    if (isCod && !quote.codEnabled) throw new AppError("codUnavailable");

    const { unpaidExpiryHours } = await getSettings(tx);
    const [order] = await tx.insert(orders).values({
      code: `KB${randomCode(7)}`, accessToken: randomToken(), idempotencyKey: input.idempotencyKey, userId: input.userId,
      status: isCod ? "confirmed" : "pending_payment", paymentProvider: provider.code, currency,
      itemsTotal, deliveryFee: quote.fee, total,
      recipientName: input.recipientName, recipientPhone: input.recipientPhone,
      locationId: input.locationId, locationLabel: locationLabel(input.locationId, nodes),
      addressLine: input.addressLine, landmark: input.landmark,
      etaMinDays: quote.etaMinDays, etaMaxDays: quote.etaMaxDays, locale: input.locale,
      expiresAt: isCod ? null : new Date(Date.now() + unpaidExpiryHours * 3600_000),
    }).returning();

    const rules = await activeCommissionRules(tx);
    for (const seller of sellerRows) {
      const items = lines.filter((l) => l.listing.sellerId === seller.id).map(({ listing, quantity }) => {
        const bps = resolveCommissionBps(rules, { sellerId: seller.id, sellerType: sellerById.get(seller.id)!.type, categoryId: listing.categoryId });
        return {
          listingId: listing.id, title: listing.title, quantity, unitPrice: listing.price,
          commissionBps: bps, commission: commissionAmount(listing.price * quantity, bps),
        };
      });
      const [shipment] = await tx.insert(shipments).values({
        orderId: order!.id, sellerId: seller.id,
        itemsTotal: items.reduce((n, i) => n + i.unitPrice * i.quantity, 0),
        commissionTotal: items.reduce((n, i) => n + i.commission, 0),
      }).returning();
      await tx.insert(orderItems).values(items.map((i) => ({ ...i, shipmentId: shipment!.id })));
    }
    // Redirect providers get a payment row per attempt, when the customer actually leaves to pay.
    if (provider.kind !== "redirect") await createPayment(tx, order!, "live");
    await event(tx, order!.id, "placed", input.userId);
    return order!;
  });
}

export const createPayment = (tx: Executor, order: Order, mode: "live" | "sandbox") =>
  tx.insert(payments).values({
    orderId: order.id, provider: order.paymentProvider, mode, reference: `${order.code}${randomCode(4)}`,
    amount: order.total, currency: order.currency,
  }).returning();

async function lockOrder(tx: Tx, orderId: string): Promise<Order> {
  const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
  if (!o) throw new AppError("notFound");
  return o;
}

/**
 * The only place a prepaid payment becomes "succeeded". Safe to call repeatedly:
 * callback, return page and admin can all race here.
 */
export async function settlePayment(db: Db, paymentId: string, providerRef: string, actorId: string | null = null) {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (!p) throw new AppError("notFound");
    const order = await lockOrder(tx, p.orderId);
    const [fresh] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (fresh!.status === "succeeded") return;

    const [dup] = await tx.select({ id: payments.id }).from(payments)
      .where(and(eq(payments.provider, p.provider), eq(payments.providerRef, providerRef), eq(payments.status, "succeeded")));
    if (dup) throw new AppError("referenceUsed");

    await tx.update(payments).set({ status: "succeeded", providerRef, settledAt: new Date() }).where(eq(payments.id, paymentId));
    if (order.status === "cancelled" || order.paymentState === "paid") {
      // Money arrived for an order that no longer needs it.
      if (order.status === "cancelled") await tx.update(orders).set({ paymentState: "refund_due" }).where(eq(orders.id, order.id));
      await event(tx, order.id, "paid_refund_due", actorId, providerRef);
      return;
    }
    await tx.update(orders).set({ status: "confirmed", paymentState: "paid", expiresAt: null }).where(eq(orders.id, order.id));
    await event(tx, order.id, "paid", actorId);
  });
}

/** Checks amount and currency before settling. Used for every gateway result. */
export async function applyGatewayResult(db: Db, p: Payment, r: VerifyResult): Promise<"paid" | "pending" | "failed" | "mismatch"> {
  if (r.state !== "paid") return r.state;
  if (r.currency !== p.currency || Number(r.amount).toFixed(2) !== Number(toDecimalString(p.amount, p.currency)).toFixed(2)) {
    await event(db, p.orderId, "payment_mismatch", null, `${r.amount} ${r.currency}`);
    return "mismatch";
  }
  await settlePayment(db, p.id, r.providerRef);
  return "paid";
}

export async function submitBankReference(db: Db, orderId: string, reference: string, receiptFileId: string | null) {
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status !== "pending_payment" || order.paymentProvider !== "bank_transfer") throw new AppError("notAllowed");
    await tx.update(payments).set({ status: "in_review", providerRef: reference, receiptFileId })
      .where(and(eq(payments.orderId, orderId), inArray(payments.status, ["pending", "in_review"])));
    await tx.update(orders).set({ paymentState: "in_review" }).where(eq(orders.id, orderId));
    await event(tx, orderId, "transfer_submitted", null, reference);
  });
}

export async function rejectBankTransfer(db: Db, paymentId: string, actorId: string, note: string) {
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId));
    if (!p) throw new AppError("notFound");
    const order = await lockOrder(tx, p.orderId);
    if (order.paymentState !== "in_review") throw new AppError("notAllowed");
    const { unpaidExpiryHours } = await getSettings(tx);
    await tx.update(payments).set({ status: "failed" }).where(eq(payments.id, paymentId));
    await createPayment(tx, order, "live");
    await tx.update(orders).set({ paymentState: "unpaid", expiresAt: new Date(Date.now() + unpaidExpiryHours * 3600_000) }).where(eq(orders.id, order.id));
    await event(tx, order.id, "transfer_rejected", actorId, note);
  });
}

const NEXT: Record<ShipmentStatus, ShipmentStatus | null> = {
  pending: "confirmed", confirmed: "shipped", shipped: "delivered", delivered: null, cancelled: null,
};

/**
 * Sellers accept and ship. Only the platform or the buyer can say "delivered",
 * because that is what credits the seller.
 */
export async function advanceShipment(
  db: Db, shipmentId: string, to: ShipmentStatus,
  actor: { userId: string | null; as: "seller" | "admin" | "buyer"; sellerId?: string },
) {
  await db.transaction(async (tx) => {
    const [s0] = await tx.select().from(shipments).where(eq(shipments.id, shipmentId));
    if (!s0 || (actor.as === "seller" && s0.sellerId !== actor.sellerId)) throw new AppError("notFound");
    const order = await lockOrder(tx, s0.orderId);
    const all = await tx.select().from(shipments).where(eq(shipments.orderId, order.id));
    const s = all.find((x) => x.id === shipmentId)!;
    if (order.status !== "confirmed" || NEXT[s.status] !== to) throw new AppError("notAllowed");
    const isCod = order.paymentProvider === "cod";
    if (to === "delivered" ? actor.as === "seller" : actor.as === "buyer") throw new AppError("notAllowed");
    // Cash is collected by the courier, so only the platform can close a COD parcel.
    if (to === "delivered" && isCod && actor.as !== "admin") throw new AppError("notAllowed");

    await tx.update(shipments).set({ status: to, updatedAt: new Date() }).where(eq(shipments.id, shipmentId));
    await event(tx, order.id, `parcel_${to}`, actor.userId);
    if (to !== "delivered") return;

    const { payoutHoldDays } = await getSettings(tx);
    await creditShipment(tx, s, order.currency, new Date(Date.now() + payoutHoldDays * 86400_000));
    if (all.every((x) => x.id === shipmentId || x.status === "delivered")) {
      if (isCod) {
        await tx.update(payments).set({ status: "succeeded", providerRef: `COD-${order.code}`, settledAt: new Date() }).where(eq(payments.orderId, order.id));
      }
      await tx.update(orders).set({ status: "completed", paymentState: "paid" }).where(eq(orders.id, order.id));
      await event(tx, order.id, "completed", actor.userId);
    }
  });
}

async function cancelInTx(tx: Tx, order: Order, actorId: string | null, reason: string, returned = false) {
  const parcels = await tx.select().from(shipments).where(eq(shipments.orderId, order.id));
  if (order.status === "cancelled" || order.status === "completed") throw new AppError("notAllowed");
  if (parcels.some((p) => p.status === "delivered" || (p.status === "shipped" && !returned))) throw new AppError("alreadyShipped");
  const items = await tx.select().from(orderItems).where(inArray(orderItems.shipmentId, parcels.map((p) => p.id)));
  for (const i of items.sort((a, b) => (a.listingId < b.listingId ? -1 : 1))) {
    await tx.update(listings).set({ stock: sql`${listings.stock} + ${i.quantity}` }).where(eq(listings.id, i.listingId));
  }
  await tx.update(shipments).set({ status: "cancelled", updatedAt: new Date() }).where(eq(shipments.orderId, order.id));
  await tx.update(orders).set({ status: "cancelled", expiresAt: null, paymentState: order.paymentState === "paid" ? "refund_due" : order.paymentState })
    .where(eq(orders.id, order.id));
  await event(tx, order.id, "cancelled", actorId, reason);
}

/** `returned`: staff only. The courier brought back parcels that were refused at the door. */
export async function cancelOrder(db: Db, orderId: string, actorId: string | null, reason: string, returned = false) {
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    // A transfer that staff are still checking may be real money.
    if (order.paymentState === "in_review") throw new AppError("inReview");
    await cancelInTx(tx, order, actorId, reason, returned);
  });
}

export async function markRefunded(db: Db, orderId: string, actorId: string, reference: string) {
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.paymentState !== "refund_due") throw new AppError("notAllowed");
    await tx.update(orders).set({ paymentState: "refunded" }).where(eq(orders.id, orderId));
    await event(tx, orderId, "refunded", actorId, reference);
  });
}

/** Releases stock held by prepaid orders nobody paid for. Run from cron. */
export async function expireUnpaidOrders(db: Db): Promise<number> {
  const due = await db.select({ id: orders.id }).from(orders)
    .where(and(eq(orders.status, "pending_payment"), eq(orders.paymentState, "unpaid"), lt(orders.expiresAt, new Date()))).limit(200);
  let n = 0;
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      const o = await lockOrder(tx, id);
      if (o.status !== "pending_payment" || o.paymentState !== "unpaid") return;
      await cancelInTx(tx, o, null, "expired");
      n++;
    });
  }
  return n;
}
