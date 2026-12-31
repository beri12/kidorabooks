import { Body, Controller, Get, HttpCode, Inject, Logger, Param, Post, UploadedFile } from "@nestjs/common";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { CheckoutData, OrderData, OrderSummary, PlacedOrder, ProviderCode } from "@kidora/shared";
import { phone } from "../auth/auth.controller.js";
import type { Viewer as V } from "../auth/sessions.js";
import { DB } from "../common/db.module.js";
import { AppError } from "../common/errors.js";
import { Access, ClientIp, ImageUpload, OrderToken, text, Valid, Viewer, type Out, type Upload } from "../common/http.js";
import type { Db } from "../db/index.js";
import { listings, orderEvents, orderItems, orders, payments, sellers, shipments } from "../db/schema.js";
import { saveImage } from "../domain/files.js";
import { checkOrderPayments, startGatewayPayment } from "../domain/gateway.js";
import { advanceShipment, cancelOrder, placeOrder, submitBankReference, type Order } from "../domain/orders.js";
import { rateLimit } from "../domain/rate-limit.js";
import { getProviderRow, listOffers } from "../payments/registry.js";

const Place = z.object({
  idempotencyKey: z.uuid(),
  lines: z.array(z.object({ listingId: z.uuid(), quantity: z.number().int().min(1).max(50) })).min(1, "cartEmpty").max(50),
  recipientName: z.string().trim().min(2, "name").max(80, "name"),
  phone,
  locationId: z.uuid("locationInvalid"),
  addressLine: z.string().trim().min(3, "address").max(200, "address"),
  landmark: z.string().trim().max(200),
  provider: z.string().max(30),
  expectedTotal: z.number().int().nonnegative(),
  locale: z.enum(["am", "en"]),
});
const Track = z.object({ code: text(20).transform((s) => s.toUpperCase()), phone });
const Transfer = z.object({ reference: z.string("reference").transform((s) => s.toUpperCase().replace(/\s+/g, "")).refine((s) => /^[A-Z0-9/-]{6,60}$/.test(s), "reference") });
const Received = z.object({ shipmentId: z.uuid("notFound") });

export const summary = (o: Order): Out<OrderSummary> => ({ id: o.id, code: o.code, status: o.status, total: o.total, currency: o.currency, createdAt: o.createdAt });

@Controller()
export class OrdersController {
  private log = new Logger("Payments");
  constructor(@Inject(DB) private db: Db) {}

  /** The holder of the order link, its owner, or an admin. Everyone else hears that it doesn't exist. */
  private async open(code: string, token: string, v: V | null) {
    const [order] = await this.db.select().from(orders).where(eq(orders.code, code.toUpperCase()));
    const isAdmin = v?.role === "admin";
    if (!order || !(order.accessToken === token || (v && order.userId === v.id) || isAdmin)) throw new AppError("notFound");
    return { order, userId: v?.id ?? null, isAdmin };
  }

  @Get("checkout")
  async checkout(@Viewer() v: V | null): Promise<CheckoutData> {
    const [offers, [last]] = await Promise.all([
      listOffers(this.db, { currency: "ETB", country: "ET", isAdmin: v?.role === "admin" }),
      v ? this.db.select().from(orders).where(eq(orders.userId, v.id)).orderBy(desc(orders.createdAt)).limit(1) : [],
    ]);
    return { offers, last: last ? { locationId: last.locationId, addressLine: last.addressLine, landmark: last.landmark } : null };
  }

  @Post("orders")
  async place(@Body(new Valid(Place)) { phone: recipientPhone, ...b }: z.output<typeof Place>, @Viewer() v: V | null, @ClientIp() ip: string): Promise<PlacedOrder> {
    await rateLimit(this.db, `order-ip:${ip}`, 30, 3600);
    await rateLimit(this.db, `order-phone:${recipientPhone}`, 10, 3600);
    const isAdmin = v?.role === "admin";
    const order = await placeOrder(this.db, { ...b, recipientPhone, landmark: b.landmark || null, userId: v?.id ?? null, isAdmin });
    const placed = { code: order.code, token: order.accessToken, payUrl: null, gatewayDown: false };
    if (order.paymentProvider !== "telebirr") return placed;
    // The order is already saved: if the gateway is down, the order page offers another try.
    return startGatewayPayment(this.db, order, isAdmin).then((payUrl) => ({ ...placed, payUrl }), () => ({ ...placed, gatewayDown: true }));
  }

  @Get("orders") @Access("user")
  async mine(@Viewer() v: V): Promise<Out<OrderSummary[]>> {
    return (await this.db.select().from(orders).where(eq(orders.userId, v.id)).orderBy(desc(orders.createdAt)).limit(50)).map(summary);
  }

