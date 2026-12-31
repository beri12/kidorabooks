import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Test } from "@nestjs/testing";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { eq } from "drizzle-orm";
import { AppModule } from "../src/app.module.js";
import { DB } from "../src/common/db.module.js";
import { createEmbeddedDb, getDb, runMigrations, type Db } from "../src/db/index.js";
import { auditLog, listings, locations } from "../src/db/schema.js";
import { DEMO_PASSWORD, DEMO_PHONES, seedDemo, seedDemoActivity, seedReference } from "../src/db/seed.js";
import { setup } from "../src/setup.js";

let app: NestExpressApplication, base: string, db: Db;
const tokens: Record<string, string> = {};
type Who = "admin" | "buyer" | "seller" | "fresh";

/** Talks to a running server over HTTP, exactly like the website does. */
async function call(method: string, path: string, opt: { as?: Who; body?: unknown; headers?: Record<string, string> } = {}) {
  const form = opt.body instanceof FormData;
  const res = await fetch(`${base}/api${path}`, {
    method, headers: { ...(opt.as ? { authorization: `Bearer ${tokens[opt.as]}` } : {}), ...(opt.body && !form ? { "content-type": "application/json" } : {}), ...opt.headers },
    body: form ? (opt.body as FormData) : opt.body ? JSON.stringify(opt.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: (text && res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text) as any };
}
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const book = async (slug: string) => (await db.select().from(listings).where(eq(listings.slug, `demo-${slug}`)))[0]!;

beforeAll(async () => {
  // Set DATABASE_URL to an EMPTY database to run this on a real server.
  if (process.env.DATABASE_URL) { await runMigrations(); db = await getDb(); } else db = await createEmbeddedDb();
  await seedReference(db); await seedDemo(db); await seedDemoActivity(db);
  const mod = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(DB).useValue(db).compile();
  app = setup(mod.createNestApplication<NestExpressApplication>({ rawBody: true, logger: false }));
  await app.listen(0, "127.0.0.1");
  base = (await app.getUrl()).replace(/\/$/, "");
  for (const [who, phone] of [["admin", DEMO_PHONES.admin], ["buyer", DEMO_PHONES.buyer], ["seller", DEMO_PHONES.sellers[0]!]] as const) {
    tokens[who] = (await call("POST", "/auth/login", { body: { phone, password: DEMO_PASSWORD } })).body.token;
  }
  tokens.fresh = (await call("POST", "/auth/register", { body: { name: "New Reader", phone: "0911000099", password: "long-enough", locale: "en" } })).body.token;
});
afterAll(() => app?.close());

describe("scheduled job over HTTP", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });
  const run = (authorization?: string) => call("POST", "/jobs/run", { headers: authorization ? { authorization } : {} }).then((r) => r.status);
  it("is closed by default, and needs the secret when there is one", async () => {
    delete process.env.VERCEL; delete process.env.CRON_SECRET;
    expect(await run()).toBe(404);
    process.env.CRON_SECRET = "a-long-secret"; process.env.VERCEL = "1";
    expect(await run()).toBe(404);
    expect(await run("Bearer wrong")).toBe(404);
    expect(await run("Bearer a-long-secret")).toBe(200);
  });
  it("on Vercel without a secret runs once, then waits", async () => {
    delete process.env.CRON_SECRET; process.env.VERCEL = "1";
    expect(await run()).toBe(200);
    expect(await run()).toBe(429);
  });
});

