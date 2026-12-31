import { and, asc, count, desc, eq, gt, gte, inArray, lte, min, max, ne, sql, sum, type SQL } from "drizzle-orm";
import { categories, CONDITIONS, listings, orderItems, sellers, shipments, type Condition } from "@/db/schema";
import type { Executor } from "@/db";
import { foldText } from "./search";

export const PAGE_SIZE = 24;
export const SORTS = ["newest", "price_asc", "price_desc"] as const;
export type Sort = (typeof SORTS)[number];
export type Filters = {
  q: string; languages: string[]; conditions: Condition[]; category: string; min: number | null; max: number | null; sort: Sort; page: number;
};
type Raw = Record<string, string | string[] | undefined>;

export function parseFilters(sp: Raw): Filters {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) ?? "";
  const list = (k: string) => one(k).split(",").filter(Boolean);
  const num = (k: string) => (/^\d{1,9}$/.test(one(k)) ? Number(one(k)) : null);
  return {
    q: one("q").slice(0, 100),
    languages: list("lang").filter((l) => /^[a-z]{2,3}$/.test(l)),
    conditions: list("cond").filter((c): c is Condition => (CONDITIONS as readonly string[]).includes(c)),
    category: one("cat"),
    min: num("min"), max: num("max"),
    sort: SORTS.find((s) => s === one("sort")) ?? "newest",
    page: Math.min(500, Math.max(1, num("page") ?? 1)),
  };
}

const visible = and(eq(listings.status, "approved"), eq(sellers.status, "approved"));

export const cardColumns = {
  id: listings.id, slug: listings.slug, title: listings.title, titleAlt: listings.titleAlt, author: listings.author, authorAlt: listings.authorAlt,
  language: listings.language, condition: listings.condition, price: listings.price, currency: listings.currency,
  stock: listings.stock, coverFileId: listings.coverFileId, sellerId: listings.sellerId, sellerName: sellers.name,
};
export type BookCardData = {
  id: string; slug: string; title: string; titleAlt: string | null; author: string; authorAlt: string | null; language: string; condition: Condition;
  price: number; currency: string; stock: number; coverFileId: string | null; sellerId: string; sellerName: string;
};

export async function browse(db: Executor, f: Filters, currency = "ETB") {
  const base: (SQL | undefined)[] = [visible, gt(listings.stock, 0), eq(listings.currency, currency)];
  for (const word of foldText(f.q).split(" ").filter(Boolean)) {
    base.push(sql`${listings.searchText} like ${`%${word}%`}`); // folded text has no % or _
  }
  if (f.languages.length) base.push(inArray(listings.language, f.languages));
  if (f.conditions.length) base.push(inArray(listings.condition, f.conditions));
  if (f.category) base.push(eq(categories.slug, f.category));
  const priced = [...base];
  if (f.min !== null) priced.push(gte(listings.price, f.min * 100));
  if (f.max !== null) priced.push(lte(listings.price, f.max * 100));

  const order = { newest: [desc(listings.createdAt)], price_asc: [asc(listings.price)], price_desc: [desc(listings.price)] }[f.sort];
  const books = await db.select(cardColumns).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).innerJoin(categories, eq(categories.id, listings.categoryId))
    .where(and(...priced)).orderBy(...order, asc(listings.id)).limit(PAGE_SIZE).offset((f.page - 1) * PAGE_SIZE);
  const [n] = await db.select({ n: count() }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).innerJoin(categories, eq(categories.id, listings.categoryId)).where(and(...priced));
  // Prices ignoring the price filter itself, so the slider can draw the whole distribution.
  const prices = await db.select({ price: listings.price }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).innerJoin(categories, eq(categories.id, listings.categoryId))
    .where(and(...base)).limit(2000);
  return { books, total: n!.n, prices: prices.map((p) => p.price / 100) };
}

export async function facets(db: Executor) {
  const langs = await db.select({ language: listings.language, n: count() }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId))
    .where(and(visible, gt(listings.stock, 0))).groupBy(listings.language).orderBy(desc(count()));
  const [range] = await db.select({ lo: min(listings.price), hi: max(listings.price) }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(and(visible, gt(listings.stock, 0)));
  const cats = await db.select().from(categories).orderBy(categories.sort);
  return { langs, cats, lo: Math.floor((range?.lo ?? 0) / 100), hi: Math.ceil((range?.hi ?? 0) / 100) };
}

export async function latestBooks(db: Executor, limit: number, where?: SQL): Promise<BookCardData[]> {
  return db.select(cardColumns).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId))
    .where(and(visible, gt(listings.stock, 0), where)).orderBy(desc(listings.createdAt), asc(listings.id)).limit(limit);
}

/** Ranked by copies in orders that weren't cancelled. Empty until something sells. */
export async function bestSellers(db: Executor, limit = 10): Promise<BookCardData[]> {
  const sold = db.select({ id: orderItems.listingId, n: sum(orderItems.quantity).as("n") }).from(orderItems)
    .innerJoin(shipments, eq(shipments.id, orderItems.shipmentId)).where(ne(shipments.status, "cancelled")).groupBy(orderItems.listingId).as("sold");
  return db.select(cardColumns).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).innerJoin(sold, eq(sold.id, listings.id))
    .where(and(visible, gt(listings.stock, 0))).orderBy(desc(sold.n), asc(listings.id)).limit(limit);
}

export async function getBook(db: Executor, slug: string) {
  const [row] = await db.select({ listing: listings, seller: sellers, category: categories }).from(listings)
    .innerJoin(sellers, eq(sellers.id, listings.sellerId)).innerJoin(categories, eq(categories.id, listings.categoryId))
    .where(and(eq(listings.slug, slug), visible));
  return row ?? null;
}

export const relatedBooks = (db: Executor, b: { id: string; categoryId: string }) =>
  latestBooks(db, 6, and(eq(listings.categoryId, b.categoryId), ne(listings.id, b.id)));
