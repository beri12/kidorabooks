import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, UploadedFile } from "@nestjs/common";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import {
  buildSearchText, CONDITIONS, LANGUAGES, normalizePhone, SELLER_TYPES, type PayoutAccount, type SellData, type SellerBook, type SellerMoney, type SellerParcel,
} from "@kidora/shared";
import type { Viewer as V } from "../auth/sessions.js";
import { DB } from "../common/db.module.js";
import { AppError } from "../common/errors.js";
import { Access, ImageUpload, money, optionalText, optionalWhole, text, UuidPipe, Valid, Viewer, whole, type Out, type Upload } from "../common/http.js";
import type { Db } from "../db/index.js";
import { auditLog, categories, listings, orderItems, orders, payouts, sellers, shipments } from "../db/schema.js";
import { activeCommissionRules, defaultCommissionBps, resolveCommissionBps } from "../domain/commission.js";
import { saveImage } from "../domain/files.js";
import { slugify } from "../domain/ids.js";
import { getBalance, requestPayout } from "../domain/ledger.js";
import { advanceShipment } from "../domain/orders.js";
import { getSettings } from "../domain/settings.js";

type Shop = V & { seller: NonNullable<V["seller"]> };

const Application = z.object({
  type: z.enum(SELLER_TYPES), name: text(80, 2, "name"), bio: text(600), licenseNumber: optionalText(40),
  method: z.enum(["bank", "telebirr", "cbe_birr"], "account"), bankName: text(80), accountName: text(100, 1, "account"), accountNumber: text(40).transform((s) => s.replace(/\s/g, "")),
}).transform(({ method, bankName, accountName, accountNumber, ...b }, ctx) => {
  const fail = (message: string) => { ctx.addIssue({ code: "custom", message }); return z.NEVER; };
  if ((b.type === "bookstore" || b.type === "publisher") && !b.licenseNumber) return fail("license");
  let payoutAccount: PayoutAccount;
  if (method === "bank") {
    if (!bankName || !/^\d{8,20}$/.test(accountNumber)) return fail("account");
    payoutAccount = { method, bankName, accountName, accountNumber };
  } else {
    const wallet = normalizePhone(accountNumber);
    if (!wallet) return fail("phone");
    payoutAccount = { method, accountName, accountNumber: wallet };
  }
  return { ...b, payoutAccount };
});

