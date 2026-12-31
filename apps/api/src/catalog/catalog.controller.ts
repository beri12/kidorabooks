import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Put, Query } from "@nestjs/common";
import { and, desc, eq, lt } from "drizzle-orm";
import { z } from "zod";
import type { BookCardData, BookData, BrowseData, Category, DeliveryData, HomeData, ShopData, Suggestion } from "@kidora/shared";
import type { Viewer as V } from "../auth/sessions.js";
import { DB } from "../common/db.module.js";
import { AppError } from "../common/errors.js";
import { Access, text, UuidPipe, Valid, Viewer, whole, type Out } from "../common/http.js";
import type { Db } from "../db/index.js";
import { auditLog, categories, listings, sellers, wishlistItems } from "../db/schema.js";
import * as catalog from "../domain/catalog.js";
import { defaultCommissionBps } from "../domain/commission.js";
import { loadDelivery } from "../domain/delivery.js";
import { rateLimit } from "../domain/rate-limit.js";
import { canReview, listReviews, removeReview, saveReview, starCounts } from "../domain/reviews.js";

const UNDER = 60_000; // "under 600 birr"
const ReviewBody = z.object({ rating: whole(1, 5, "rating"), body: text(2000) });

@Controller()
export class CatalogController {
  constructor(@Inject(DB) private db: Db) {}

  @Get("categories")
  categories(): Promise<Category[]> {
    return this.db.select({ id: categories.id, slug: categories.slug, name: categories.name }).from(categories).orderBy(categories.sort);
  }

  @Get("delivery")
  delivery(): Promise<DeliveryData> { return loadDelivery(this.db, "ETB"); }

  @Get("home")
  async home(): Promise<HomeData> {
    const db = this.db, { langs } = await catalog.facets(db);
    const [latest, best, topRated, rare, under, commissionBps, books] = await Promise.all([
      catalog.latestBooks(db, 16), catalog.bestSellers(db), catalog.topRated(db, 12), catalog.latestBooks(db, 12, eq(listings.condition, "rare")),
      catalog.latestBooks(db, 12, and(eq(listings.currency, "ETB"), lt(listings.price, UNDER))), defaultCommissionBps(db),
      Promise.all(langs.slice(0, 6).map((l, i) => (i < 3 ? catalog.latestBooks(db, 12, eq(listings.language, l.code)) : []))),
    ]);
    return { latest, best, topRated, rare, under, underPrice: UNDER, commissionBps, languages: langs.slice(0, 6).map((l, i) => ({ language: l.code, count: l.n, books: books[i]! })) };
  }

  @Get("books")
  async browse(@Query() query: Record<string, unknown>): Promise<BrowseData> {
    const filters = catalog.parseFilters(query);
    const [r, facets] = await Promise.all([catalog.browse(this.db, filters), catalog.facets(this.db)]);
    return { filters, ...r, pageSize: catalog.PAGE_SIZE, facets };
  }

  @Get("books/suggest")
  suggest(@Query("q") q: unknown): Promise<Suggestion[]> { return catalog.suggest(this.db, typeof q === "string" ? q : ""); }

  /** `?ids=a,b,c`, for carts and recently viewed books. */
  @Get("books/cards")
  cards(@Query("ids") ids: unknown): Promise<BookCardData[]> {
    return catalog.cardsByIds(this.db, String(ids ?? "").split(",").filter((i) => z.uuid().safeParse(i).success).slice(0, 50));
  }

  @Get("books/:slug")
  async book(@Param("slug") slug: string, @Viewer() v: V | null): Promise<Out<BookData>> {
    const r = await catalog.getBook(this.db, slug);
    if (!r) throw new AppError("notFound");
    const { listing: b, seller, category } = r;
    const [reviews, stars, can, alsoBought, related] = await Promise.all([
      listReviews(this.db, b.id, v?.id ?? null), starCounts(this.db, b.id), v ? canReview(this.db, v.id, b.id) : false,
      catalog.alsoBought(this.db, b.id), catalog.relatedBooks(this.db, b),
    ]);
    return {
      book: {
        id: b.id, slug: b.slug, title: b.title, titleAlt: b.titleAlt, author: b.author, authorAlt: b.authorAlt, language: b.language, condition: b.condition, price: b.price,
        currency: b.currency, stock: b.stock, coverFileId: b.coverFileId, sellerId: b.sellerId, sellerName: seller.name, ratingSum: b.ratingSum, ratingCount: b.ratingCount,
        description: b.description, conditionNote: b.conditionNote, isbn: b.isbn, publishedYear: b.publishedYear, pages: b.pages,
      },
      category: { id: category.id, slug: category.slug, name: category.name }, seller: { slug: seller.slug, name: seller.name, type: seller.type },
      reviews, stars, canReview: can, alsoBought, related,
    };
  }

  @Get("sellers/:slug")
  async shop(@Param("slug") slug: string): Promise<ShopData> {
    const [s] = await this.db.select().from(sellers).where(and(eq(sellers.slug, slug), eq(sellers.status, "approved")));
    if (!s) throw new AppError("notFound");
    return { slug: s.slug, name: s.name, bio: s.bio, type: s.type, books: await catalog.latestBooks(this.db, 60, eq(listings.sellerId, s.id)) };
  }

  @Put("books/:id/review") @Access("user")
  async review(@Param("id", UuidPipe) id: string, @Body(new Valid(ReviewBody)) b: z.output<typeof ReviewBody>, @Viewer() v: V) {
    await rateLimit(this.db, `review:${v.id}`, 20, 3600);
    await saveReview(this.db, v.id, id, b.rating, b.body);
    return { ok: true };
  }

  /** Writers remove their own review. Staff can remove any, and that is logged. */
  @Delete("reviews/:id") @Access("user")
  async unreview(@Param("id", UuidPipe) id: string, @Viewer() v: V) {
    const staff = v.role === "admin";
    await removeReview(this.db, id, staff ? null : v.id);
    if (staff) await this.db.insert(auditLog).values({ actorId: v.id, action: "review", subject: id, detail: { deleted: true } });
    return { ok: true };
  }

  @Get("wishlist") @Access("user")
  async wishlist(@Viewer() v: V): Promise<BookCardData[]> {
    const rows = await this.db.select({ id: wishlistItems.listingId }).from(wishlistItems).where(eq(wishlistItems.userId, v.id)).orderBy(desc(wishlistItems.createdAt)).limit(200);
    const books = new Map((await catalog.cardsByIds(this.db, rows.map((r) => r.id))).map((b) => [b.id, b]));
    return rows.flatMap((r) => books.get(r.id) ?? []);
  }

  @Put("wishlist/:id") @Access("user")
  async save(@Param("id", UuidPipe) id: string, @Viewer() v: V) {
    if (!(await catalog.cardsByIds(this.db, [id])).length) throw new AppError("notFound");
    await this.db.insert(wishlistItems).values({ userId: v.id, listingId: id }).onConflictDoNothing();
    return { ok: true };
  }

  @Delete("wishlist/:id") @Access("user") @HttpCode(200)
  async unsave(@Param("id", UuidPipe) id: string, @Viewer() v: V) {
    await this.db.delete(wishlistItems).where(and(eq(wishlistItems.userId, v.id), eq(wishlistItems.listingId, id)));
    return { ok: true };
  }
}