describe("access", () => {
  it("signs in with either phone style and rejects a wrong password", async () => {
    expect((await call("POST", "/auth/login", { body: { phone: "0900000021", password: DEMO_PASSWORD } })).status).toBe(200);
    expect(await call("POST", "/auth/login", { body: { phone: "0900000021", password: "wrong" } })).toMatchObject({ status: 401, body: { error: "credentials" } });
    expect((await call("GET", "/auth/me", { as: "buyer" })).body.me).toMatchObject({ name: "Demo Buyer", role: "customer", seller: null, saved: [] });
    expect((await call("GET", "/auth/me")).body).toEqual({ me: null });
  });
  it("keeps every staff route for staff and every seller route for sellers", async () => {
    const id = randomUUID();
    const staff: [string, string][] = [
      ...["overview", "sellers", "listings", "orders", "payouts", "commissions", "payments", "settings"].map((p): [string, string] => ["GET", p]),
      ...["sellers", "listings", "orders", "parcels", "transfers", "payouts"].map((p): [string, string] => ["POST", `${p}/${id}`]),
      ["POST", "commissions"], ["PUT", `commissions/${id}`], ["DELETE", `commissions/${id}`], ["PUT", `delivery/${id}`], ["DELETE", `delivery/${id}`], ["POST", "payments/cod"], ["PUT", "settings"],
    ];
    for (const [m, p] of staff) {
      expect([p, (await call(m, `/admin/${p}`)).status]).toEqual([p, 401]);
      expect([p, (await call(m, `/admin/${p}`, { as: "seller" })).status]).toEqual([p, 403]);
    }
    for (const [m, p] of [["GET", "money"], ["GET", "books"], ["GET", "parcels"], ["GET", "commission"], ["POST", "books"], ["POST", "payouts"], ["PATCH", `books/${id}`], ["DELETE", `books/${id}`], ["POST", `parcels/${id}`]] as const) {
      expect([p, (await call(m, `/seller/${p}`, { as: "buyer" })).status]).toEqual([p, 403]);
    }
  });
  it("lets a cookie read but never write", async () => {
    const headers = { cookie: `kb_session=${tokens.buyer}` };
    expect((await call("GET", "/orders", { headers })).status).toBe(200);
    expect((await call("PUT", `/wishlist/${(await book("oromay")).id}`, { headers })).status).toBe(401);
  });
  it("logs out for good", async () => {
    tokens.old = (await call("POST", "/auth/login", { body: { phone: DEMO_PHONES.buyer, password: DEMO_PASSWORD } })).body.token;
    await call("POST", "/auth/logout", { as: "old" as Who });
    expect((await call("GET", "/orders", { as: "old" as Who })).status).toBe(401);
  });
  it("answers failures with a code, not a stack trace", async () => {
    expect(await call("GET", "/nope")).toMatchObject({ status: 404, body: { error: "notFound" } });
    expect(await call("GET", "/admin/overview", { headers: { authorization: "Bearer '; drop table users" } })).toMatchObject({ status: 401, body: { error: "signIn" } });
    const bad = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" });
    expect([bad.status, await bad.json()]).toEqual([400, { error: "generic" }]);
  });
});

describe("shop front", () => {
  it("fills the home rows from real orders and reviews", async () => {
    const { body } = await call("GET", "/home");
    expect(body.best[0].slug).toBe("demo-fikir-eske-mekabir-love-unto-death"); // three copies sold, the most
    expect(body.topRated.length).toBeGreaterThan(4);
    expect(body.commissionBps).toBe(1000);
  });
  it("sorts and filters by rating and sales", async () => {
    const top = (await call("GET", "/books?sort=bestselling")).body;
    expect(top.books[0].slug).toBe("demo-fikir-eske-mekabir-love-unto-death");
    expect(top.total).toBe(17); // unsold books are still listed
    const good = (await call("GET", "/books?rating=5&sort=rating")).body.books;
    expect(good.length).toBeGreaterThan(0);
    for (const b of good) expect(b.ratingSum / b.ratingCount).toBe(5);
  });
  it("suggests by either spelling and never on an empty box", async () => {
    expect((await call("GET", `/books/suggest?q=${encodeURIComponent("ሀዲስ")}`)).body.map((b: any) => b.slug)).toContain("demo-fikir-eske-mekabir-love-unto-death");
    expect((await call("GET", "/books/suggest?q=%20")).body).toEqual([]);
  });
  it("shows what else was in the same orders", async () => {
    const { body } = await call("GET", "/books/demo-oromay");
    expect(body.alsoBought.map((b: any) => b.slug)).toEqual(expect.arrayContaining(["demo-dertogada", "demo-the-shadow-king"]));
    expect(body.alsoBought.map((b: any) => b.slug)).not.toContain("demo-oromay");
    expect(body.related.length).toBeGreaterThan(0);
    expect(body).toMatchObject({ canReview: false, stars: [0, 0, 0, 1, 1] });
    expect(JSON.stringify(body)).not.toMatch(/payoutAccount|accountNumber|\+251/);
  });
});

