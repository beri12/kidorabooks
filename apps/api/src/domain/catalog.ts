import { and, asc, count, desc, eq, gt, gte, inArray, like, lte, max, min, ne, or, sql, sum, type SQL } from "drizzle-orm";
import { CONDITIONS, foldText, SORTS, type BookCardData, type Condition, type Filters, type Suggestion } from "@kidora/shared";
import { categories, listings, orderItems, sellers, shipments } from "../db/schema.js";
import type { Executor } from "../db/index.js";

export const PAGE_SIZE = 24;

/** Anything odd in the query string is ignored rather than refused: people share and edit these links. */
export function parseFilters(q: Record<string, unknown>): Filters {
  const one = (k: string) => { const v = Array.isArray(q[k]) ? q[k][0] : q[k]; return typeof v === "string" ? v : ""; };
  const list = (k: string) => one(k).split(",").filter(Boolean);
  const num = (k: string) => (/^\d{1,9}$/.test(one(k)) ? Number(one(k)) : null);
  const rating = num("rating");
  return {
    q: one("q").slice(0, 100),
    languages: list("lang").filter((l) => /^[a-z]{2,3}$/.test(l)),
    conditions: list("cond").filter((c): c is Condition => (CONDITIONS as readonly string[]).includes(c)),
    category: one("cat").slice(0, 60),
    min: num("min"), max: num("max"),
    rating: rating && rating <= 5 ? rating : null,
    sort: SORTS.find((s) => s === one("sort")) ?? "newest",
    page: Math.min(500, Math.max(1, num("page") ?? 1)),
  };
}

const visible = and(eq(listings.status, "approved"), eq(sellers.status, "approved"));
export const onSale = and(visible, gt(listings.stock, 0));

export const cardColumns = {
  id: listings.id, slug: listings.slug, title: listings.title, titleAlt: listings.titleAlt, author: listings.author, authorAlt: listings.authorAlt,
  language: listings.language, condition: listings.condition, price: listings.price, currency: listings.currency, stock: listings.stock,
  coverFileId: listings.coverFileId, sellerId: listings.sellerId, sellerName: sellers.name, ratingSum: listings.ratingSum, ratingCount: listings.ratingCount,
};
const cards = (db: Executor) => db.select(cardColumns).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).$dynamic();

/** Copies per book in parcels that weren't cancelled. */
const soldCopies = (db: Executor) => db.select({ id: orderItems.listingId, n: sum(orderItems.quantity).as("n") }).from(orderItems)
  .innerJoin(shipments, eq(shipments.id, orderItems.shipmentId)).where(ne(shipments.status, "cancelled")).groupBy(orderItems.listingId).as("sold");

/** Pulls few-vote averages towards 3.5, so one five-star vote doesn't beat fifty good ones. */
const ratingScore = sql`(${listings.ratingSum} + 3.5 * 3) / (${listings.ratingCount} + 3.0)`;

const matches = (text: string) => foldText(text).split(" ").filter(Boolean).map((w) => like(listings.searchText, `%${w}%`)); // folded text has no % or _

