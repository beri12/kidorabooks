import { and, desc, eq, sql } from "drizzle-orm";
import type { Review } from "@kidora/shared";
import type { Out } from "../common/http.js";
import { AppError } from "../common/errors.js";
import { listings, orderItems, orders, reviews, shipments, users } from "../db/schema.js";
import type { Db, Executor, Tx } from "../db/index.js";

/** Only a reader whose parcel arrived can say what the book was like. */
export async function canReview(db: Executor, userId: string, listingId: string) {
  const [r] = await db.select({ id: orderItems.id }).from(orderItems)
    .innerJoin(shipments, eq(shipments.id, orderItems.shipmentId)).innerJoin(orders, eq(orders.id, shipments.orderId))
    .where(and(eq(orderItems.listingId, listingId), eq(orders.userId, userId), eq(shipments.status, "delivered"))).limit(1);
  return !!r;
}

async function recount(tx: Tx, listingId: string) {
  await tx.update(listings).set({
    ratingSum: sql`(select coalesce(sum(r.rating), 0) from reviews r where r.listing_id = ${listingId})`,
    ratingCount: sql`(select count(*) from reviews r where r.listing_id = ${listingId})`,
  }).where(eq(listings.id, listingId));
}
/** Two reviews at once must not both count from the same starting point. */
const lockListing = (tx: Tx, id: string) => tx.select({ id: listings.id }).from(listings).where(eq(listings.id, id)).for("update");

/** Writing again replaces your earlier review. */
export async function saveReview(db: Db, userId: string, listingId: string, rating: number, body: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError("rating");
  if (!(await canReview(db, userId, listingId))) throw new AppError("reviewNotAllowed");
  await db.transaction(async (tx) => {
    await lockListing(tx, listingId);
    await tx.insert(reviews).values({ userId, listingId, rating, body })
      .onConflictDoUpdate({ target: [reviews.listingId, reviews.userId], set: { rating, body, createdAt: new Date() } });
    await recount(tx, listingId);
  });
}

/** Your own review, or any review when `userId` is null (staff). */
export async function removeReview(db: Db, id: string, userId: string | null) {
  await db.transaction(async (tx) => {
    const [r] = await tx.select().from(reviews).where(eq(reviews.id, id));
    if (!r || (userId && r.userId !== userId)) throw new AppError("notFound");
    await lockListing(tx, r.listingId);
    await tx.delete(reviews).where(eq(reviews.id, id));
    await recount(tx, r.listingId);
  });
}

/** "Abebe Bikila" → "Abebe B." */
const publicName = (name: string) => { const [first, last] = name.trim().split(/\s+/); return last ? `${first} ${[...last][0]}.` : first!; };

export async function listReviews(db: Executor, listingId: string, viewerId: string | null): Promise<Out<Review[]>> {
  const rows = await db.select({ r: reviews, name: users.name }).from(reviews).innerJoin(users, eq(users.id, reviews.userId))
    .where(eq(reviews.listingId, listingId)).orderBy(desc(reviews.createdAt)).limit(100);
  return rows.map(({ r, name }) => ({ id: r.id, rating: r.rating, body: r.body, name: publicName(name), createdAt: r.createdAt, mine: r.userId === viewerId }));
}

export async function starCounts(db: Executor, listingId: string): Promise<[number, number, number, number, number]> {
  const rows = await db.select({ rating: reviews.rating, n: sql<string>`count(*)` }).from(reviews).where(eq(reviews.listingId, listingId)).groupBy(reviews.rating);
  const out: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const r of rows) out[r.rating - 1] = Number(r.n);
  return out;
}
