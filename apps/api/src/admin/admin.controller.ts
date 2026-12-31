import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Put } from "@nestjs/common";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import {
  parseMoney, SELLER_TYPES, type AdminCommissions, type AdminListing, type AdminOrder, type AdminOverview, type AdminPayout, type AdminProvider, type AdminSeller, type PlatformSettings,
  type ProviderCode, type SellerStatus, type ShipmentStatus,
} from "@kidora/shared";
import type { Viewer as V } from "../auth/sessions.js";
import { DB } from "../common/db.module.js";
import { AppError } from "../common/errors.js";
import { Access, money, text, UuidPipe, Valid, Viewer, whole, type Out } from "../common/http.js";
import type { Db } from "../db/index.js";
import {
  auditLog, categories, commissionRules, deliveryRates, ledgerEntries, listings, locations, orders, paymentProviders, payments, payouts, sellers, shipments, users,
} from "../db/schema.js";
import { decidePayout } from "../domain/ledger.js";
import { advanceShipment, cancelOrder, markRefunded, rejectBankTransfer, settlePayment } from "../domain/orders.js";
import { getSettings, saveSettings } from "../domain/settings.js";
import { summary } from "../orders/orders.controller.js";
import { getProviderRow, PROVIDERS } from "../payments/registry.js";

const decision = <const T extends [string, ...string[]]>(intents: T) => z.object({ intent: z.enum(intents, "notAllowed"), note: text(500) });
const SellerDecision = decision(["approve", "reject", "suspend", "restore"]);
const ListingDecision = decision(["approve", "reject"]);
const TransferDecision = decision(["confirm", "reject"]);
const PayoutDecision = decision(["approve", "pay", "reject"]);
const OrderDecision = z.object({ intent: z.enum(["cancel", "refund"], "notAllowed"), note: text(300, 1), returned: z.literal("1").optional() });
const ParcelMove = z.object({ to: z.enum(["confirmed", "shipped", "delivered"], "notAllowed") });
const percent = z.string().refine((s) => /^\d{1,3}(\.\d{1,2})?$/.test(s) && Number(s) <= 100, "required").transform((s) => Math.round(Number(s) * 100));
const NewRule = z.object({ target: z.string(), percent });
const Rate = z.object({
  baseFee: money("required", 0), extraParcelFee: z.preprocess((s) => s || "0", money("required", 0)),
  freeOver: text(20).refine((s) => !s || parseMoney(s) !== null, "required").transform((s) => (s ? parseMoney(s) : null)),
  etaMinDays: whole(0, 90), etaMaxDays: whole(0, 90), codEnabled: z.string().optional().transform((s) => s === "on"),
}).refine((r) => r.etaMaxDays >= r.etaMinDays, "required");
const ProviderChange = z.object({ intent: z.enum(["toggle", "addAccount", "removeAccount", "evidence"], "notAllowed"), bank: text(80), accountName: text(100), accountNumber: text(40), evidence: text(80) });
const Settings = z.object({ payoutHoldDays: whole(0, 90), unpaidExpiryHours: whole(1, 336), minPayout: money("required") });

const SELLER_MOVES: Record<z.output<typeof SellerDecision>["intent"], { from: SellerStatus[]; to: SellerStatus }> = {
  approve: { from: ["pending", "rejected"], to: "approved" }, reject: { from: ["pending"], to: "rejected" },
  suspend: { from: ["approved"], to: "suspended" }, restore: { from: ["suspended"], to: "approved" },
};

@Controller("admin") @Access("admin")
export class AdminController {
  constructor(@Inject(DB) private db: Db) {}

  /** Every change staff make ends here. */
  private async log(v: V, action: string, subject: string, detail: unknown) {
    await this.db.insert(auditLog).values({ actorId: v.id, action, subject, detail });
    return { ok: true };
  }