export async function browse(db: Executor, f: Filters, currency = "ETB") {
  const base: (SQL | undefined)[] = [onSale, eq(listings.currency, currency), ...matches(f.q)];
  if (f.languages.length) base.push(inArray(listings.language, f.languages));
  if (f.conditions.length) base.push(inArray(listings.condition, f.conditions));
  if (f.category) base.push(inArray(listings.categoryId, db.select({ id: categories.id }).from(categories).where(eq(categories.slug, f.category))));
  if (f.rating) base.push(gt(listings.ratingCount, 0), sql`${listings.ratingSum} >= ${f.rating} * ${listings.ratingCount}`);
  const priced = [...base];
  if (f.min !== null) priced.push(gte(listings.price, f.min * 100));
  if (f.max !== null) priced.push(lte(listings.price, f.max * 100));

  const sold = soldCopies(db);
  const order = {
    newest: desc(listings.createdAt), price_asc: asc(listings.price), price_desc: desc(listings.price),
    rating: desc(ratingScore), bestselling: sql`${sold.n} desc nulls last`,
  }[f.sort];
  const [books, [n], prices] = await Promise.all([
    cards(db).leftJoin(sold, eq(sold.id, listings.id)).where(and(...priced)).orderBy(order, desc(listings.createdAt), asc(listings.id)).limit(PAGE_SIZE).offset((f.page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(and(...priced)),
    // Prices ignoring the price filter itself, so the slider can draw the whole distribution.
    db.select({ price: listings.price }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(and(...base)).limit(2000),
  ]);
  return { books, total: n!.n, prices: prices.map((p) => p.price / 100) };
}

export async function facets(db: Executor) {
  const [langs, [range]] = await Promise.all([
    db.select({ code: listings.language, n: count() }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(onSale).groupBy(listings.language).orderBy(desc(count()), listings.language),
    db.select({ lo: min(listings.price), hi: max(listings.price) }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(onSale),
  ]);
  return { langs, lo: Math.floor((range?.lo ?? 0) / 100), hi: Math.ceil((range?.hi ?? 0) / 100) };
}

export const latestBooks = (db: Executor, limit: number, where?: SQL): Promise<BookCardData[]> =>
  cards(db).where(and(onSale, where)).orderBy(desc(listings.createdAt), asc(listings.id)).limit(limit);

export const topRated = (db: Executor, limit: number): Promise<BookCardData[]> =>
  cards(db).where(and(onSale, gt(listings.ratingCount, 0))).orderBy(desc(ratingScore), asc(listings.id)).limit(limit);

/** Empty until something sells. */
export async function bestSellers(db: Executor, limit = 10): Promise<BookCardData[]> {
  const sold = soldCopies(db);
  return cards(db).innerJoin(sold, eq(sold.id, listings.id)).where(onSale).orderBy(desc(sold.n), asc(listings.id)).limit(limit);
}

/** What else was in orders that had this book. Real orders only, so it is empty for new books. */
export async function alsoBought(db: Executor, listingId: string, limit = 12): Promise<BookCardData[]> {
  const other = db.select({ id: sql<string>`oi.listing_id`.as("other_id"), n: sql<number>`count(distinct s.order_id)`.as("n") })
    .from(sql`order_items oi join shipments s on s.id = oi.shipment_id`)
    .where(sql`s.status <> 'cancelled' and oi.listing_id <> ${listingId} and s.order_id in (select s2.order_id from order_items o2 join shipments s2 on s2.id = o2.shipment_id where o2.listing_id = ${listingId} and s2.status <> 'cancelled')`)
    .groupBy(sql`oi.listing_id`).as("other");
  return cards(db).innerJoin(other, eq(other.id, listings.id)).where(onSale).orderBy(desc(other.n), asc(listings.id)).limit(limit);
}

/** Same author first, then the same shelf. */
export const relatedBooks = (db: Executor, b: { id: string; author: string; categoryId: string }, limit = 12): Promise<BookCardData[]> =>
  cards(db).where(and(onSale, ne(listings.id, b.id), or(eq(listings.author, b.author), eq(listings.categoryId, b.categoryId))))
    .orderBy(sql`${listings.author} = ${b.author} desc`, desc(listings.createdAt), asc(listings.id)).limit(limit);

export async function suggest(db: Executor, q: string): Promise<Suggestion[]> {
  const words = matches(q.slice(0, 100));
  if (!words.length) return [];
  return db.select({
    id: listings.id, slug: listings.slug, title: listings.title, titleAlt: listings.titleAlt, author: listings.author, language: listings.language,
    price: listings.price, currency: listings.currency, coverFileId: listings.coverFileId,
  }).from(listings).innerJoin(sellers, eq(sellers.id, listings.sellerId)).where(and(onSale, ...words)).orderBy(desc(listings.ratingCount), desc(listings.createdAt)).limit(6);
}

/** Current price and stock for books a browser remembers. Missing ids are no longer for sale. */
export const cardsByIds = async (db: Executor, ids: string[]): Promise<BookCardData[]> =>
  ids.length ? cards(db).where(and(visible, inArray(listings.id, ids))) : [];

export async function getBook(db: Executor, slug: string) {
  const [row] = await db.select({ listing: listings, seller: sellers, category: categories }).from(listings)
    .innerJoin(sellers, eq(sellers.id, listings.sellerId)).innerJoin(categories, eq(categories.id, listings.categoryId))
    .where(and(eq(listings.slug, slug), visible));
  return row ?? null;
}