describe("saved books", () => {
  it("saves, lists and removes, once each", async () => {
    const { id } = await book("oromay");
    await call("PUT", `/wishlist/${id}`, { as: "fresh" });
    await call("PUT", `/wishlist/${id}`, { as: "fresh" });
    expect((await call("GET", "/wishlist", { as: "fresh" })).body).toHaveLength(1);
    expect((await call("GET", "/auth/me", { as: "fresh" })).body.me.saved).toEqual([id]);
    expect((await call("GET", "/wishlist", { as: "buyer" })).body).toHaveLength(0);
    await call("DELETE", `/wishlist/${id}`, { as: "fresh" });
    expect((await call("GET", "/wishlist", { as: "fresh" })).body).toHaveLength(0);
    expect((await call("PUT", `/wishlist/${randomUUID()}`, { as: "fresh" })).status).toBe(404);
  });
});

describe("an order from start to review", () => {
  let order: { code: string; token: string };
  it("places a guest-safe order that strangers can't open", async () => {
    const b = await book("oromay");
    const [bole] = await db.select().from(locations).where(eq(locations.slug, "bole"));
    const body = { idempotencyKey: randomUUID(), lines: [{ listingId: b.id, quantity: 1 }], recipientName: "Abebe", phone: "0911234567", locationId: bole!.id, addressLine: "Edna Mall", landmark: "", provider: "cod", expectedTotal: b.price + 12000, locale: "am" };
    expect((await call("POST", "/orders", { as: "buyer", body: { ...body, expectedTotal: 1 } })).body).toEqual({ error: "priceChanged" });
    expect((await call("POST", "/orders", { as: "buyer", body: { ...body, phone: "123" } })).body).toEqual({ error: "phone" });
    const r = await call("POST", "/orders", { as: "buyer", body });
    expect(r).toMatchObject({ status: 201, body: { payUrl: null, gatewayDown: false } });
    order = r.body;
    expect((await call("GET", `/orders/${order.code}`)).status).toBe(404);
    expect((await call("GET", `/orders/${order.code}`, { as: "fresh" })).status).toBe(404);
    expect((await call("POST", `/orders/${order.code}/cancel`, { as: "fresh" })).status).toBe(404);
    expect((await call("GET", `/orders/${order.code}`, { headers: { "x-order-token": order.token } })).body).toMatchObject({ code: order.code, canCancel: true });
    expect((await call("POST", "/orders/track", { body: { code: order.code.toLowerCase(), phone: "+251911234567" } })).body.token).toBe(order.token);
  });
  it("opens reviews only after delivery, and only for the buyer", async () => {
    const { id } = await book("oromay"), review = { rating: "3", body: "Good" };
    expect(await call("PUT", `/books/${id}/review`, { as: "buyer", body: review })).toMatchObject({ status: 403, body: { error: "reviewNotAllowed" } });
    const parcel = (await call("GET", `/orders/${order.code}`, { as: "buyer" })).body.parcels[0].id;
    const mine = (await call("GET", "/seller/parcels", { as: "seller" })).body.find((p: any) => p.id === parcel);
    expect(JSON.stringify(mine)).not.toMatch(/Abebe|911234567|Edna/); // sellers don't get the customer's details
    for (const to of ["confirmed", "shipped"]) expect((await call("POST", `/seller/parcels/${parcel}`, { as: "seller", body: { to } })).status).toBe(200);
    expect((await call("POST", `/seller/parcels/${parcel}`, { as: "seller", body: { to: "delivered" } })).status).toBe(403);
    expect((await call("POST", `/admin/parcels/${parcel}`, { as: "admin", body: { to: "delivered" } })).status).toBe(200);

    expect((await call("PUT", `/books/${id}/review`, { as: "buyer", body: { rating: "6", body: "" } })).body).toEqual({ error: "rating" });
    expect((await call("PUT", `/books/${id}/review`, { as: "buyer", body: review })).status).toBe(200);
    expect((await call("PUT", `/books/${id}/review`, { as: "buyer", body: { rating: "2", body: "On reflection" } })).status).toBe(200); // replaces, doesn't add
    expect((await call("PUT", `/books/${id}/review`, { as: "fresh", body: review })).status).toBe(403);
    const seen = (await call("GET", "/books/demo-oromay", { as: "buyer" })).body;
    expect(seen).toMatchObject({ canReview: true, stars: [0, 1, 0, 1, 1], book: { ratingSum: 11, ratingCount: 3 } });
    const own = seen.reviews.find((r: any) => r.mine);
    expect(own).toMatchObject({ rating: 2, name: "Demo B." });

    const other = seen.reviews.find((r: any) => !r.mine).id;
    expect((await call("DELETE", `/reviews/${other}`, { as: "buyer" })).status).toBe(404);
    expect((await call("DELETE", `/reviews/${own.id}`, { as: "admin" })).status).toBe(200);
    expect(await db.select().from(auditLog).where(eq(auditLog.subject, own.id))).toHaveLength(1);
    expect(await book("oromay")).toMatchObject({ ratingSum: 9, ratingCount: 2 });
  });
});