  @Get("overview")
  async overview(): Promise<AdminOverview> {
    const db = this.db, n = (q: Promise<{ n: number }[]>) => q.then((r) => r[0]?.n ?? 0);
    const money = (q: Promise<{ v: string }[]>) => q.then((r) => Number(r[0]?.v ?? 0));
    const [s, l, t, p, r, o, sales, commission] = await Promise.all([
      n(db.select({ n: count() }).from(sellers).where(eq(sellers.status, "pending")).execute()), n(db.select({ n: count() }).from(listings).where(eq(listings.status, "pending")).execute()),
      n(db.select({ n: count() }).from(payments).where(eq(payments.status, "in_review")).execute()), n(db.select({ n: count() }).from(payouts).where(inArray(payouts.status, ["requested", "approved"])).execute()),
      n(db.select({ n: count() }).from(orders).where(eq(orders.paymentState, "refund_due")).execute()), n(db.select({ n: count() }).from(orders).execute()),
      money(db.select({ v: sql<string>`coalesce(sum(${orders.itemsTotal}), 0)` }).from(orders).where(and(eq(orders.paymentState, "paid"), eq(orders.currency, "ETB"))).execute()),
      money(db.select({ v: sql<string>`coalesce(-sum(${ledgerEntries.amount}), 0)` }).from(ledgerEntries).where(and(eq(ledgerEntries.kind, "commission"), eq(ledgerEntries.currency, "ETB"))).execute()),
    ]);
    return { sellers: s, listings: l, transfers: t, payouts: p, refunds: r, orders: o, sales, commission };
  }

  // ---------------------------------------------------------------- sellers and books
  @Get("sellers")
  async sellers(): Promise<Out<AdminSeller[]>> {
    const rows = await this.db.select({ s: sellers, phone: users.phone, verified: users.phoneVerifiedAt }).from(sellers).innerJoin(users, eq(users.id, sellers.userId)).orderBy(sql`${sellers.status} = 'pending' desc`, desc(sellers.createdAt)).limit(200);
    return rows.map(({ s, phone, verified }) => ({
      id: s.id, name: s.name, type: s.type, status: s.status, bio: s.bio, licenseNumber: s.licenseNumber, documentFileId: s.documentFileId, payoutAccount: s.payoutAccount, createdAt: s.createdAt,
      phone, phoneVerified: !!verified,
    }));
  }

  @Post("sellers/:id") @HttpCode(200)
  async decideSeller(@Param("id", UuidPipe) id: string, @Body(new Valid(SellerDecision)) b: z.output<typeof SellerDecision>, @Viewer() v: V) {
    if ((b.intent === "reject" || b.intent === "suspend") && !b.note) throw new AppError("required");
    const move = SELLER_MOVES[b.intent];
    const done = await this.db.update(sellers).set({ status: move.to }).where(and(eq(sellers.id, id), inArray(sellers.status, move.from))).returning({ id: sellers.id });
    if (!done.length) throw new AppError("notAllowed");
    return this.log(v, "seller", id, b);
  }

