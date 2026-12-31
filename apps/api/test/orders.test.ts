import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createEmbeddedDb, getDb, runMigrations, type Db } from "../src/db/index.js";
import { listings, locations, orders, payments, paymentProviders, payouts, sellers, shipments, users } from "../src/db/schema.js";
import { DEMO_PHONES, seedDemo, seedReference } from "../src/db/seed.js";
import { browse, parseFilters } from "../src/domain/catalog.js";
import { decidePayout, getBalance, requestPayout } from "../src/domain/ledger.js";
import { advanceShipment, applyGatewayResult, cancelOrder, createPayment, expireUnpaidOrders, markRefunded, placeOrder, rejectBankTransfer, settlePayment, submitBankReference, type PlaceOrderInput } from "../src/domain/orders.js";
import { rateLimit } from "../src/domain/rate-limit.js";
import { saveSettings } from "../src/domain/settings.js";

let db: Db, admin: string, bole: string, bahirDar: string, addis: string;
const book = async (slug: string) => (await db.select().from(listings).where(eq(listings.slug, slug)))[0]!;
const loc = async (slug: string) => (await db.select().from(locations).where(eq(locations.slug, slug)))[0]!.id;
const order = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0]!;
const parcels = (id: string) => db.select().from(shipments).where(eq(shipments.orderId, id));
const pay = async (id: string) => (await db.select().from(payments).where(eq(payments.orderId, id)));
const fails = (p: Promise<unknown>, code: string) => expect(p).rejects.toMatchObject({ code });

beforeAll(async () => {
  // With DATABASE_URL pointing at an EMPTY database, the same tests run on real Postgres,
  // where the concurrency cases use separate connections.
  if (process.env.DATABASE_URL) { await runMigrations(); db = await getDb(); } else db = await createEmbeddedDb();
  await seedReference(db); await seedReference(db); // idempotent
  await seedDemo(db);
  admin = (await db.select().from(users).where(eq(users.phone, DEMO_PHONES.admin)))[0]!.id;
  [bole, bahirDar, addis] = [await loc("bole"), await loc("bahir-dar"), await loc("addis-ababa")];
});

async function input(slugs: [string, number][], over: Partial<PlaceOrderInput> = {}): Promise<PlaceOrderInput> {
  const bs = await Promise.all(slugs.map(([s]) => book(s)));
  const items = bs.reduce((n, b, i) => n + b.price * slugs[i]![1], 0), n = new Set(bs.map((b) => b.sellerId)).size;
  const fee = items >= 300000 ? 0 : 12000 + 4000 * (n - 1);
  return { idempotencyKey: randomUUID(), userId: null, isAdmin: false, lines: bs.map((b, i) => ({ listingId: b.id, quantity: slugs[i]![1] })), recipientName: "Abebe", recipientPhone: "+251911234567", locationId: bole, addressLine: "Around Edna Mall", landmark: null, provider: "cod", expectedTotal: items + fee, locale: "am", ...over };
}
const FIKIR = "demo-fikir-eske-mekabir-love-unto-death", SHADOW = "demo-the-shadow-king", KEBRA = "demo-kebra-nagast";

describe("placing orders", () => {
  it("splits by seller, freezes commission and reserves stock", async () => {
    const before = (await book(FIKIR)).stock;
    const o = await placeOrder(db, await input([[FIKIR, 2], [SHADOW, 1]]));
    expect(o).toMatchObject({ status: "confirmed", itemsTotal: 219000, deliveryFee: 16000, total: 235000 });
    const ps = await parcels(o.id);
    expect(ps.map((p) => [p.itemsTotal, p.commissionTotal]).sort()).toEqual([[130000, 13000], [89000, 8900]].sort());
    expect((await book(FIKIR)).stock).toBe(before - 2);
  });
  it("treats a retried request as the same order", async () => {
    const i = await input([[FIKIR, 1]]);
    const before = (await book(FIKIR)).stock;
    expect((await placeOrder(db, i)).id).toBe((await placeOrder(db, i)).id);
    expect((await book(FIKIR)).stock).toBe(before - 1);
  });
  it("rejects bad input without touching stock", async () => {
    const before = (await book(FIKIR)).stock;
    await fails(placeOrder(db, await input([[FIKIR, 1]], { expectedTotal: 1 })), "priceChanged");
    await fails(placeOrder(db, await input([[FIKIR, 1]], { locationId: addis })), "locationInvalid");
    await fails(placeOrder(db, await input([[FIKIR, 1]], { locationId: bahirDar, expectedTotal: 65000 + 25000 })), "codUnavailable");
    await fails(placeOrder(db, await input([[FIKIR, 1]], { provider: "cbe_birr" })), "paymentUnavailable");
    await fails(placeOrder(db, await input([[FIKIR, 1]], { provider: "telebirr" })), "paymentUnavailable");
    await fails(placeOrder(db, await input([[FIKIR, 999]])), "outOfStock");
    expect((await book(FIKIR)).stock).toBe(before);
  });
  it("never sells the last copy twice", async () => {
    const [a, b] = [await input([[KEBRA, 1]]), await input([[KEBRA, 1]])];
    const r = await Promise.allSettled([placeOrder(db, a), placeOrder(db, b)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await book(KEBRA)).stock).toBe(0);
  });
  it("cannot enable CBE Birr by flipping its row", async () => {
    await db.update(paymentProviders).set({ enabled: true }).where(eq(paymentProviders.code, "cbe_birr"));
    await fails(placeOrder(db, await input([[FIKIR, 1]], { provider: "cbe_birr" })), "paymentUnavailable");
  });
});