describe("becoming a seller and listing a book", () => {
  const form = (o: Record<string, string>, file?: [string, Uint8Array]) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    if (file) f.set(file[0], new Blob([file[1] as BlobPart]), "x.png");
    return f;
  };
  const application = { type: "individual", name: "Fresh shelf", bio: "", method: "bank", bankName: "CBE", accountName: "New Reader", accountNumber: "1000 1234 5678" };
  it("needs a real image as proof, and keeps it private", async () => {
    expect((await call("POST", "/sell", { as: "fresh", body: form(application) })).body).toEqual({ error: "document" });
    expect((await call("POST", "/sell", { as: "fresh", body: form(application, ["document", new Uint8Array([60, 115, 118, 103])]) })).body).toEqual({ error: "fileType" });
    expect((await call("POST", "/sell", { as: "fresh", body: form(application, ["document", new Uint8Array(3 * 1024 * 1024 + 1)]) })).body).toEqual({ error: "fileTooLarge" });
    expect((await call("POST", "/sell", { as: "fresh", body: form({ ...application, type: "publisher" }, ["document", PNG]) })).body).toEqual({ error: "license" });
    expect((await call("POST", "/sell", { as: "fresh", body: form(application, ["document", PNG]) })).status).toBe(201);
    const s = (await call("GET", "/admin/sellers", { as: "admin" })).body.find((x: any) => x.name === "Fresh shelf");
    expect(s).toMatchObject({ status: "pending", payoutAccount: { accountNumber: "100012345678" } });
    expect((await call("GET", `/files/${s.documentFileId}`, { as: "fresh" })).status).toBe(404);
    const seen = await call("GET", `/files/${s.documentFileId}`, { headers: { cookie: `kb_session=${tokens.admin}` } });
    expect([seen.status, seen.headers.get("content-type"), seen.headers.get("cache-control")]).toEqual([200, "image/png", "private, no-store"]);
    expect((await call("POST", `/admin/sellers/${s.id}`, { as: "admin", body: { intent: "reject" } })).body).toEqual({ error: "required" });
    expect((await call("POST", `/admin/sellers/${s.id}`, { as: "admin", body: { intent: "approve" } })).status).toBe(200);
  });
  it("hides a new book until staff approve it", async () => {
    const [cat] = (await call("GET", "/categories")).body;
    const b = { title: "Brand new", author: "New Reader", language: "en", categoryId: cat.id, condition: "used", conditionNote: "", price: "1,250.50", stock: "2" };
    expect((await call("POST", "/seller/books", { as: "fresh", body: form(b) })).body).toEqual({ error: "conditionNote" });
    expect((await call("POST", "/seller/books", { as: "fresh", body: form({ ...b, conditionNote: "ok", isbn: "9780000000000" }) })).body).toEqual({ error: "isbn" });
    expect((await call("POST", "/seller/books", { as: "fresh", body: form({ ...b, conditionNote: "ok" }, ["cover", PNG]) })).status).toBe(201);
    const [mine] = (await call("GET", "/seller/books", { as: "fresh" })).body;
    expect(mine).toMatchObject({ status: "pending", price: 125050 });
    expect((await call("GET", "/books?q=brand")).body.total).toBe(0);
    expect((await call("PATCH", `/seller/books/${mine.id}`, { as: "seller", body: { price: "1", stock: "1" } })).status).toBe(404); // someone else's
    await call("POST", `/admin/listings/${mine.id}`, { as: "admin", body: { intent: "approve" } });
    expect((await call("GET", "/books?q=brand")).body.total).toBe(1);
    expect((await call("DELETE", `/seller/books/${mine.id}`, { as: "fresh" })).status).toBe(200);
    expect((await call("GET", "/books?q=brand")).body.total).toBe(0);
  });
});