  @Get("listings")
  async listings(): Promise<AdminListing[]> {
    return this.db.select({
      id: listings.id, title: listings.title, titleAlt: listings.titleAlt, author: listings.author, language: listings.language, condition: listings.condition, conditionNote: listings.conditionNote,
      description: listings.description, isbn: listings.isbn, price: listings.price, currency: listings.currency, stock: listings.stock, coverFileId: listings.coverFileId, seller: sellers.name,
    }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(eq(listings.status, "pending")).orderBy(asc(listings.createdAt)).limit(100);
  }

  @Post("listings/:id") @HttpCode(200)
  async decideListing(@Param("id", UuidPipe) id: string, @Body(new Valid(ListingDecision)) b: z.output<typeof ListingDecision>, @Viewer() v: V) {
    if (b.intent === "reject" && !b.note) throw new AppError("required");
    const [l] = await this.db.update(listings).set({ status: b.intent === "approve" ? "approved" : "rejected", reviewNote: b.note || null }).where(eq(listings.id, id)).returning({ id: listings.id });
    if (!l) throw new AppError("notFound");
    return this.log(v, "listing", id, b);
  }

  // ---------------------------------------------------------------- orders and money
  @Get("orders")
  async orders(): Promise<Out<AdminOrder[]>> {
    const list = await this.db.select().from(orders).orderBy(sql`${orders.paymentState} in ('in_review', 'refund_due') desc`, sql`${orders.status} = 'confirmed' desc`, desc(orders.createdAt)).limit(100);
    if (!list.length) return [];
    const [parcels, review] = await Promise.all([
      this.db.select({ s: shipments, seller: sellers.name }).from(shipments).innerJoin(sellers, eq(sellers.id, shipments.sellerId)).where(inArray(shipments.orderId, list.map((o) => o.id))),
      this.db.select().from(payments).where(eq(payments.status, "in_review")),
    ]);
    return list.map((o) => {
      const p = review.find((x) => x.orderId === o.id);
      return {
        ...summary(o), paymentState: o.paymentState, paymentProvider: o.paymentProvider as ProviderCode, recipientName: o.recipientName, recipientPhone: o.recipientPhone,
        addressLine: o.addressLine, landmark: o.landmark, locationLabel: o.locationLabel, parcels: parcels.filter((x) => x.s.orderId === o.id).map(({ s, seller }) => ({ id: s.id, status: s.status, seller })),
        review: p ? { id: p.id, reference: p.providerRef, amount: p.amount, currency: p.currency, receiptFileId: p.receiptFileId } : null,
      };
    });
  }

  @Post("orders/:id") @HttpCode(200)
  async decideOrder(@Param("id", UuidPipe) id: string, @Body(new Valid(OrderDecision)) b: z.output<typeof OrderDecision>, @Viewer() v: V) {
    if (b.intent === "cancel") await cancelOrder(this.db, id, v.id, b.note, b.returned === "1");
    else await markRefunded(this.db, id, v.id, b.note);
    return this.log(v, "order", id, b);
  }

  @Post("parcels/:id") @HttpCode(200)
  async moveParcel(@Param("id", UuidPipe) id: string, @Body(new Valid(ParcelMove)) b: { to: ShipmentStatus }, @Viewer() v: V) {
    await advanceShipment(this.db, id, b.to, { userId: v.id, as: "admin" });
    return this.log(v, "parcel", id, b);
  }

  @Post("transfers/:id") @HttpCode(200)
  async decideTransfer(@Param("id", UuidPipe) id: string, @Body(new Valid(TransferDecision)) b: z.output<typeof TransferDecision>, @Viewer() v: V) {
    const [p] = await this.db.select().from(payments).where(eq(payments.id, id));
    if (!p || p.provider !== "bank_transfer" || p.status !== "in_review" || !p.providerRef) throw new AppError("notAllowed");
    if (b.intent === "confirm") await settlePayment(this.db, id, p.providerRef, v.id);
    else {
      if (!b.note) throw new AppError("required");
      await rejectBankTransfer(this.db, id, v.id, b.note);
    }
    return this.log(v, "bank_transfer", p.orderId, { ...b, ref: p.providerRef });
  }

  @Get("payouts")
  async payouts(): Promise<Out<AdminPayout[]>> {
    const rows = await this.db.select({ p: payouts, seller: sellers.name }).from(payouts).innerJoin(sellers, eq(sellers.id, payouts.sellerId)).orderBy(sql`${payouts.status} in ('requested', 'approved') desc`, desc(payouts.createdAt)).limit(200);
    return rows.map(({ p, seller }) => ({ ...p, seller }));
  }

  @Post("payouts/:id") @HttpCode(200)
  async decidePayout(@Param("id", UuidPipe) id: string, @Body(new Valid(PayoutDecision)) b: z.output<typeof PayoutDecision>, @Viewer() v: V) {
    await decidePayout(this.db, id, b.intent, b.note);
    return this.log(v, "payout", id, b);
  }

  // ---------------------------------------------------------------- configuration
  @Get("commissions")
  async commissions(): Promise<AdminCommissions> {
    const [rules, cats, shops] = await Promise.all([
      this.db.select({ id: commissionRules.id, scope: commissionRules.scope, target: commissionRules.target, percentBps: commissionRules.percentBps }).from(commissionRules).orderBy(asc(commissionRules.createdAt)),
      this.db.select({ id: categories.id, slug: categories.slug, name: categories.name }).from(categories).orderBy(categories.sort),
      this.db.select({ id: sellers.id, name: sellers.name }).from(sellers).where(eq(sellers.status, "approved")).orderBy(sellers.name),
    ]);
    return { rules, categories: cats, sellers: shops };
  }

  /** `target` is "seller_type:author", "category:<id>" or "seller:<id>". */
  @Post("commissions")
  async addRule(@Body(new Valid(NewRule)) b: z.output<typeof NewRule>, @Viewer() v: V) {
    const [scope, target = ""] = b.target.split(":"), id = z.uuid().safeParse(target).success;
    if (scope !== "seller_type" && scope !== "category" && scope !== "seller") throw new AppError("required");
    const exists = scope === "seller_type" ? (SELLER_TYPES as readonly string[]).includes(target)
      : id && (scope === "category" ? await this.db.select().from(categories).where(eq(categories.id, target)) : await this.db.select().from(sellers).where(eq(sellers.id, target))).length > 0;
    if (!exists) throw new AppError("required");
    const [r] = await this.db.insert(commissionRules).values({ scope, target, percentBps: b.percent }).onConflictDoNothing().returning();
    if (!r) throw new AppError("exists");
    return this.log(v, "commission", r.id, { scope, target, percentBps: b.percent });
  }

  @Put("commissions/:id")
  async changeRule(@Param("id", UuidPipe) id: string, @Body("percent", new Valid(percent)) percentBps: number, @Viewer() v: V) {
    const done = await this.db.update(commissionRules).set({ percentBps }).where(eq(commissionRules.id, id)).returning();
    if (!done.length) throw new AppError("notFound");
    return this.log(v, "commission", id, { percentBps });
  }

  @Delete("commissions/:id")
  async dropRule(@Param("id", UuidPipe) id: string, @Viewer() v: V) {
    const [r] = await this.db.select().from(commissionRules).where(eq(commissionRules.id, id));
    if (!r || r.scope === "global") throw new AppError("notAllowed");
    await this.db.delete(commissionRules).where(eq(commissionRules.id, id));
    return this.log(v, "commission", id, { deleted: r });
  }

  private async location(id: string) {
    const [loc] = await this.db.select().from(locations).where(eq(locations.id, id));
    if (!loc) throw new AppError("notFound");
    return loc;
  }
  @Put("delivery/:locationId")
  async saveRate(@Param("locationId", UuidPipe) id: string, @Body(new Valid(Rate)) b: z.output<typeof Rate>, @Viewer() v: V) {
    await this.location(id);
    const values = { ...b, updatedAt: new Date() };
    await this.db.insert(deliveryRates).values({ locationId: id, currency: "ETB", ...values }).onConflictDoUpdate({ target: [deliveryRates.locationId, deliveryRates.currency], set: values });
    return this.log(v, "delivery", id, b);
  }
  /** Back to the region's price. */
  @Delete("delivery/:locationId")
  async dropRate(@Param("locationId", UuidPipe) id: string, @Viewer() v: V) {
    if (!(await this.location(id)).parentId) throw new AppError("notAllowed");
    await this.db.delete(deliveryRates).where(eq(deliveryRates.locationId, id));
    return this.log(v, "delivery", id, { inherit: true });
  }

  @Get("payments")
  async providers(): Promise<AdminProvider[]> {
    return (await this.db.select().from(paymentProviders).orderBy(paymentProviders.sort)).flatMap((row) => {
      const p = PROVIDERS[row.code as ProviderCode];
      return p ? [{ code: p.code, kind: p.kind, enabled: row.enabled, readiness: p.readiness(row), accounts: row.config.bankAccounts ?? [], sandboxEvidence: row.config.sandboxEvidence ?? null }] : [];
    });
  }

  @Post("payments/:code") @HttpCode(200)
  async saveProvider(@Param("code") code: string, @Body(new Valid(ProviderChange)) b: z.output<typeof ProviderChange>, @Viewer() v: V) {
    const p = PROVIDERS[code as ProviderCode], row = await getProviderRow(this.db, code);
    if (!p || !row) throw new AppError("notFound");
    const readiness = p.readiness(row), unusable = readiness === "not_implemented" || readiness === "needs_setup";
    const config = { ...row.config };
    let enabled = row.enabled;
    if (b.intent === "toggle") {
      if (!enabled && unusable) throw new AppError("notAllowed");
      enabled = !enabled;
    } else if (b.intent === "addAccount" && code === "bank_transfer") {
      if (!b.bank || !b.accountName || !b.accountNumber) throw new AppError("account");
      config.bankAccounts = [...(config.bankAccounts ?? []), { bank: b.bank, accountName: b.accountName, accountNumber: b.accountNumber }];
    } else if (b.intent === "removeAccount" && code === "bank_transfer") {
      config.bankAccounts = (config.bankAccounts ?? []).filter((a) => a.accountNumber !== b.accountNumber);
      if (!config.bankAccounts.length) enabled = false;
    } else if (b.intent === "evidence" && p.kind === "redirect") {
      if (b.evidence.length < 6 || unusable) throw new AppError("notAllowed");
      config.sandboxEvidence = b.evidence;
      config.sandboxTestedAt = new Date().toISOString();
    } else throw new AppError("notAllowed");
    await this.db.update(paymentProviders).set({ enabled, config }).where(eq(paymentProviders.code, code));
    return this.log(v, "payment_provider", code, { intent: b.intent, enabled });
  }

  @Get("settings")
  settings(): Promise<PlatformSettings> { return getSettings(this.db); }

  @Put("settings")
  async saveSettings(@Body(new Valid(Settings)) b: PlatformSettings, @Viewer() v: V) {
    await saveSettings(this.db, b);
    return this.log(v, "settings", "settings", b);
  }
}