/** ISBN-10/13 including the check digit. */
function validIsbn(s: string) {
  if (/^\d{13}$/.test(s)) return [...s].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (/^\d{9}[\dX]$/.test(s)) return [...s].reduce((n, c, i) => n + (c === "X" ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;
  return false;
}
const NewBook = z.object({
  title: text(160, 1), titleAlt: optionalText(160), author: text(120, 1), authorAlt: optionalText(120), language: z.enum(LANGUAGES), categoryId: z.uuid(),
  condition: z.enum(CONDITIONS), conditionNote: optionalText(500), description: text(3000), price: money(), stock: whole(1, 10_000, "stock"),
  isbn: text(30).transform((s) => s.replace(/[\s-]/g, "").toUpperCase() || null).refine((s) => !s || validIsbn(s), "isbn"),
  publishedYear: optionalWhole(1000, 2100), pages: optionalWhole(1, 20_000),
}).refine((b) => b.condition === "new" || b.conditionNote, "conditionNote");
const Change = z.object({ price: money(), stock: whole(0, 10_000, "stock") });
const Move = z.object({ to: z.enum(["confirmed", "shipped"], "notAllowed") });
const Withdraw = z.object({ amount: money() });

@Controller()
export class SellerController {
  constructor(@Inject(DB) private db: Db) {}

  @Get("sell")
  async sell(@Viewer() v: V | null): Promise<SellData> {
    const s = v?.seller;
    const [last] = s && (s.status === "rejected" || s.status === "suspended")
      ? await this.db.select().from(auditLog).where(and(eq(auditLog.subject, s.id), eq(auditLog.action, "seller"))).orderBy(desc(auditLog.createdAt)).limit(1) : [];
    return {
      commissionBps: await defaultCommissionBps(this.db), reason: (last?.detail as { note?: string } | null)?.note || null,
      seller: s ? { type: s.type, name: s.name, bio: s.bio, licenseNumber: s.licenseNumber, status: s.status } : null,
    };
  }

  @Post("sell") @Access("user") @ImageUpload("document")
  async apply(@Viewer() v: V, @Body(new Valid(Application)) b: z.output<typeof Application>, @UploadedFile() document: Upload) {
    if (v.seller && v.seller.status !== "rejected") throw new AppError("notAllowed");
    const documentFileId = (await saveImage(this.db, document, "admin", v.id)) ?? v.seller?.documentFileId ?? null;
    if (!documentFileId) throw new AppError("document");
    const values = { ...b, documentFileId, status: "pending" as const };
    if (v.seller) await this.db.update(sellers).set(values).where(eq(sellers.id, v.seller.id));
    else await this.db.insert(sellers).values({ ...values, userId: v.id, slug: slugify(b.name), countryCode: "ET" });
    return { ok: true };
  }

  @Get("seller/money") @Access("seller")
  async money(@Viewer() v: Shop): Promise<Out<SellerMoney>> {
    const [balance, s, list] = await Promise.all([
      getBalance(this.db, v.seller.id), getSettings(this.db),
      this.db.select().from(payouts).where(eq(payouts.sellerId, v.seller.id)).orderBy(desc(payouts.createdAt)).limit(50),
    ]);
    return { ...balance, payoutHoldDays: s.payoutHoldDays, minPayout: s.minPayout, payouts: list };
  }

  @Post("seller/payouts") @Access("seller")
  async withdraw(@Viewer() v: Shop, @Body(new Valid(Withdraw)) b: z.output<typeof Withdraw>) {
    await requestPayout(this.db, v.seller.id, b.amount);
    return { ok: true };
  }

  /** What this seller pays, by category id. "" is the rate for any other category. */
  @Get("seller/commission") @Access("seller")
  async commission(@Viewer() v: Shop): Promise<Record<string, number>> {
    const [cats, rules] = await Promise.all([this.db.select({ id: categories.id }).from(categories), activeCommissionRules(this.db)]);
    return Object.fromEntries(["", ...cats.map((c) => c.id)].map((categoryId) => [categoryId, resolveCommissionBps(rules, { sellerId: v.seller.id, sellerType: v.seller.type, categoryId })]));
  }

  @Get("seller/books") @Access("seller")
  books(@Viewer() v: Shop): Promise<SellerBook[]> {
    return this.db.select({
      id: listings.id, title: listings.title, author: listings.author, language: listings.language, coverFileId: listings.coverFileId, price: listings.price, stock: listings.stock,
      status: listings.status, reviewNote: listings.reviewNote,
    }).from(listings).where(and(eq(listings.sellerId, v.seller.id), ne(listings.status, "archived"))).orderBy(desc(listings.createdAt)).limit(200);
  }

  @Post("seller/books") @Access("seller") @ImageUpload("cover")
  async addBook(@Viewer() v: Shop, @Body(new Valid(NewBook)) b: z.output<typeof NewBook>, @UploadedFile() cover: Upload) {
    const [category] = await this.db.select().from(categories).where(eq(categories.id, b.categoryId));
    if (!category) throw new AppError("required");
    await this.db.insert(listings).values({
      ...b, slug: slugify(b.titleAlt ?? b.title), sellerId: v.seller.id, currency: "ETB", searchText: buildSearchText([b.title, b.titleAlt, b.author, b.authorAlt, b.isbn]),
      coverFileId: await saveImage(this.db, cover, "public", v.id),
    });
    return { ok: true };
  }

  private async mine(v: Shop, id: string, set: Partial<typeof listings.$inferInsert>) {
    const done = await this.db.update(listings).set(set).where(and(eq(listings.id, id), eq(listings.sellerId, v.seller.id))).returning({ id: listings.id });
    if (!done.length) throw new AppError("notFound");
    return { ok: true };
  }
  /** Price and stock change freely. Anything that describes the book would need a new review. */
  @Patch("seller/books/:id") @Access("seller")
  change(@Viewer() v: Shop, @Param("id", UuidPipe) id: string, @Body(new Valid(Change)) b: z.output<typeof Change>) { return this.mine(v, id, b); }

  @Delete("seller/books/:id") @Access("seller")
  archive(@Viewer() v: Shop, @Param("id", UuidPipe) id: string) { return this.mine(v, id, { status: "archived" }); }

  @Get("seller/parcels") @Access("seller")
  async parcels(@Viewer() v: Shop): Promise<Out<SellerParcel[]>> {
    const rows = await this.db.select({ s: shipments, o: orders }).from(shipments).innerJoin(orders, eq(orders.id, shipments.orderId)).where(eq(shipments.sellerId, v.seller.id)).orderBy(desc(orders.createdAt)).limit(100);
    const items = rows.length ? await this.db.select().from(orderItems).where(inArray(orderItems.shipmentId, rows.map((r) => r.s.id))) : [];
    return rows.map(({ s, o }) => ({
      id: s.id, status: s.status, net: s.itemsTotal - s.commissionTotal, items: items.filter((i) => i.shipmentId === s.id).map((i) => ({ id: i.id, title: i.title, quantity: i.quantity })),
      order: { code: o.code, status: o.status, currency: o.currency, createdAt: o.createdAt, locationLabel: o.locationLabel }, // no name, phone or street: the courier has those
    }));
  }

  @Post("seller/parcels/:id") @Access("seller") @HttpCode(200)
  async move(@Viewer() v: Shop, @Param("id", UuidPipe) id: string, @Body(new Valid(Move)) b: z.output<typeof Move>) {
    await advanceShipment(this.db, id, b.to, { userId: v.id, as: "seller", sellerId: v.seller.id });
    return { ok: true };
  }
}