describe("staff configuration", () => {
  it("changes commission, delivery and settings, and logs it", async () => {
    const before = (await db.select().from(auditLog)).length;
    expect((await call("POST", "/admin/commissions", { as: "admin", body: { target: "seller_type:author", percent: "5.5" } })).status).toBe(201);
    expect((await call("POST", "/admin/commissions", { as: "admin", body: { target: "seller_type:author", percent: "6" } })).body).toEqual({ error: "exists" });
    expect((await call("POST", "/admin/commissions", { as: "admin", body: { target: "global:", percent: "0" } })).body).toEqual({ error: "required" });
    const rule = (await call("GET", "/admin/commissions", { as: "admin" })).body.rules.find((r: any) => r.scope === "seller_type");
    expect(rule.percentBps).toBe(550);
    expect((await call("PUT", `/admin/commissions/${rule.id}`, { as: "admin", body: { percent: "101" } })).body).toEqual({ error: "required" });
    expect((await call("DELETE", `/admin/commissions/${rule.id}`, { as: "admin" })).status).toBe(200);
    const [bole] = await db.select().from(locations).where(eq(locations.slug, "bole"));
    const rate = { baseFee: "0", freeOver: "", etaMinDays: "1", etaMaxDays: "1", codEnabled: "on" };
    expect((await call("PUT", `/admin/delivery/${bole!.id}`, { as: "admin", body: { ...rate, etaMinDays: "3" } })).body).toEqual({ error: "required" });
    expect((await call("PUT", `/admin/delivery/${bole!.id}`, { as: "admin", body: rate })).status).toBe(200);
    expect((await call("GET", "/delivery")).body.rates.find((r: any) => r.locationId === bole!.id)).toMatchObject({ baseFee: 0, extraParcelFee: 0, freeOver: null, codEnabled: true });
    expect((await call("DELETE", `/admin/delivery/${bole!.id}`, { as: "admin" })).status).toBe(200);
    expect((await call("DELETE", `/admin/delivery/${bole!.parentId}`, { as: "admin" })).status).toBe(403); // a region must keep a price
    expect((await db.select().from(auditLog)).length).toBe(before + 4);
  });
  it("never lets staff turn on a gateway that isn't ready", async () => {
    const list = (await call("GET", "/admin/payments", { as: "admin" })).body;
    expect(Object.fromEntries(list.map((p: any) => [p.code, p.readiness]))).toEqual({ telebirr: "needs_setup", cbe_birr: "not_implemented", bank_transfer: "production_ready", cod: "production_ready" });
    for (const code of ["telebirr", "cbe_birr"]) for (const intent of ["toggle", "evidence"]) {
      expect((await call("POST", `/admin/payments/${code}`, { as: "admin", body: { intent, evidence: "FAKE-123456" } })).status).toBe(403);
    }
  });
  it("ignores unsigned payment callbacks", async () => {
    for (const p of ["cod", "cbe_birr", "nope"]) expect((await call("POST", `/payments/${p}/notify`, { body: {} })).status).toBe(404);
    expect((await call("POST", "/payments/telebirr/notify", { body: { merch_order_id: "X", trade_status: "Completed" } })).status).not.toBe(200);
  });
});