describe("fulfilment and seller money", () => {
  it("COD: credits once on delivery, then pays out", async () => {
    const o = await placeOrder(db, await input([[SHADOW, 1]]));
    const [p] = await parcels(o.id);
    const seller = { userId: null, as: "seller" as const, sellerId: p!.sellerId };
    await fails(advanceShipment(db, p!.id, "shipped", seller), "notAllowed");
    await fails(advanceShipment(db, p!.id, "confirmed", { ...seller, sellerId: randomUUID() }), "notFound");
    await advanceShipment(db, p!.id, "confirmed", seller);
    await advanceShipment(db, p!.id, "shipped", seller);
    await fails(advanceShipment(db, p!.id, "delivered", seller), "notAllowed");
    await fails(advanceShipment(db, p!.id, "delivered", { userId: null, as: "buyer" }), "notAllowed");
    await fails(cancelOrder(db, o.id, null, "x"), "alreadyShipped");
    await advanceShipment(db, p!.id, "delivered", { userId: admin, as: "admin" });
    await fails(advanceShipment(db, p!.id, "delivered", { userId: admin, as: "admin" }), "notAllowed");
    expect(await order(o.id)).toMatchObject({ status: "completed", paymentState: "paid" });
    const net = 89000 - 8900;
    expect(await getBalance(db, p!.sellerId)).toEqual({ available: 0, pending: net, earned: net });
    await fails(requestPayout(db, p!.sellerId, net), "payoutTooLarge");
  });
  it("payouts: no double spend, rejection returns the money", async () => {
    await saveSettings(db, { payoutHoldDays: 0, minPayout: 50000, unpaidExpiryHours: 48 });
    const o = await placeOrder(db, await input([[FIKIR, 1]]));
    const [p] = await parcels(o.id), id = p!.sellerId;
    for (const to of ["confirmed", "shipped", "delivered"] as const) await advanceShipment(db, p!.id, to, { userId: admin, as: "admin" });
    const net = 58500;
    expect((await getBalance(db, id)).available).toBe(net);
    await fails(requestPayout(db, id, 100), "payoutTooSmall");
    const r = await Promise.allSettled([requestPayout(db, id, net), requestPayout(db, id, net)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const [po] = await db.select().from(payouts).where(eq(payouts.sellerId, id));
    await fails(decidePayout(db, po!.id, "pay", "FT1"), "notAllowed");
    await decidePayout(db, po!.id, "approve", "");
    await decidePayout(db, po!.id, "reject", "wrong account");
    await fails(decidePayout(db, po!.id, "reject", "again"), "notAllowed");
    expect(await getBalance(db, id)).toMatchObject({ available: net, earned: net });
  });
  it("a refused COD parcel goes back to stock", async () => {
    const before = (await book(FIKIR)).stock;
    const o = await placeOrder(db, await input([[FIKIR, 1]]));
    const [p] = await parcels(o.id);
    for (const to of ["confirmed", "shipped"] as const) await advanceShipment(db, p!.id, to, { userId: admin, as: "admin" });
    await cancelOrder(db, o.id, admin, "refused", true);
    expect((await book(FIKIR)).stock).toBe(before);
  });
});

describe("bank transfer", () => {
  it("review, reject, resubmit, confirm; a reference works once", async () => {
    const o = await placeOrder(db, await input([[FIKIR, 1]], { provider: "bank_transfer" }));
    const [p] = await parcels(o.id);
    await fails(advanceShipment(db, p!.id, "confirmed", { userId: admin, as: "admin" }), "notAllowed"); // unpaid
    await submitBankReference(db, o.id, "FT111111", null);
    await fails(cancelOrder(db, o.id, null, "x"), "inReview");
    await rejectBankTransfer(db, (await pay(o.id))[0]!.id, admin, "not found");
    expect((await order(o.id)).paymentState).toBe("unpaid");
    await submitBankReference(db, o.id, "FT222222", null);
    const open = (await pay(o.id)).find((x) => x.status === "in_review")!;
    await settlePayment(db, open.id, "FT222222", admin);
    await settlePayment(db, open.id, "FT222222", admin); // repeat is harmless
    expect(await order(o.id)).toMatchObject({ status: "confirmed", paymentState: "paid" });

    const o2 = await placeOrder(db, await input([[FIKIR, 1]], { provider: "bank_transfer" }));
    await submitBankReference(db, o2.id, "FT222222", null);
    await fails(settlePayment(db, (await pay(o2.id))[0]!.id, "FT222222", admin), "referenceUsed");

    await cancelOrder(db, o.id, null, "changed mind");
    expect((await order(o.id)).paymentState).toBe("refund_due");
    await markRefunded(db, o.id, admin, "FT-R");
    expect((await order(o.id)).paymentState).toBe("refunded");
  });
  it("expiry releases stock, but not while a transfer is in review", async () => {
    const before = (await book(FIKIR)).stock;
    const a = await placeOrder(db, await input([[FIKIR, 1]], { provider: "bank_transfer" })), b = await placeOrder(db, await input([[FIKIR, 1]], { provider: "bank_transfer" }));
    await submitBankReference(db, b.id, "FT333333", null);
    await db.update(orders).set({ expiresAt: new Date(0) });
    expect(await expireUnpaidOrders(db)).toBeGreaterThanOrEqual(1);
    expect((await order(a.id)).status).toBe("cancelled");
    expect((await order(b.id)).status).toBe("pending_payment");
    expect((await book(FIKIR)).stock).toBe(before - 1);
  });
});

describe("gateway results", () => {
  it("refuses a wrong amount, and flags late money for refund", async () => {
    const o = await placeOrder(db, await input([[FIKIR, 1]], { provider: "bank_transfer" }));
    const [p] = await createPayment(db, o, "sandbox");
    expect(await applyGatewayResult(db, p!, { state: "paid", providerRef: "G1", amount: "1.00", currency: "ETB" })).toBe("mismatch");
    expect((await order(o.id)).paymentState).toBe("unpaid");
    await cancelOrder(db, o.id, null, "x");
    expect(await applyGatewayResult(db, p!, { state: "paid", providerRef: "G1", amount: "770.00", currency: "ETB" })).toBe("paid");
    expect(await order(o.id)).toMatchObject({ status: "cancelled", paymentState: "refund_due" });
  });
});

describe("catalogue", () => {
  const find = async (q: Record<string, string>) => (await browse(db, parseFilters(q))).books.map((b) => b.slug);
  it("filters by language, condition, category, price and spelling variants", async () => {
    expect(await find({ q: "ሀዲስ አለማየሁ" })).toEqual([FIKIR]);
    expect(await find({ q: "fikir" })).toEqual([FIKIR]);
    expect(await find({ lang: "om" })).toEqual(["demo-godaannisa"]);
    expect(await find({ cond: "rare", lang: "am" })).toEqual(["demo-lebb-wolled-tarik-tobiya"]);
    expect(await find({ cat: "children", max: "200" })).toEqual(["demo-the-emperor-s-birds"]);
    expect(await find({ q: "%" })).not.toHaveLength(0);
  });
  it("hides books of a suspended seller", async () => {
    const s = (await book(SHADOW)).sellerId;
    await db.update(sellers).set({ status: "suspended" }).where(eq(sellers.id, s));
    expect(await find({ q: "shadow king" })).toEqual([]);
    await fails(placeOrder(db, await input([[SHADOW, 1]])), "outOfStock");
  });
});

it("rate limiter blocks after the limit", async () => {
  for (let i = 0; i < 3; i++) await rateLimit(db, "k", 3, 60);
  await fails(rateLimit(db, "k", 3, 60), "rateLimited");
});