  @Post("orders/track") @HttpCode(200)
  async track(@Body(new Valid(Track)) b: z.output<typeof Track>, @ClientIp() ip: string) {
    await rateLimit(this.db, `track-ip:${ip}`, 15, 900);
    const [o] = await this.db.select().from(orders).where(and(eq(orders.code, b.code), eq(orders.recipientPhone, b.phone)));
    if (!o) throw new AppError("orderNotFound");
    return { code: o.code, token: o.accessToken };
  }

  @Get("orders/:code")
  async one(@Param("code") code: string, @OrderToken() token: string, @Viewer() v: V | null): Promise<Out<OrderData>> {
    const { order: o } = await this.open(code, token, v), db = this.db;
    const [parcels, events, attempts, bank] = await Promise.all([
      db.select({ s: shipments, seller: sellers.name }).from(shipments).innerJoin(sellers, eq(sellers.id, shipments.sellerId)).where(eq(shipments.orderId, o.id)),
      db.select().from(orderEvents).where(eq(orderEvents.orderId, o.id)).orderBy(asc(orderEvents.createdAt)),
      db.select({ id: payments.id }).from(payments).where(eq(payments.orderId, o.id)),
      o.paymentProvider === "bank_transfer" ? getProviderRow(db, "bank_transfer") : null,
    ]);
    const items = await db.select({ i: orderItems, slug: listings.slug }).from(orderItems).innerJoin(listings, eq(listings.id, orderItems.listingId)).where(inArray(orderItems.shipmentId, parcels.map((p) => p.s.id)));
    return {
      ...summary(o), token: o.accessToken, paymentState: o.paymentState, paymentProvider: o.paymentProvider as ProviderCode, itemsTotal: o.itemsTotal, deliveryFee: o.deliveryFee,
      recipientName: o.recipientName, recipientPhone: o.recipientPhone, locationLabel: o.locationLabel, addressLine: o.addressLine, landmark: o.landmark,
      etaMinDays: o.etaMinDays, etaMaxDays: o.etaMaxDays, expiresAt: o.expiresAt, attempts: attempts.length, accounts: bank?.config.bankAccounts ?? [],
      canCancel: (o.status === "pending_payment" || o.status === "confirmed") && o.paymentState !== "in_review" && parcels.every((p) => p.s.status === "pending" || p.s.status === "confirmed"),
      parcels: parcels.map(({ s, seller }) => ({
        id: s.id, status: s.status, seller,
        items: items.filter(({ i }) => i.shipmentId === s.id).map(({ i, slug }) => ({ id: i.id, title: i.title, quantity: i.quantity, unitPrice: i.unitPrice, slug })),
      })),
      events: events.map((e) => ({ id: e.id, kind: e.kind, note: e.kind === "transfer_rejected" ? e.note : null, createdAt: e.createdAt })),
    };
  }

  @Post("orders/:code/transfer") @HttpCode(200) @ImageUpload("receipt")
  async transfer(@Param("code") code: string, @OrderToken() token: string, @Viewer() v: V | null, @Body(new Valid(Transfer)) b: z.output<typeof Transfer>, @UploadedFile() receipt: Upload) {
    const { order, userId } = await this.open(code, token, v);
    await rateLimit(this.db, `transfer:${order.id}`, 10, 3600);
    await submitBankReference(this.db, order.id, b.reference, await saveImage(this.db, receipt, "admin", userId));
    return { ok: true };
  }

  @Post("orders/:code/cancel") @HttpCode(200)
  async cancel(@Param("code") code: string, @OrderToken() token: string, @Viewer() v: V | null) {
    const { order, userId } = await this.open(code, token, v);
    await cancelOrder(this.db, order.id, userId, "customer");
    return { ok: true };
  }

  @Post("orders/:code/received") @HttpCode(200)
  async received(@Param("code") code: string, @OrderToken() token: string, @Viewer() v: V | null, @Body(new Valid(Received)) b: z.output<typeof Received>) {
    const { order, userId } = await this.open(code, token, v);
    const [s] = await this.db.select().from(shipments).where(and(eq(shipments.id, b.shipmentId), eq(shipments.orderId, order.id)));
    if (!s) throw new AppError("notFound");
    await advanceShipment(this.db, s.id, "delivered", { userId, as: "buyer" });
    return { ok: true };
  }

  @Post("orders/:code/pay") @HttpCode(200)
  async pay(@Param("code") code: string, @OrderToken() token: string, @Viewer() v: V | null) {
    const { order, isAdmin } = await this.open(code, token, v);
    await rateLimit(this.db, `pay:${order.id}`, 10, 3600);
    return { payUrl: await startGatewayPayment(this.db, order, isAdmin) };
  }

  @Post("orders/:code/check") @HttpCode(200)
  async check(@Param("code") code: string, @OrderToken() token: string, @Viewer() v: V | null) {
    const { order } = await this.open(code, token, v);
    await rateLimit(this.db, `check:${order.id}`, 20, 600);
    const paid = await checkOrderPayments(this.db, order.id).catch((e: unknown) => { this.log.error(e); throw new AppError("gateway"); });
    if (!paid) throw new AppError("stillPending");
    return { ok: true };
  }
}
